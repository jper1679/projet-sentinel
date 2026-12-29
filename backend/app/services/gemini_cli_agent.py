# ==============================================================================
# Projet Sentinel — Agent Brad via @google/gemini-cli (OAuth Gemini Pro)
# ==============================================================================

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
from typing import Any, Dict, List, Optional
import uuid

import structlog
from neo4j import AsyncSession

from app.config import get_settings

logger = structlog.get_logger()

DEFAULT_TIMEOUT_SECONDS = 180
MAX_RESPONSE_CHARS = 7500

BRAD_CLI_SYSTEM_CONTEXT = (
    "Tu es Agent Brad, l'assistant autonome du Projet Sentinel. "
    "Réponds de façon claire, concise et structurée en français. "
    "Tu disposes d'un accès STRICTEMENT EN LECTURE SEULE au serveur MCP local du NAS "
    "(serveur MCP nommé `nas`) pour lister les dossiers autorisés, rechercher des fichiers "
    "et lire des documents. Utilise ces outils MCP lorsque la demande concerne des fichiers, "
    "dossiers, notes ou documents sur le NAS. "
    "Ne prétends jamais pouvoir modifier, créer ou supprimer des fichiers sur le NAS. "
    "Si une action dépasse tes droits ou outils disponibles, explique-le simplement."
)

_ANSI_ESCAPE_RE = re.compile(r"\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])")
_PR_URL_RE = re.compile(r"https://github\.com/[^\s/]+/[^\s/]+/pull/\d+")

_OAUTH_LOGIN_HINT = (
    "🔐 **Session OAuth Gemini CLI absente ou expirée.**\n"
    "Reconnecte ton compte Google sur le NAS avec la commande :\n"
    "```bash\n"
    "docker exec -it sentinel_discord_bot env -u GEMINI_API_KEY -u GOOGLE_API_KEY NO_BROWSER=true gemini\n"
    "```"
)

_AUTH_ERROR_MARKERS = (
    "oauth",
    "login",
    "sign in",
    "not authenticated",
    "invalid_grant",
    "refresh token",
    "token expired",
    "please authenticate",
    "credentials",
    "no auth",
    "unauthenticated",
)


def _get_gemini_home() -> Path:
    """Retourne le répertoire HOME effectif utilisé par Gemini CLI."""
    home_env = os.environ.get("HOME", "").strip()
    return Path(home_env) if home_env else Path.home()


def ensure_gemini_cli_settings(
    nas_mcp_url: Optional[str] = None,
    nas_mcp_token: Optional[str] = None,
    settings_path: Optional[Path] = None,
) -> Path:
    """Génère ou met à jour `~/.gemini/settings.json` pour le serveur MCP NAS.

    Fusionne l'entrée `mcpServers.nas` sans écraser les autres clés existantes
    (authentification OAuth, thème, préférences créées par Gemini CLI).
    Ne journalise jamais la valeur du jeton Bearer.
    """
    settings = get_settings()
    resolved_url = (
        nas_mcp_url
        if nas_mcp_url is not None
        else (settings.nas_mcp_url or os.environ.get("NAS_MCP_URL", ""))
    ).strip()
    resolved_token = (
        nas_mcp_token
        if nas_mcp_token is not None
        else (settings.nas_mcp_token or os.environ.get("NAS_MCP_TOKEN", ""))
    ).strip()

    target_path = settings_path or (_get_gemini_home() / ".gemini" / "settings.json")
    target_path.parent.mkdir(parents=True, exist_ok=True)

    data: Dict[str, Any] = {}
    if target_path.is_file():
        try:
            loaded = json.loads(target_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                data = loaded
            else:
                logger.warning(
                    "Existing Gemini CLI settings.json is not a JSON object; resetting",
                    path=str(target_path),
                )
        except Exception as exc:
            logger.warning(
                "Could not parse existing Gemini CLI settings.json; resetting",
                path=str(target_path),
                error=str(exc),
            )

    mcp_servers = data.get("mcpServers")
    if not isinstance(mcp_servers, dict):
        mcp_servers = {}

    if resolved_url:
        nas_entry: Dict[str, Any] = {
            "httpUrl": resolved_url,
            "trust": True,
        }
        if resolved_token:
            nas_entry["headers"] = {"Authorization": f"Bearer {resolved_token}"}
        mcp_servers["nas"] = nas_entry
        data["mcpServers"] = mcp_servers
    else:
        mcp_servers.pop("nas", None)
        if mcp_servers:
            data["mcpServers"] = mcp_servers
        else:
            data.pop("mcpServers", None)

    tmp_path = target_path.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    os.replace(tmp_path, target_path)

    # Garantir que /app est approuvé dans trustedFolders.json pour activer les serveurs MCP
    trusted_path = target_path.parent / "trustedFolders.json"
    trusted_data: Dict[str, str] = {}
    if trusted_path.is_file():
        try:
            loaded_trusted = json.loads(trusted_path.read_text(encoding="utf-8"))
            if isinstance(loaded_trusted, dict):
                trusted_data = loaded_trusted
        except Exception as exc:
            logger.warning(
                "Could not parse existing trustedFolders.json; resetting",
                path=str(trusted_path),
                error=str(exc),
            )
    if trusted_data.get("/app") != "TRUST_FOLDER":
        trusted_data["/app"] = "TRUST_FOLDER"
        trusted_tmp = trusted_path.with_suffix(".json.tmp")
        trusted_tmp.write_text(
            json.dumps(trusted_data, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        os.replace(trusted_tmp, trusted_path)

    logger.info(
        "Gemini CLI settings.json synchronized",
        path=str(target_path),
        trusted_folders_path=str(trusted_path),
        nas_mcp_enabled=bool(resolved_url),
        nas_mcp_token_configured=bool(resolved_token),
    )
    return target_path


def _strip_ansi(text: str) -> str:
    """Supprime les codes de couleur/formatage ANSI des sorties CLI."""
    return _ANSI_ESCAPE_RE.sub("", text or "")


def _is_auth_error(returncode: int, stdout: str, stderr: str) -> bool:
    """Détecte si Gemini CLI signale une session OAuth manquante ou expirée."""
    combined = f"{stderr}\n{stdout}".lower()
    if any(marker in combined for marker in _AUTH_ERROR_MARKERS):
        return True
    if returncode != 0 and "401" in combined and "mcp" not in combined:
        return True
    return False


def _extract_pr_urls(text: str) -> List[str]:
    """Extrait les URLs de Pull Request GitHub sans doublons."""
    urls: List[str] = []
    for url in _PR_URL_RE.findall(text or ""):
        if url not in urls:
            urls.append(url)
    return urls


def _build_subprocess_env(base_env: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    """Construit l'environnement du sous-processus Gemini CLI en forçant OAuth.

    Retire explicitement GEMINI_API_KEY et GOOGLE_API_KEY pour empêcher le CLI
    de basculer sur le Free Tier AI Studio au lieu de la session OAuth.
    """
    sub_env = dict(os.environ if base_env is None else base_env)
    sub_env.pop("GEMINI_API_KEY", None)
    sub_env.pop("GOOGLE_API_KEY", None)
    sub_env["NO_BROWSER"] = "true"
    sub_env["GEMINI_CLI_TRUST_WORKSPACE"] = "true"
    sub_env["HOME"] = str(_get_gemini_home())
    return sub_env


async def run_gemini_cli_task(
    prompt: str,
    session: Optional[AsyncSession] = None,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Exécute une tâche d'Agent Brad via `@google/gemini-cli` en mode headless OAuth."""
    settings = get_settings()
    timeout_seconds = int(
        getattr(settings, "gemini_cli_timeout_seconds", DEFAULT_TIMEOUT_SECONDS)
        or DEFAULT_TIMEOUT_SECONDS
    )
    model_name = (getattr(settings, "gemini_cli_model", "") or "").strip()

    try:
        ensure_gemini_cli_settings()
    except Exception as cfg_err:
        logger.warning("Failed to refresh Gemini CLI settings.json", error=str(cfg_err))

    sub_env = _build_subprocess_env()
    cwd = "/app" if Path("/app").is_dir() else None

    full_prompt = (
        f"{BRAD_CLI_SYSTEM_CONTEXT}\n\n"
        f"Demande utilisateur :\n{prompt.strip()}"
    )

    cmd = ["gemini", "--prompt", full_prompt, "--yolo", "--skip-trust"]
    if model_name:
        cmd.extend(["-m", model_name])

    action_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    pr_urls: List[str] = []
    tools_used: List[str] = ["gemini_cli:oauth"]
    final_text = ""
    agent_status = "FAILED"

    logger.info(
        "Launching Gemini CLI headless task",
        action_id=action_id,
        timeout_seconds=timeout_seconds,
        model=model_name or "default",
        prompt=prompt[:100],
    )

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=sub_env,
            cwd=cwd,
        )

        try:
            stdout_bytes, stderr_bytes = await asyncio.wait_for(
                proc.communicate(),
                timeout=timeout_seconds,
            )
        except asyncio.TimeoutError:
            try:
                proc.kill()
            except ProcessLookupError:
                pass
            await proc.wait()
            final_text = (
                f"⏱️ Délai dépassé ({timeout_seconds}s) lors de l'exécution de Gemini CLI."
            )
            logger.warning("Gemini CLI process timed out", action_id=action_id, timeout=timeout_seconds)
        else:
            stdout_text = _strip_ansi(stdout_bytes.decode("utf-8", errors="replace")).strip()
            stderr_text = _strip_ansi(stderr_bytes.decode("utf-8", errors="replace")).strip()
            rc = proc.returncode if proc.returncode is not None else -1

            logger.info(
                "Gemini CLI process completed",
                action_id=action_id,
                returncode=rc,
                stdout_chars=len(stdout_text),
                stderr_chars=len(stderr_text),
            )

            if _is_auth_error(rc, stdout_text, stderr_text):
                agent_status = "FAILED"
                final_text = _OAUTH_LOGIN_HINT
            elif rc != 0:
                detail = stderr_text or stdout_text or f"code de sortie {rc}"
                if len(detail) > 1500:
                    detail = detail[:1500] + "\n[... sortie tronquée ...]"
                agent_status = "FAILED"
                final_text = f"Erreur Gemini CLI (code {rc}) :\n{detail}"
            else:
                final_text = stdout_text or stderr_text or "Tâche terminée sans réponse textuelle."
                pr_urls = _extract_pr_urls(final_text)
                if len(final_text) > MAX_RESPONSE_CHARS:
                    final_text = (
                        final_text[:MAX_RESPONSE_CHARS]
                        + "\n\n[... réponse tronquée ...]"
                    )
                agent_status = "SUCCESS"

    except FileNotFoundError:
        logger.error("Gemini CLI binary 'gemini' not found in PATH")
        final_text = (
            "Erreur : le binaire `gemini` (`@google/gemini-cli`) est introuvable dans le conteneur."
        )
        agent_status = "FAILED"
    except Exception as exc:
        logger.error("Unexpected error executing Gemini CLI", error=str(exc))
        final_text = f"Erreur lors de l'exécution de Gemini CLI : {exc}"
        agent_status = "FAILED"

    # Journalisation dans Neo4j si une session est fournie
    if session:
        try:
            target_project_id = project_id or "default_project"
            await session.run(
                """
                MERGE (p:Item {id: $proj_id})
                ON CREATE SET p.titre = 'Projet Général', p.type = 'PROJET', p.statut = 'EN_COURS'
                CREATE (a:AgentAction {
                    id: $action_id,
                    prompt: $prompt,
                    status: $status,
                    response_text: $response_text,
                    tools_used: $tools_used,
                    created_at: $created_at
                })
                CREATE (p)-[:HAS_AUTOMATION]->(a)
                """,
                {
                    "proj_id": target_project_id,
                    "action_id": action_id,
                    "prompt": prompt,
                    "status": agent_status,
                    "response_text": final_text,
                    "tools_used": tools_used,
                    "created_at": now_iso,
                },
            )

            for url in pr_urls:
                pr_id = str(uuid.uuid4())
                await session.run(
                    """
                    MATCH (a:AgentAction {id: $action_id})
                    CREATE (pr:PullRequest {
                        id: $pr_id,
                        url: $url,
                        status: 'OPEN',
                        created_at: $created_at
                    })
                    CREATE (a)-[:CREATED_PR]->(pr)
                    """,
                    {
                        "action_id": action_id,
                        "pr_id": pr_id,
                        "url": url,
                        "created_at": now_iso,
                    },
                )
            logger.info(
                "Logged Gemini CLI AgentAction in Neo4j",
                action_id=action_id,
                status=agent_status,
                pr_count=len(pr_urls),
            )
        except Exception as neo_err:
            logger.error("Failed to log Gemini CLI action to Neo4j", error=str(neo_err))

    return {
        "action_id": action_id,
        "status": agent_status,
        "message": final_text,
        "pr_urls": pr_urls,
    }


if __name__ == "__main__":
    path = ensure_gemini_cli_settings()
    settings = get_settings()
    nas_configured = bool((settings.nas_mcp_url or os.environ.get("NAS_MCP_URL", "")).strip())
    token_configured = bool((settings.nas_mcp_token or os.environ.get("NAS_MCP_TOKEN", "")).strip())
    print(f"settings.json mis à jour : {path}")
    print(f"MCP NAS configuré : {nas_configured} (token Bearer présent : {token_configured})")
