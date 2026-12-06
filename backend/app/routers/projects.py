# ==============================================================================
# Projet Sentinel — Router Projects (Catalogue des projets Git)
# GET /api/projects/        → Liste des projets et état de documentation
# GET /api/projects/{slug}  → Détail + contenu PROJECT_DESCRIPTION.md
# ==============================================================================

from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
from typing import Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.auth.dependencies import CurrentUser
from app.config import get_settings

router = APIRouter()
settings = get_settings()

DESCRIPTION_FILENAME = "PROJECT_DESCRIPTION.md"


class ProjectSummary(BaseModel):
    slug: str
    name: str
    path: str
    has_description: bool
    description_filename: str = DESCRIPTION_FILENAME
    summary: Optional[str] = None
    updated_at: str
    git_remote: Optional[str] = None
    file_size: int = 0


class ProjectDetail(ProjectSummary):
    content: Optional[str] = None


def _make_slug(name: str) -> str:
    return re.sub(r"[^a-zA-Z0-9._-]+", "-", name).strip("-").lower()


def _extract_summary(markdown_text: str, max_len: int = 220) -> Optional[str]:
    in_code_block = False
    paragraph_lines: list[str] = []

    for raw_line in markdown_text.splitlines():
        line = raw_line.strip()
        if line.startswith("```"):
            in_code_block = not in_code_block
            continue
        if in_code_block:
            continue

        if not line:
            if paragraph_lines:
                break
            continue

        if (
            line.startswith("#")
            or line.startswith("|")
            or line.startswith("---")
            or line.startswith("===")
            or line.startswith(">")
        ):
            if paragraph_lines:
                break
            continue

        if re.match(r"^[-*+]\s+", line) or re.match(r"^\d+\.\s+", line):
            if paragraph_lines:
                break
            continue

        paragraph_lines.append(line)

    if not paragraph_lines:
        return None

    text = " ".join(paragraph_lines)
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = text.replace("**", "").replace("__", "").replace("`", "")
    text = re.sub(r"\s+", " ", text).strip()

    if not text:
        return None
    if len(text) > max_len:
        return text[: max_len - 1].rstrip() + "…"
    return text


def _get_git_remote(project_dir: Path) -> Optional[str]:
    if not (project_dir / ".git").exists():
        return None
    try:
        res = subprocess.run(
            ["git", "-C", str(project_dir), "config", "--get", "remote.origin.url"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
            check=False,
        )
        if res.returncode != 0:
            return None
        remote = res.stdout.strip()
        if not remote:
            return None
        return re.sub(r"://[^/@]+@", "://", remote)
    except Exception:
        return None


def _resolve_catalog_dir() -> Optional[Path]:
    candidates = []
    if settings.projects_catalog_dir:
        candidates.append(Path(settings.projects_catalog_dir))
    candidates.append(Path(__file__).resolve().parents[3] / "projects_catalog")

    for candidate in candidates:
        if (candidate / "manifest.json").is_file():
            return candidate
    return None


def _scan_root_projects(root_dir: Path) -> list[tuple[ProjectSummary, Optional[Path]]]:
    entries = [e for e in root_dir.iterdir() if e.is_dir() and not e.name.startswith(".")]
    entries.sort(key=lambda p: p.name.lower())

    results: list[tuple[ProjectSummary, Optional[Path]]] = []
    for entry in entries:
        slug = _make_slug(entry.name)
        desc_path = entry / DESCRIPTION_FILENAME
        git_remote = _get_git_remote(entry)

        has_description = False
        file_size = 0
        summary: Optional[str] = None
        readable_path: Optional[Path] = None

        if desc_path.is_file():
            content = desc_path.read_text(encoding="utf-8", errors="replace")
            if content.strip():
                has_description = True
                stat = desc_path.stat()
                file_size = stat.st_size
                updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
                summary = _extract_summary(content)
                readable_path = desc_path

        if not has_description:
            stat = entry.stat()
            updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()

        results.append(
            (
                ProjectSummary(
                    slug=slug,
                    name=entry.name,
                    path=str(entry),
                    has_description=has_description,
                    description_filename=DESCRIPTION_FILENAME,
                    summary=summary,
                    updated_at=updated_at,
                    git_remote=git_remote,
                    file_size=file_size,
                ),
                readable_path,
            )
        )

    return results


def _load_projects() -> list[tuple[ProjectSummary, Optional[Path]]]:
    if settings.projects_root_dir:
        root_dir = Path(settings.projects_root_dir)
        if root_dir.is_dir():
            return _scan_root_projects(root_dir)

    catalog_dir = _resolve_catalog_dir()
    if catalog_dir is None:
        return []

    manifest_path = catalog_dir / "manifest.json"
    data = json.loads(manifest_path.read_text(encoding="utf-8", errors="replace"))
    desc_name = data.get("description_filename") or DESCRIPTION_FILENAME

    results: list[tuple[ProjectSummary, Optional[Path]]] = []
    for raw in data.get("projects", []):
        slug = str(raw.get("slug") or _make_slug(str(raw.get("name") or "")))
        has_description = bool(raw.get("has_description"))
        desc_file = catalog_dir / slug / desc_name
        readable_path = desc_file if (has_description and desc_file.is_file()) else None
        if has_description and readable_path is None:
            has_description = False

        results.append(
            (
                ProjectSummary(
                    slug=slug,
                    name=str(raw.get("name") or slug),
                    path=str(raw.get("path") or ""),
                    has_description=has_description,
                    description_filename=desc_name,
                    summary=raw.get("summary"),
                    updated_at=str(
                        raw.get("updated_at")
                        or datetime.now(timezone.utc).isoformat()
                    ),
                    git_remote=raw.get("git_remote"),
                    file_size=int(raw.get("file_size") or 0),
                ),
                readable_path,
            )
        )

    return results


@router.get("/", response_model=list[ProjectSummary], summary="Lister tous les projets du catalogue")
async def list_projects(_user: CurrentUser):
    return [summary for summary, _ in _load_projects()]


@router.get("/{slug}", response_model=ProjectDetail, summary="Lire la description détaillée d'un projet")
async def get_project_detail(slug: str, _user: CurrentUser):
    if "/" in slug or "\\" in slug or ".." in slug:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Slug invalide")

    for summary, desc_path in _load_projects():
        if summary.slug == slug:
            content: Optional[str] = None
            if desc_path is not None and desc_path.is_file():
                content = desc_path.read_text(encoding="utf-8", errors="replace")
            return ProjectDetail(**summary.model_dump(), content=content)

    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Projet introuvable")
