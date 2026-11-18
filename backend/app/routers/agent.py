# ==============================================================================
# Projet Sentinel — Router Agent (Ingestion Scratchpad, Procedures & Gemini AI)
# ==============================================================================

import os
import random
import uuid
from datetime import datetime, timezone
from typing import Annotated

import structlog
from fastapi import APIRouter, Depends, HTTPException, status
from neo4j import AsyncSession

from app.auth.dependencies import CurrentUser
from app.config import get_settings
from app.database.connection import get_session
from app.database.queries import run_query, run_single
from app.agents.ops_agent import PROCEDURE_SYSTEM_PROMPT, build_ingestion_system_prompt
from app.schemas.agent import (
    IngestionAnalysisResult,
    ScratchpadApplyRequest,
    ScratchpadParseRequest,
    ActionTypeEnum,
    AgentRunTaskRequest,
    AgentRunTaskResponse,
    AgentHistoryItem,
    AgentHistoryResponse,
)
from app.services.gemini_agent import run_agent_task

logger = structlog.get_logger()
settings = get_settings()

router = APIRouter()


def _normalize_statut(val: str | None) -> str:
    if not val:
        return "A_FAIRE"
    v = val.upper().strip()
    if "BLOQ" in v:
        return "BLOQUE"
    if "EN_COURS" in v or "COURS" in v or "DOING" in v:
        return "EN_COURS"
    if "TERMINE" in v or "DONE" in v or "FINI" in v:
        return "TERMINE"
    if "BACKLOG" in v:
        return "BACKLOG"
    return "A_FAIRE"


def _normalize_type(val: str | None) -> str:
    if not val:
        return "TACHE"
    v = val.upper().strip()
    if v in ("PROJET", "PROJECT"):
        return "PROJET"
    if v in ("IDEE", "IDEA"):
        return "IDEE"
    if v in ("COMPOSANT", "PART", "MATERIEL", "ACHAT", "STOCK"):
        return "COMPOSANT"
    if v in ("PROCEDURE",):
        return "PROCEDURE"
    if v in ("ETAPE", "STEP"):
        return "ETAPE"
    return "TACHE"


def _normalize_rel_type(val: str | None) -> str:
    if not val:
        return "LIE_A"
    v = val.upper().replace("É", "E").replace("À", "A").replace(" ", "_").strip()
    if "BLOQ" in v:
        return "BLOQUEE_PAR"
    if "AVANT" in v or "PRECE" in v:
        return "EXECUTE_AVANT"
    if "RATTACH" in v or "PROJET" in v or "PARENT" in v:
        return "RATTACHE_A"
    if "SUIV" in v:
        return "SUIVIE_DE"
    if "CONTIENT" in v or "ETAPE" in v:
        return "CONTIENT_ETAPE"
    if "ASSIG" in v:
        return "ASSIGNE_A"
    return "LIE_A"


# ------------------------------------------------------------------------------
# POST /api/agent/parse — Analyser des notes brutes ou procédures avec Gemini
# ------------------------------------------------------------------------------
@router.post(
    "/parse",
    response_model=IngestionAnalysisResult,
    summary="Analyser des notes ou procédures via Gemini 3.6 Flash",
)
async def parse_scratchpad(
    body: ScratchpadParseRequest,
    _user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    api_key = settings.gemini_api_key or os.environ.get("GEMINI_API_KEY")
    if not api_key or api_key.strip() == "":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La clé API Gemini n'est pas configurée (GEMINI_API_KEY).",
        )

    # 0. Sauvegarde systématique du texte brut dans un nœud :LogEntry (Zéro perte de données)
    now = datetime.now(timezone.utc).isoformat()
    log_id = str(uuid.uuid4())
    try:
        await session.run(
            """
            CREATE (l:LogEntry {
                id: $id,
                raw_text: $raw_text,
                clarification_response: $clarification_response,
                source: 'SCRATCHPAD_BRAINDUMP',
                created_at: $now
            })
            """,
            {
                "id": log_id,
                "raw_text": body.raw_text,
                "clarification_response": body.clarification_response or "",
                "now": now,
            },
        )
        logger.info("Raw scratchpad text saved into :LogEntry", log_id=log_id)
    except Exception as log_err:
        logger.warning("Could not persist raw scratchpad to :LogEntry", error=str(log_err))

    # 1. Récupérer les projets existants dans Neo4j
    records = await run_query(
        session,
        """
        MATCH (i:Item)
        WHERE i.type = 'PROJET'
        RETURN i.titre AS titre, i.statut AS statut
        ORDER BY i.titre
        LIMIT 100
        """,
    )

    projects_context = []
    for r in records:
        projects_context.append(f"- [PROJET] {r.get('titre')} (statut: {r.get('statut')})")

    context_str = "\n".join(projects_context) if projects_context else "Aucun projet existant dans le système."

    system_instruction = build_ingestion_system_prompt(context_str)

    # Construire le prompt avec précision optionnelle de l'utilisateur
    if body.clarification_response and body.clarification_response.strip():
        prompt = (
            f"Notes brutes fournies par l'utilisateur :\n{body.raw_text}\n\n"
            f"PRÉCISION UTILISATEUR SUR LE PROJET CIBLE : {body.clarification_response.strip()}"
        )
    else:
        prompt = f"Notes brutes à analyser :\n\n{body.raw_text}"

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)

        response = None
        for model_name in ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-flash-latest"]:
            try:
                logger.info("Calling Gemini model for scratchpad brain dump parse", model=model_name)
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        response_schema=IngestionAnalysisResult,
                        temperature=0.2,
                    ),
                )
                if response:
                    break
            except Exception as model_err:
                logger.warning(f"Model {model_name} failed: {model_err}, trying next")
                continue

        if not response:
            raise RuntimeError("Aucun modèle Gemini n'a pu traiter la demande.")

        parsed_data: IngestionAnalysisResult
        if hasattr(response, "parsed") and isinstance(response.parsed, IngestionAnalysisResult):
            parsed_data = response.parsed
        elif hasattr(response, "text") and response.text:
            parsed_data = IngestionAnalysisResult.model_validate_json(response.text)
        else:
            raise ValueError("Réponse vide ou invalide reçue de Gemini.")

        # Normaliser les nœuds et les relations
        for node in parsed_data.nodes:
            if not node.temp_id:
                node.temp_id = str(uuid.uuid4())
            node.type = _normalize_type(node.type)
            node.statut = _normalize_statut(node.statut)
            if not node.priorite:
                node.priorite = "NORMALE"

        for rel in parsed_data.relationships:
            rel.rel_type = _normalize_rel_type(rel.rel_type)

        # Si le modèle a produit des actions mais pas de nœuds, convertir en nœuds
        if parsed_data.actions and not parsed_data.nodes:
            for idx, act in enumerate(parsed_data.actions):
                t_id = f"act_{idx+1}"
                act_type = "COMPOSANT" if act.action_type == ActionTypeEnum.PROCUREMENT_ITEM else "TACHE"
                desc_parts = []
                if act.part_details:
                    desc_parts.append(f"Détails : {act.part_details}")
                if act.supplier:
                    desc_parts.append(f"Fournisseur : {act.supplier}")
                if act.notes:
                    desc_parts.append(f"Notes : {act.notes}")

                parsed_data.nodes.append(
                    NodeToCreate(
                        temp_id=t_id,
                        type=act_type,
                        titre=act.title,
                        description="\n".join(desc_parts),
                        statut=_normalize_statut(act.status),
                        target_project=act.target_project,
                    )
                )

        return parsed_data

    except Exception as e:
        logger.error("Failed to parse scratchpad with Gemini", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erreur d'analyse Gemini : {str(e)}",
        )


# ------------------------------------------------------------------------------
# POST /api/agent/apply — Appliquer les nœuds, procédures et relations dans Neo4j
# ------------------------------------------------------------------------------
@router.post(
    "/apply",
    status_code=status.HTTP_200_OK,
    summary="Appliquer la procédure/actions validées dans Neo4j",
)
async def apply_scratchpad_actions(
    body: ScratchpadApplyRequest,
    _user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    now = datetime.now(timezone.utc).isoformat()
    created_nodes_count = 0
    updated_nodes_count = 0
    created_links_count = 0

    temp_id_map: dict[str, str] = {}
    project_pos_map: dict[str, tuple[float, float]] = {}

    # 1. Traitement des nœuds (Mode Graph / Brain Dump)
    if body.nodes:
        # Trouver les coordonnées max pour placer les nouveaux blocs sans collision
        bounds = await run_single(
            session,
            """
            MATCH (i:Item)
            RETURN coalesce(max(i.pos_x), 0.0) AS max_x, coalesce(max(i.pos_y), 0.0) AS max_y
            """
        )
        base_canvas_x = (bounds.get("max_x", 0.0) if bounds else 0.0) + 250.0
        base_canvas_y = 100.0

        # Identifier et créer/fusionner les projets d'abord
        project_nodes = [n for n in body.nodes if _normalize_type(n.type) == "PROJET"]
        non_project_nodes = [n for n in body.nodes if _normalize_type(n.type) != "PROJET"]

        for p_idx, p_node in enumerate(project_nodes):
            real_p_id = str(uuid.uuid4())
            p_x = base_canvas_x + (p_idx * 450.0)
            p_y = base_canvas_y

            p_rec = await run_single(
                session,
                """
                MERGE (p:Item {titre: $titre})
                ON CREATE SET 
                    p.id = $proj_id,
                    p.type = 'PROJET',
                    p.statut = $statut,
                    p.priorite = 'NORMALE',
                    p.description = $desc,
                    p.pos_x = $pos_x,
                    p.pos_y = $pos_y,
                    p.created_at = $now,
                    p.updated_at = $now
                ON MATCH SET
                    p.id = coalesce(p.id, $proj_id),
                    p.updated_at = $now
                RETURN p.id AS id, p.pos_x AS pos_x, p.pos_y AS pos_y
                """,
                {
                    "titre": p_node.titre.strip(),
                    "proj_id": real_p_id,
                    "statut": _normalize_statut(p_node.statut),
                    "desc": p_node.description or f"Projet {p_node.titre}",
                    "pos_x": p_x,
                    "pos_y": p_y,
                    "now": now,
                },
            )
            final_p_id = p_rec["id"] if p_rec and p_rec.get("id") else real_p_id
            temp_id_map[p_node.temp_id] = final_p_id
            project_pos_map[p_node.titre.strip().lower()] = (
                p_rec.get("pos_x", p_x) if p_rec else p_x,
                p_rec.get("pos_y", p_y) if p_rec else p_y,
            )
            created_nodes_count += 1

        # Si un projet cible global est spécifié
        if body.target_project_name and body.target_project_name.strip():
            global_p_name = body.target_project_name.strip()
            global_p_id = str(uuid.uuid4())
            p_rec = await run_single(
                session,
                """
                MERGE (p:Item {titre: $titre})
                ON CREATE SET 
                    p.id = $proj_id,
                    p.type = 'PROJET',
                    p.statut = 'EN_COURS',
                    p.priorite = 'NORMALE',
                    p.description = $desc,
                    p.pos_x = $pos_x,
                    p.pos_y = $pos_y,
                    p.created_at = $now,
                    p.updated_at = $now
                ON MATCH SET
                    p.id = coalesce(p.id, $proj_id),
                    p.updated_at = $now
                RETURN p.id AS id, p.pos_x AS pos_x, p.pos_y AS pos_y
                """,
                {
                    "titre": global_p_name,
                    "proj_id": global_p_id,
                    "desc": f"Projet {global_p_name}",
                    "pos_x": base_canvas_x,
                    "pos_y": base_canvas_y,
                    "now": now,
                },
            )
            final_global_id = p_rec["id"] if p_rec and p_rec.get("id") else global_p_id
            temp_id_map["target_project"] = final_global_id
            temp_id_map["proj_root"] = final_global_id
            project_pos_map[global_p_name.lower()] = (
                p_rec.get("pos_x", base_canvas_x) if p_rec else base_canvas_x,
                p_rec.get("pos_y", base_canvas_y) if p_rec else base_canvas_y,
            )

        # Création des items réguliers (TACHE, IDEE, COMPOSANT, PROCEDURE, ETAPE)
        project_item_counter: dict[str, int] = {}

        for idx, node in enumerate(non_project_nodes):
            real_id = str(uuid.uuid4())
            temp_id_map[node.temp_id] = real_id

            node_statut = _normalize_statut(node.statut)
            node_type = _normalize_type(node.type)
            node_priorite = (node.priorite or "NORMALE").upper().strip()
            if node_priorite not in ("BASSE", "NORMALE", "HAUTE", "CRITIQUE"):
                node_priorite = "NORMALE"

            # Projet parent associé
            proj_title = (node.target_project or body.target_project_name or "").strip()
            proj_key = proj_title.lower() if proj_title else None

            # Calcul de position spatiale relative au projet ou en grille
            if proj_key and proj_key in project_pos_map:
                px, py = project_pos_map[proj_key]
                count = project_item_counter.get(proj_key, 0)
                pos_x = px + ((count % 2) * 220.0)
                pos_y = py + 120.0 + ((count // 2) * 110.0)
                project_item_counter[proj_key] = count + 1
            else:
                pos_x = base_canvas_x + ((idx % 3) * 230.0)
                pos_y = base_canvas_y + 140.0 + ((idx // 3) * 120.0)

            await session.run(
                """
                CREATE (i:Item {
                    id: $id,
                    titre: $titre,
                    type: $type,
                    statut: $statut,
                    priorite: $priorite,
                    description: $description,
                    temps_estime_h: $temps_estime_h,
                    cout_estime: $cout_estime,
                    pos_x: $pos_x,
                    pos_y: $pos_y,
                    created_at: $now,
                    updated_at: $now
                })
                """,
                {
                    "id": real_id,
                    "titre": node.titre,
                    "type": node_type,
                    "statut": node_statut,
                    "priorite": node_priorite,
                    "description": node.description or "",
                    "temps_estime_h": float(node.temps_estime_h) if node.temps_estime_h is not None else None,
                    "cout_estime": float(node.cout_estime) if node.cout_estime is not None else None,
                    "pos_x": pos_x,
                    "pos_y": pos_y,
                    "now": now,
                },
            )
            created_nodes_count += 1

            # Rattachement au projet parent si précisé
            if proj_title:
                await session.run(
                    """
                    MATCH (p:Item) WHERE p.titre = $proj_title AND p.type = 'PROJET'
                    MATCH (i:Item {id: $item_id})
                    MERGE (i)-[r:LIÉ_À {type: 'RATTACHÉ_À'}]->(p)
                    ON CREATE SET r.id = $link_id, r.created_at = $now
                    """,
                    {
                        "proj_title": proj_title,
                        "item_id": real_id,
                        "link_id": str(uuid.uuid4()),
                        "now": now,
                    },
                )
                created_links_count += 1

        # Création des relations explicites (BLOQUEE_PAR, EXECUTE_AVANT, etc.)
        for rel in body.relationships:
            src_real_id = temp_id_map.get(rel.source_temp_id)
            tgt_real_id = temp_id_map.get(rel.target_temp_id)

            if src_real_id and tgt_real_id and src_real_id != tgt_real_id:
                link_id = str(uuid.uuid4())
                rel_label = _normalize_rel_type(rel.rel_type)

                await session.run(
                    """
                    MATCH (src:Item {id: $src_id})
                    MATCH (tgt:Item {id: $tgt_id})
                    MERGE (src)-[r:LIÉ_À {type: $rel_label}]->(tgt)
                    ON CREATE SET r.id = $link_id, r.created_at = $now
                    """,
                    {
                        "src_id": src_real_id,
                        "tgt_id": tgt_real_id,
                        "rel_label": rel_label,
                        "link_id": link_id,
                        "now": now,
                    },
                )
                created_links_count += 1
                link_id = str(uuid.uuid4())
                rel_label = rel.rel_type.strip() if rel.rel_type else "CONTRIBUE_A"

                await session.run(
                    """
                    MATCH (src:Item {id: $src_id})
                    MATCH (tgt:Item {id: $tgt_id})
                    MERGE (src)-[r:LIÉ_À {type: $rel_label}]->(tgt)
                    ON CREATE SET r.id = $link_id, r.created_at = $now
                    """,
                    {
                        "src_id": src_real_id,
                        "tgt_id": tgt_real_id,
                        "rel_label": rel_label,
                        "link_id": link_id,
                        "now": now,
                    },
                )
                created_links_count += 1

    # 2. Mode actions individuelles (compatibilité)
    if body.actions:
        for action in body.actions:
            proj_name = action.target_project.strip()
            proj_id = str(uuid.uuid4())
            act_statut = _normalize_statut(action.status)

            proj_record = await run_single(
                session,
                """
                MERGE (p:Item {titre: $titre})
                ON CREATE SET 
                    p.id = $proj_id,
                    p.type = 'PROJET',
                    p.statut = 'EN_COURS',
                    p.priorite = 'NORMALE',
                    p.description = $proj_desc,
                    p.pos_x = 0.0,
                    p.pos_y = 0.0,
                    p.created_at = $now,
                    p.updated_at = $now
                ON MATCH SET
                    p.id = coalesce(p.id, $proj_id),
                    p.updated_at = $now
                RETURN p.id AS id
                """,
                {
                    "titre": proj_name,
                    "proj_id": proj_id,
                    "proj_desc": f"Projet {proj_name}",
                    "now": now,
                },
            )
            target_proj_id = proj_record["id"] if (proj_record and proj_record.get("id")) else proj_id

            if action.action_type in (ActionTypeEnum.CREATE_TASK, ActionTypeEnum.PROCUREMENT_ITEM):
                item_id = str(uuid.uuid4())
                item_type = "COMPOSANT" if action.action_type == ActionTypeEnum.PROCUREMENT_ITEM else "TACHE"
                
                desc_parts = []
                if action.part_details:
                    desc_parts.append(f"Détails : {action.part_details}")
                if action.supplier:
                    desc_parts.append(f"Fournisseur : {action.supplier}")
                if action.notes:
                    desc_parts.append(f"Notes : {action.notes}")
                desc_parts.append(f"Discipline : {action.discipline.value}")
                
                offset_x = random.randint(-250, 250)
                offset_y = random.randint(100, 350)

                await session.run(
                    """
                    MATCH (p:Item) WHERE p.id = $proj_id OR p.titre = $proj_name
                    CREATE (i:Item {
                        id: $item_id,
                        titre: $titre,
                        type: $type,
                        statut: $statut,
                        priorite: 'NORMALE',
                        description: $description,
                        pos_x: coalesce(p.pos_x, 0.0) + $offset_x,
                        pos_y: coalesce(p.pos_y, 0.0) + $offset_y,
                        created_at: $now,
                        updated_at: $now
                    })
                    CREATE (p)-[:LIÉ_À {type: 'CONTRIBUE_A', created_at: $now}]->(i)
                    """,
                    {
                        "proj_id": target_proj_id,
                        "proj_name": proj_name,
                        "item_id": item_id,
                        "titre": action.title,
                        "type": item_type,
                        "statut": act_statut,
                        "description": "\n".join(desc_parts),
                        "offset_x": offset_x,
                        "offset_y": offset_y,
                        "now": now,
                    },
                )
                created_nodes_count += 1

            elif action.action_type == ActionTypeEnum.ADD_BLOCKER:
                item_id = str(uuid.uuid4())
                blocker_desc = f"[BLOCAGE] {action.notes or ''}\nDiscipline: {action.discipline.value}"

                await session.run(
                    """
                    MATCH (p:Item) WHERE p.id = $proj_id OR p.titre = $proj_name
                    CREATE (i:Item {
                        id: $item_id,
                        titre: $titre,
                        type: 'TACHE',
                        statut: 'BLOQUE',
                        priorite: 'HAUTE',
                        description: $description,
                        pos_x: coalesce(p.pos_x, 0.0) + 200.0,
                        pos_y: coalesce(p.pos_y, 0.0) + 200.0,
                        created_at: $now,
                        updated_at: $now
                    })
                    CREATE (p)-[:LIÉ_À {type: 'BLOQUE_PAR', created_at: $now}]->(i)
                    """,
                    {
                        "proj_id": target_proj_id,
                        "proj_name": proj_name,
                        "item_id": item_id,
                        "titre": f"⚠️ {action.title}",
                        "description": blocker_desc,
                        "now": now,
                    },
                )
                created_nodes_count += 1

    logger.info(
        "Scratchpad items applied successfully",
        created_nodes=created_nodes_count,
        updated_nodes=updated_nodes_count,
        created_links=created_links_count,
    )

    return {
        "status": "success",
        "message": f"Procédure/actions appliquées ({created_nodes_count} nœuds créés, {created_links_count} liaisons établies).",
        "created_nodes": created_nodes_count,
        "updated_nodes": updated_nodes_count,
        "created_links": created_links_count,
    }


# ------------------------------------------------------------------------------
# POST /api/v1/agent/run-task — Déclencher l'agent autonome de maintenance GitHub
# ------------------------------------------------------------------------------
@router.post(
    "/run-task",
    response_model=AgentRunTaskResponse,
    summary="Exécuter une tâche autonome de maintenance/doc via Gemini & GitHub",
)
@router.post(
    "/v1/run-task",
    response_model=AgentRunTaskResponse,
    include_in_schema=False,
)
async def run_agent_maintenance_task(
    body: AgentRunTaskRequest,
    _user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    """Reçoit une instruction textuelle, consulte le dépôt GitHub via Gemini 2.5 Flash,
    rédige les modifications nécessaires et soumet des Pull Requests.
    """
    logger.info("Triggering agent maintenance task", prompt=body.task_instruction, user=_user.email)

    try:
        res = await run_agent_task(
            prompt=body.task_instruction,
            session=session,
            project_id=body.project_id,
        )
        return AgentRunTaskResponse(
            status=res.get("status", "COMPLETED"),
            message=res.get("message", ""),
            pr_urls=res.get("pr_urls", []),
            action_id=res.get("action_id"),
        )
    except ValueError as val_err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(val_err),
        )
    except Exception as err:
        logger.error("Error running agent task", error=str(err))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erreur d'exécution de l'agent : {str(err)}",
        )


# ------------------------------------------------------------------------------
# GET /api/v1/agent/history — Obtenir l'historique des propositions & PRs
# ------------------------------------------------------------------------------
@router.get(
    "/history",
    response_model=AgentHistoryResponse,
    summary="Consulter l'historique des actions de l'agent et statut des PRs",
)
@router.get(
    "/v1/history",
    response_model=AgentHistoryResponse,
    include_in_schema=False,
)
async def get_agent_history(
    _user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
):
    """Récupère la liste des propositions d'actions antérieures et les PRs associées depuis Neo4j."""
    try:
        records = await run_query(
            session,
            """
            MATCH (a:AgentAction)
            OPTIONAL MATCH (a)-[:CREATED_PR]->(pr:PullRequest)
            WITH a, collect(pr.url) AS pr_urls
            RETURN a.id AS action_id,
                   a.prompt AS prompt,
                   a.status AS status,
                   a.response_text AS response_text,
                   a.created_at AS created_at,
                   pr_urls
            ORDER BY a.created_at DESC
            LIMIT 50
            """,
        )

        history_items = []
        for r in records:
            urls = [u for u in r.get("pr_urls", []) if u]
            history_items.append(
                AgentHistoryItem(
                    action_id=r.get("action_id") or "",
                    prompt=r.get("prompt") or "",
                    status=r.get("status") or "UNKNOWN",
                    response_text=r.get("response_text") or "",
                    created_at=r.get("created_at") or "",
                    pr_urls=urls,
                )
            )

        return AgentHistoryResponse(history=history_items)

    except Exception as e:
        logger.error("Error retrieving agent history", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erreur lors de la récupération de l'historique : {str(e)}",
        )

