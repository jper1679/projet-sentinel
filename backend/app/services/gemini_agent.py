# ==============================================================================
# Projet Sentinel — Service Gemini Agent (GitHub + NAS MCP)
# ==============================================================================

import asyncio
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

import structlog
from neo4j import AsyncSession

from app.config import get_settings
from app.services.gemini_cli_agent import run_gemini_cli_task
from app.services.github_agent import GitHubService
from app.services.mcp_client import call_nas_tool, list_nas_tools

logger = structlog.get_logger()
settings = get_settings()

MAX_TOOL_TURNS = 10

SYSTEM_INSTRUCTION = (
    "You are Agent Brad, an automated repository maintainer, documentation assistant, "
    "and NAS read-only research assistant for Projet Sentinel. "
    "When asked to summarize, describe, or explain the Sentinel project, ALWAYS consult project "
    "documentation files such as 'README.md' and 'SystemDescription.md' using "
    "`tool_read_repo_file('README.md')` or `tool_read_repo_file('SystemDescription.md')`. "
    "When updates to the repository are requested, consult repository files, draft clean markdown/code "
    "changes conforming to project architecture, and submit them as Pull Requests using "
    "`tool_propose_doc_update`. "
    "You may also have access to read-only NAS tools (prefixed with `nas_`, provided dynamically by "
    "the local NAS MCP server) to list allowed directories, search files, and read documents stored on "
    "the NAS. Use those `nas_*` tools whenever the user asks about files, folders, notes, or documents "
    "on the NAS. Never claim you can modify or delete NAS files—NAS access is strictly read-only. "
    "Provide clear, structured rationale in French."
)

_UNSUPPORTED_SCHEMA_KEYS = {"$schema", "additionalProperties", "title"}


def _sanitize_json_schema(schema: Any) -> Dict[str, Any]:
    """Nettoie un schéma JSON MCP pour compatibilité maximale avec Gemini."""
    if not isinstance(schema, dict):
        return {"type": "object", "properties": {}}

    cleaned: Dict[str, Any] = {}
    for key, value in schema.items():
        if key in _UNSUPPORTED_SCHEMA_KEYS:
            continue
        if key == "properties" and isinstance(value, dict):
            cleaned["properties"] = {
                prop_name: _sanitize_json_schema(prop_schema)
                for prop_name, prop_schema in value.items()
            }
        elif key == "items":
            cleaned["items"] = _sanitize_json_schema(value)
        elif key in ("anyOf", "oneOf", "allOf") and isinstance(value, list):
            cleaned[key] = [_sanitize_json_schema(item) for item in value]
        else:
            cleaned[key] = value

    return cleaned


def _normalize_root_schema(schema: Any) -> Dict[str, Any]:
    """Garantit un schéma racine de type object valide pour FunctionDeclaration."""
    cleaned = _sanitize_json_schema(schema)
    if cleaned.get("type") != "object":
        cleaned["type"] = "object"
    if not isinstance(cleaned.get("properties"), dict):
        cleaned["properties"] = {}
    return cleaned


def _build_github_declarations(types_mod: Any) -> List[Any]:
    """Construit les déclarations Gemini pour les 3 outils GitHub existants."""
    return [
        types_mod.FunctionDeclaration(
            name="tool_read_repo_file",
            description="Fetch content of a file (markdown, code) or directory listing from the target GitHub repository.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "path": {
                        "type": "string",
                        "description": "Relative filepath in the repository (e.g., 'README.md', 'SystemDescription.md').",
                    }
                },
                "required": ["path"],
            },
        ),
        types_mod.FunctionDeclaration(
            name="tool_search_repo",
            description="Search relevant files in the GitHub repository codebase.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Search keywords to find in repository code or docs.",
                    }
                },
                "required": ["query"],
            },
        ),
        types_mod.FunctionDeclaration(
            name="tool_propose_doc_update",
            description="Creates a new branch from main, commits modified content, and opens a Pull Request on GitHub.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "file_path": {"type": "string", "description": "Relative path of the file to update or create."},
                    "new_content": {"type": "string", "description": "Full updated file content."},
                    "commit_message": {"type": "string", "description": "Git commit message."},
                    "branch_name": {"type": "string", "description": "Name of the new feature/doc branch."},
                    "pr_title": {"type": "string", "description": "Title of the Pull Request."},
                    "pr_description": {"type": "string", "description": "Description body of the Pull Request."},
                },
                "required": [
                    "file_path",
                    "new_content",
                    "commit_message",
                    "branch_name",
                    "pr_title",
                    "pr_description",
                ],
            },
        ),
    ]


def _extract_pr_urls(text: str, pr_urls: List[str]) -> None:
    """Extrait les URLs de Pull Request GitHub sans doublons."""
    for url in re.findall(r"https://github\.com/[^\s/]+/[^\s/]+/pull/\d+", text):
        if url not in pr_urls:
            pr_urls.append(url)


async def run_agent_task(
    prompt: str,
    session: Optional[AsyncSession] = None,
    project_id: Optional[str] = None,
    custom_github_service: Optional[GitHubService] = None,
) -> Dict[str, Any]:
    """Exécute une tâche d'agent autonome avec Gemini, les outils GitHub et MCP NAS.

    Args:
        prompt: Instruction ou demande de l'utilisateur.
        session: Session Neo4j optionnelle pour journaliser l'action et la PR.
        project_id: ID du projet Neo4j auquel associer la tâche.
        custom_github_service: Instance personnalisée du service GitHub (optionnel).

    Returns:
        Dict contenant status, message/réponse, liste de PR URLs, et action_id.
    """
    backend_mode = (
        settings.agent_backend or os.environ.get("AGENT_BACKEND", "gemini_cli")
    ).strip().lower()
    if backend_mode == "gemini_cli" and custom_github_service is None:
        return await run_gemini_cli_task(
            prompt=prompt,
            session=session,
            project_id=project_id,
        )

    api_key = settings.gemini_api_key or os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise ValueError("Clé API Gemini non configurée (GEMINI_API_KEY).")

    gh_service = custom_github_service or GitHubService()

    github_dispatch = {
        "tool_read_repo_file": lambda **kwargs: gh_service.read_repo_file(kwargs.get("path", "")),
        "tool_search_repo": lambda **kwargs: gh_service.search_repo(kwargs.get("query", "")),
        "tool_propose_doc_update": lambda **kwargs: gh_service.propose_doc_update(
            file_path=kwargs.get("file_path", ""),
            new_content=kwargs.get("new_content", ""),
            commit_message=kwargs.get("commit_message", ""),
            branch_name=kwargs.get("branch_name", ""),
            pr_title=kwargs.get("pr_title", ""),
            pr_description=kwargs.get("pr_description", ""),
        ),
    }

    pr_urls: List[str] = []
    tools_used: List[str] = []
    action_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    final_text = ""

    try:
        from google import genai
        from google.genai import types

        # Découverte dynamique et fail-safe des outils du serveur MCP NAS
        nas_tools = await list_nas_tools()
        nas_tool_map: Dict[str, str] = {}
        function_declarations = _build_github_declarations(types)

        for nas_tool in nas_tools:
            raw_name = str(nas_tool.get("name") or "").strip()
            if not raw_name:
                continue
            gemini_name = raw_name if raw_name.startswith("nas_") else f"nas_{raw_name}"
            if gemini_name in github_dispatch or gemini_name in nas_tool_map:
                continue
            nas_tool_map[gemini_name] = raw_name
            raw_desc = str(nas_tool.get("description") or "").strip()
            description = (
                f"[NAS lecture seule] {raw_desc}"
                if raw_desc
                else f"[NAS lecture seule] Outil MCP '{raw_name}' du NAS."
            )
            function_declarations.append(
                types.FunctionDeclaration(
                    name=gemini_name,
                    description=description,
                    parameters_json_schema=_normalize_root_schema(
                        nas_tool.get("inputSchema")
                    ),
                )
            )

        client = genai.Client(api_key=api_key)
        model_candidates = [
            "gemini-3.6-flash",
            "gemini-3.5-flash",
            "gemini-flash-latest",
        ]

        gen_config = types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            tools=[types.Tool(function_declarations=function_declarations)],
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            temperature=0.2,
        )

        contents: List[Any] = [
            types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
        ]

        logger.info(
            "Starting Gemini agent task",
            prompt=prompt[:100],
            github_tools=len(github_dispatch),
            nas_tools=len(nas_tool_map),
        )

        active_model: Optional[str] = None
        response = None
        last_err: Optional[Exception] = None

        # Premier appel avec fallback sur les modèles candidats
        for m in model_candidates:
            try:
                logger.info("Calling Gemini model candidate", model=m)
                response = await client.aio.models.generate_content(
                    model=m,
                    contents=contents,
                    config=gen_config,
                )
                if response:
                    active_model = m
                    break
            except Exception as m_err:
                err_str = str(m_err)
                logger.warning(
                    "Gemini model candidate failed, trying next",
                    model=m,
                    error=err_str,
                )
                last_err = m_err
                if "RESOURCE_EXHAUSTED" in err_str or "429" in err_str:
                    await asyncio.sleep(2)
                continue

        if not response or not active_model:
            raise RuntimeError(
                f"Aucun modèle Gemini n'a pu exécuter la demande : {str(last_err)}"
            )

        # Boucle manuelle asynchrone de Function Calling (GitHub + NAS MCP)
        for turn in range(MAX_TOOL_TURNS):
            function_calls = getattr(response, "function_calls", None) or []
            if not function_calls:
                break

            # Conserver la réponse du modèle (y compris les function_call) dans l'historique
            candidates = getattr(response, "candidates", None) or []
            if candidates and getattr(candidates[0], "content", None):
                contents.append(candidates[0].content)

            tool_response_parts = []
            for fc in function_calls:
                fn_name = getattr(fc, "name", "") or ""
                raw_args = getattr(fc, "args", None)
                fn_args = dict(raw_args) if isinstance(raw_args, dict) else {}

                logger.info(
                    "Executing agent tool call",
                    turn=turn + 1,
                    tool=fn_name,
                )

                try:
                    if fn_name in github_dispatch:
                        tools_used.append(f"github:{fn_name}")
                        result_value = await asyncio.to_thread(
                            github_dispatch[fn_name], **fn_args
                        )
                        _extract_pr_urls(str(result_value), pr_urls)
                    elif fn_name in nas_tool_map:
                        real_mcp_name = nas_tool_map[fn_name]
                        tools_used.append(f"nas_mcp:{real_mcp_name}")
                        result_value = await call_nas_tool(real_mcp_name, fn_args)
                    else:
                        result_value = f"Erreur : outil inconnu '{fn_name}'."
                except Exception as tool_err:
                    logger.error(
                        "Tool execution failed",
                        tool=fn_name,
                        error=str(tool_err),
                    )
                    result_value = f"Erreur lors de l'exécution de '{fn_name}': {tool_err}"

                tool_response_parts.append(
                    types.Part.from_function_response(
                        name=fn_name,
                        response={"result": result_value},
                    )
                )

            contents.append(types.Content(role="user", parts=tool_response_parts))

            response = await client.aio.models.generate_content(
                model=active_model,
                contents=contents,
                config=gen_config,
            )

        if hasattr(response, "text") and response.text:
            final_text = response.text

        if not final_text and pr_urls:
            final_text = (
                f"Tâche exécutée avec succès. Pull Request(s) générée(s) : {', '.join(pr_urls)}"
            )
        elif not final_text:
            final_text = "Tâche terminée sans réponse textuelle."

        agent_status = "SUCCESS" if pr_urls or final_text else "COMPLETED"

    except Exception as e:
        logger.error("Error executing Gemini agent task", error=str(e))
        agent_status = "FAILED"
        final_text = f"Erreur lors de l'exécution de l'agent : {str(e)}"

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
                "Logged AgentAction and PullRequests in Neo4j",
                action_id=action_id,
                pr_count=len(pr_urls),
                tools_used=tools_used,
            )
        except Exception as neo_err:
            logger.error("Failed to log agent action to Neo4j", error=str(neo_err))

    return {
        "action_id": action_id,
        "status": agent_status,
        "message": final_text,
        "pr_urls": pr_urls,
    }
