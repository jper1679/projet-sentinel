# ==============================================================================
# Projet Sentinel — Client MCP NAS (Streamable HTTP)
# Compatible SDK `mcp` 1.x (streamablehttp_client) et 2.x (streamable_http_client)
# ==============================================================================

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import timedelta
import json
import os
import sys
from typing import Any, AsyncIterator

import structlog

from app.config import get_settings

logger = structlog.get_logger()

DEFAULT_LIST_TIMEOUT_SECONDS = 15.0
DEFAULT_CALL_TIMEOUT_SECONDS = 30.0
MAX_TOOL_OUTPUT_CHARS = 30_000


def _resolve_mcp_config(
    url: str | None = None,
    token: str | None = None,
) -> tuple[str, str]:
    """Résout l'URL et le jeton Bearer du serveur MCP NAS."""
    settings = get_settings()
    resolved_url = (
        url
        if url is not None
        else (settings.nas_mcp_url or os.environ.get("NAS_MCP_URL", ""))
    ).strip()
    resolved_token = (
        token
        if token is not None
        else (settings.nas_mcp_token or os.environ.get("NAS_MCP_TOKEN", ""))
    ).strip()
    return resolved_url, resolved_token


@asynccontextmanager
async def _open_mcp_session(
    url: str,
    token: str,
    timeout_seconds: float,
) -> AsyncIterator[Any]:
    """Ouvre une session MCP Streamable HTTP compatible `mcp` 1.x et 2.x."""
    from mcp import ClientSession
    import mcp.client.streamable_http as sh

    headers = {"Authorization": f"Bearer {token}"} if token else None

    if hasattr(sh, "streamablehttp_client"):
        # SDK mcp 1.x (ex: 1.12.4 en Docker, 1.27.2 en local)
        async with sh.streamablehttp_client(
            url,
            headers=headers,
            timeout=timedelta(seconds=timeout_seconds),
        ) as streams:
            read_stream, write_stream = streams[0], streams[1]
            async with ClientSession(read_stream, write_stream) as session:
                await asyncio.wait_for(session.initialize(), timeout=timeout_seconds)
                yield session
    elif hasattr(sh, "streamable_http_client"):
        # SDK mcp 2.x
        create_http = getattr(sh, "create_mcp_http_client", None)
        if create_http is not None:
            async with create_http(headers=headers) as http_client:
                async with sh.streamable_http_client(
                    url, http_client=http_client
                ) as streams:
                    read_stream, write_stream = streams[0], streams[1]
                    async with ClientSession(read_stream, write_stream) as session:
                        await asyncio.wait_for(session.initialize(), timeout=timeout_seconds)
                        yield session
        else:
            async with sh.streamable_http_client(url) as streams:
                read_stream, write_stream = streams[0], streams[1]
                async with ClientSession(read_stream, write_stream) as session:
                    await asyncio.wait_for(session.initialize(), timeout=timeout_seconds)
                    yield session
    else:
        raise RuntimeError(
            "Le module mcp.client.streamable_http installé ne fournit ni "
            "'streamablehttp_client' ni 'streamable_http_client'."
        )


def _extract_input_schema(tool: Any) -> dict[str, Any]:
    """Récupère le schéma JSON d'entrée quelle que soit la version du SDK `mcp`."""
    schema = getattr(tool, "inputSchema", None)
    if schema is None:
        schema = getattr(tool, "input_schema", None)
    if isinstance(schema, dict):
        return schema
    return {"type": "object", "properties": {}}


def _format_tool_result(tool_name: str, result: Any) -> str:
    """Formate le résultat d'un appel d'outil MCP en texte propre et borné."""
    parts: list[str] = []
    content_items = getattr(result, "content", None) or []

    for item in content_items:
        text = getattr(item, "text", None)
        if isinstance(text, str):
            parts.append(text)
            continue
        if isinstance(item, dict):
            if isinstance(item.get("text"), str):
                parts.append(item["text"])
            else:
                parts.append(json.dumps(item, ensure_ascii=False))
            continue
        if hasattr(item, "model_dump"):
            parts.append(json.dumps(item.model_dump(), ensure_ascii=False))
        else:
            parts.append(str(item))

    if not parts:
        structured = getattr(result, "structuredContent", None)
        if structured is None:
            structured = getattr(result, "structured_content", None)
        if structured is not None:
            parts.append(json.dumps(structured, ensure_ascii=False, indent=2))

    output = "\n".join(p for p in parts if p).strip()
    if not output:
        output = "(aucun contenu retourné par l'outil MCP)"

    is_error = bool(getattr(result, "isError", False) or getattr(result, "is_error", False))
    if is_error:
        output = f"Erreur outil MCP '{tool_name}': {output}"

    if len(output) > MAX_TOOL_OUTPUT_CHARS:
        output = (
            f"{output[:MAX_TOOL_OUTPUT_CHARS]}\n\n"
            f"[... sortie MCP tronquée : {MAX_TOOL_OUTPUT_CHARS} caractères affichés "
            f"sur {len(output)} ...]"
        )

    return output


async def list_nas_tools(
    url: str | None = None,
    token: str | None = None,
    timeout_seconds: float = DEFAULT_LIST_TIMEOUT_SECONDS,
) -> list[dict[str, Any]]:
    """Récupère dynamiquement la liste des outils exposés par le serveur MCP du NAS.

    Comportement fail-safe : retourne [] si NAS_MCP_URL n'est pas défini ou si le
    serveur est injoignable.
    """
    resolved_url, resolved_token = _resolve_mcp_config(url=url, token=token)
    if not resolved_url:
        logger.debug("NAS_MCP_URL non configuré : outils NAS MCP désactivés.")
        return []

    try:
        async with _open_mcp_session(resolved_url, resolved_token, timeout_seconds) as session:
            result = await asyncio.wait_for(
                session.list_tools(), timeout=timeout_seconds
            )
            tools: list[dict[str, Any]] = []
            for tool in getattr(result, "tools", []) or []:
                tools.append(
                    {
                        "name": tool.name,
                        "description": getattr(tool, "description", None) or "",
                        "inputSchema": _extract_input_schema(tool),
                    }
                )
            logger.info(
                "NAS MCP tools loaded",
                url=resolved_url,
                tool_count=len(tools),
                tool_names=[t["name"] for t in tools],
            )
            return tools
    except Exception as exc:
        logger.warning(
            "Unable to list NAS MCP tools (fallback to GitHub tools only)",
            url=resolved_url,
            error=str(exc),
        )
        return []


async def call_nas_tool(
    tool_name: str,
    arguments: dict[str, Any] | None = None,
    *,
    url: str | None = None,
    token: str | None = None,
    timeout_seconds: float = DEFAULT_CALL_TIMEOUT_SECONDS,
) -> str:
    """Exécute un outil sur le serveur MCP du NAS et retourne sa sortie texte."""
    resolved_url, resolved_token = _resolve_mcp_config(url=url, token=token)
    if not resolved_url:
        return "Erreur MCP NAS : NAS_MCP_URL n'est pas configuré."

    safe_args = arguments if isinstance(arguments, dict) else {}

    try:
        async with _open_mcp_session(resolved_url, resolved_token, timeout_seconds) as session:
            result = await asyncio.wait_for(
                session.call_tool(tool_name, safe_args),
                timeout=timeout_seconds,
            )
            formatted = _format_tool_result(tool_name, result)
            logger.info(
                "NAS MCP tool executed",
                tool=tool_name,
                output_chars=len(formatted),
            )
            return formatted
    except asyncio.TimeoutError:
        msg = f"Erreur MCP NAS : délai dépassé ({timeout_seconds}s) lors de l'appel à '{tool_name}'."
        logger.warning("NAS MCP tool timeout", tool=tool_name, timeout=timeout_seconds)
        return msg
    except Exception as exc:
        msg = f"Erreur MCP NAS lors de l'appel à '{tool_name}': {exc}"
        logger.warning("NAS MCP tool call failed", tool=tool_name, error=str(exc))
        return msg


async def _cli_test() -> int:
    """Test autonome de connexion et découverte des outils du serveur MCP NAS."""
    try:
        from dotenv import load_dotenv

        load_dotenv()
    except Exception:
        pass

    resolved_url, resolved_token = _resolve_mcp_config()
    print("=== Test client MCP NAS ===")
    print(f"NAS_MCP_URL   : {resolved_url or '(non défini)'}")
    print(f"NAS_MCP_TOKEN : {'configuré' if resolved_token else '(non défini)'}")

    if not resolved_url:
        print("ERREUR : NAS_MCP_URL n'est pas configuré dans l'environnement ou .env.")
        return 1

    try:
        async with _open_mcp_session(
            resolved_url, resolved_token, DEFAULT_LIST_TIMEOUT_SECONDS
        ) as session:
            result = await asyncio.wait_for(
                session.list_tools(), timeout=DEFAULT_LIST_TIMEOUT_SECONDS
            )
            tools = getattr(result, "tools", []) or []
    except Exception as exc:
        print(f"ÉCHEC de connexion MCP : {exc}")
        return 1

    print(f"\nConnexion réussie ! {len(tools)} outil(s) découvert(s) :\n")
    for tool in tools:
        schema = _extract_input_schema(tool)
        description = (getattr(tool, "description", None) or "").strip()
        print(f"- {tool.name}")
        if description:
            print(f"  Description : {description}")
        print(f"  inputSchema : {json.dumps(schema, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(_cli_test()))
