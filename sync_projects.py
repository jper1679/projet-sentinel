"""Synchronise les descriptions des projets depuis C:\\Users\\Jean-Philippe\\git vers projects_catalog/."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import shutil
import subprocess
import os

DESCRIPTION_FILENAME = "PROJECT_DESCRIPTION.md"


def make_slug(name: str) -> str:
    """Convertit un nom de dossier en slug URL sûr."""
    return re.sub(r"[^a-zA-Z0-9._-]+", "-", name).strip("-").lower()


def extract_summary(markdown_text: str, max_len: int = 220) -> str | None:
    """Extrait le premier paragraphe textuel pertinent du markdown."""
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

        # Ignorer titres, tableaux, séparateurs, citations, listes pures au tout début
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

        # Si c'est une puce et qu'on n'a pas encore de paragraphe, on ignore si un vrai paragraphe suit,
        # mais on nettoie sinon.
        if re.match(r"^[-*+]\s+", line) or re.match(r"^\d+\.\s+", line):
            if paragraph_lines:
                break
            continue

        paragraph_lines.append(line)

    if not paragraph_lines:
        return None

    text = " ".join(paragraph_lines)
    # Nettoyer le markdown inline
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = text.replace("**", "").replace("__", "").replace("`", "")
    text = re.sub(r"\s+", " ", text).strip()

    if not text:
        return None
    if len(text) > max_len:
        return text[: max_len - 1].rstrip() + "…"
    return text


def get_git_remote(project_dir: Path) -> str | None:
    """Récupère l'URL du remote origin sans aucune crédentielle."""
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


def sync_projects(root_dir: Path, out_dir: Path) -> dict:
    """Scanne root_dir et met à jour out_dir/manifest.json + fichiers PROJECT_DESCRIPTION.md."""
    out_dir.mkdir(parents=True, exist_ok=True)
    projects: list[dict] = []
    active_slugs: set[str] = set()

    entries = [
        e for e in root_dir.iterdir()
        if e.is_dir() and not e.name.startswith(".")
    ]
    entries.sort(key=lambda p: p.name.lower())

    for entry in entries:
        slug = make_slug(entry.name)
        active_slugs.add(slug)
        desc_path = entry / DESCRIPTION_FILENAME
        target_dir = out_dir / slug
        target_desc = target_dir / DESCRIPTION_FILENAME

        git_remote = get_git_remote(entry)
        has_description = False
        file_size = 0
        summary: str | None = None

        if desc_path.is_file():
            content = desc_path.read_text(encoding="utf-8", errors="replace")
            if content.strip():
                has_description = True
                stat = desc_path.stat()
                file_size = stat.st_size
                updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
                summary = extract_summary(content)
                target_dir.mkdir(parents=True, exist_ok=True)
                shutil.copy2(desc_path, target_desc)

        if not has_description:
            stat = entry.stat()
            updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
            if target_desc.exists():
                target_desc.unlink()
            if target_dir.exists() and not any(target_dir.iterdir()):
                target_dir.rmdir()

        projects.append(
            {
                "slug": slug,
                "name": entry.name,
                "path": str(entry),
                "has_description": has_description,
                "description_filename": DESCRIPTION_FILENAME,
                "summary": summary,
                "updated_at": updated_at,
                "git_remote": git_remote,
                "file_size": file_size,
            }
        )

    # Nettoyer les sous-dossiers obsolètes dans out_dir
    for child in out_dir.iterdir():
        if child.is_dir() and child.name not in active_slugs:
            shutil.rmtree(child, ignore_errors=True)

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "description_filename": DESCRIPTION_FILENAME,
        "projects": projects,
    }
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return manifest


def push_catalog_to_nas(out_dir: Path, sentinel_dir: Path) -> None:
    """Copie projects_catalog vers le partage SMB du NAS (nas_share_dir/projects_catalog)."""
    cfg_path = sentinel_dir / "nas_config.json"
    if not cfg_path.is_file():
        raise FileNotFoundError(f"Configuration NAS introuvable : {cfg_path}")

    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    nas_share = cfg.get("nas_share_dir")
    if not nas_share:
        raise ValueError("nas_share_dir manquant dans nas_config.json")

    dst_catalog = Path(nas_share) / "projects_catalog"
    dst_catalog.mkdir(parents=True, exist_ok=True)

    manifest_src = out_dir / "manifest.json"
    manifest_data = json.loads(manifest_src.read_text(encoding="utf-8"))
    active_slugs = {p["slug"] for p in manifest_data.get("projects", []) if p.get("has_description")}

    # Copier manifest.json
    shutil.copy2(manifest_src, dst_catalog / "manifest.json")

    # Copier chaque fichier description actif
    for slug in active_slugs:
        src_desc = out_dir / slug / DESCRIPTION_FILENAME
        if src_desc.is_file():
            dst_slug_dir = dst_catalog / slug
            dst_slug_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_desc, dst_slug_dir / DESCRIPTION_FILENAME)

    # Supprimer les dossiers obsolètes côté NAS
    for child in dst_catalog.iterdir():
        if child.is_dir() and child.name not in active_slugs:
            shutil.rmtree(child, ignore_errors=True)

    print(f"Catalogue synchronisé vers le NAS : {dst_catalog}")


def main() -> None:
    sentinel_dir = Path(__file__).resolve().parent
    default_root = os.environ.get("PROJECTS_ROOT_DIR") or str(sentinel_dir.parent)
    default_out = str(sentinel_dir / "projects_catalog")

    parser = argparse.ArgumentParser(description="Synchronise les descriptions des projets Sentinel.")
    parser.add_argument("--root", default=default_root, help="Dossier racine contenant les projets")
    parser.add_argument("--out", default=default_out, help="Dossier de sortie projects_catalog")
    parser.add_argument("--push-nas", action="store_true", help="Copie aussi projects_catalog vers le partage SMB du NAS")
    args = parser.parse_args()

    manifest = sync_projects(Path(args.root), Path(args.out))
    total = len(manifest["projects"])
    documented = sum(1 for p in manifest["projects"] if p["has_description"])
    print(f"Catalogue généré : {documented}/{total} projets documentés ({args.out})")

    if args.push_nas:
        push_catalog_to_nas(Path(args.out), sentinel_dir)


if __name__ == "__main__":
    main()
