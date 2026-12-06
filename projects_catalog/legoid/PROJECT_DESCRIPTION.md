# LegoID (`legoID`)

Système complet d'identification de pièces LEGO par vision par ordinateur et de gestion d'inventaire/collection/tri LEGO, déployé sur le NAS (`legoid-server`, ports `8000` et `8085`) et piloté depuis des clients tablette/desktop Flet et Web.

## Objectifs

- Identifier rapidement des pièces LEGO via photo/caméra (API **Brickognize** + traitement d'image).
- Centraliser et suivre l'inventaire complet de la collection (sets, pièces en vrac, minifigurines, pièces manquantes, listes de souhaits BrickLink).
- Assurer la synchronisation bidirectionnelle avec l'écosystème de tri automatisé (`sorter-v2` / Hive) : profils de tri, suivi des exécutions (*sorter runs*), inspection des bacs et génération d'étiquettes PDF.

## Fonctionnalités principales

- **Backend REST FastAPI (`serveur/`)** :
  - `predict.py` : Reconnaissance visuelle des pièces via Brickognize.
  - `inventory.py`, `loose_parts.py`, `minifigs.py` : Gestion complète des sets, pièces en vrac, minifigurines et intégration BrickLink / Rebrickable / Brickset.
  - `hive.py` : Interface avec le trieur automatisé / Hive (synchronisation des bacs, runs de tri, télémétrie, transferts).
  - `images.py`, `tables.py`, `users.py`, `ota.py` : Gestion du cache d'images, tables de correspondance, utilisateurs et mises à jour OTA des clients.
  - Persistance SQLite (`/app/data/legoid.db` en Docker).
- **Client Tablette / Desktop Flet (`client_tablette/`)** :
  - Vues riches : Identification (`identification_view.py`), Inventaire (`inventory_view.py`), Sets (`sets_view.py`), Pièces en vrac (`loose_parts_view.py`), Minifigs (`minifigs_view.py`), Pièces manquantes (`missing_parts_view.py`), Suivi du trieur (`sorter_runs_view.py`), Étiquettes (`labels_view.py`), Statistiques (`stats_view.py`), Optimiseur de transferts (`transfer_optimizer_dialog.py`), Synchro Hive (`hive_sync_dialog.py`), Wiki d'aide (`help_wiki_view.py`).
  - Mise à jour automatique client (`updater.py`, `version.json`).
- **Interface Web légère (`frontend/`) & Client Windows (`client_windows/`)**.
- **Outils d'audit et diagnostic (racine)** : Nombreux scripts Python pour l'audit des bacs du trieur, l'analyse des taux de rejet et le nettoyage d'inventaires.

## Architecture & Stack technique

- **Backend** : Python 3.10+, FastAPI, Uvicorn, SQLAlchemy / SQLite (`legoid.db`), Pydantic.
- **Clients** : Flet (Flutter pour Python) dans `client_tablette/` + Web statique dans `frontend/`.
- **APIs externes** : Brickognize, BrickLink (OAuth 1.0a & scraping authentifié), Rebrickable, Brickset.
- **Déploiement** : Docker (`Dockerfile`, `docker-compose.yml` exposant les ports `8000` et `8085`).

## Structure du dépôt

```text
legoID/
├── Dockerfile / docker-compose.yml # Conteneur serveur (ports 8000, 8085)
├── .env.example                    # Clés API requises (Brickognize, BrickLink, Rebrickable, Brickset)
├── serveur/
│   ├── main.py                     # Application FastAPI
│   ├── models.py / schemas.py      # Modèles SQLite et schémas Pydantic
│   ├── database.py                 # Connexion DB
│   ├── Lego_colors.py              # Référentiel des couleurs LEGO
│   ├── routers/                    # Endpoints REST (predict, inventory, hive, minifigs, ota...)
│   └── core/ & test_*.py           # Logique métier et tests Pytest
├── client_tablette/
│   ├── main.py                     # Client Flet complet (vues, cache images, updater OTA)
│   ├── views/                      # Vues métier (inventaire, trieur, étiquettes, stats...)
│   └── requirements/               # Spécifications fonctionnelles par vue (.md)
├── client_windows/                 # Client Windows alternatif
├── frontend/                       # Interface web (index.html, app.js, style.css)
├── data/ & resources/              # Base SQLite, collection_master.xml, images
└── Doc/ & docs_wiki/               # Documentation interne
```

## Prérequis, Configuration & Démarrage

1. Copier `.env.example` → `.env` et renseigner les clés API (`BRICKOGNIZE_API_KEY`, `REBRICKABLE_API_KEY`, `BRICKSET_API_KEY`, `BRICKLINK_*`).
2. **Serveur (Docker)** : `docker-compose up -d` (ports `8000` et `8085`).
3. **Serveur (local)** : `.\.venv\Scripts\python.exe -m uvicorn serveur.main:app --host 0.0.0.0 --port 8000 --reload`.
4. **Client Flet** : Configurer `client_tablette/config.json` avec l'IP du serveur puis `.\.venv\Scripts\flet.exe run client_tablette/main.py`.

## État actuel & Guide de reprise

- **Sécurité des données** : `resources/collection_master.xml` et `data/legoid.db` contiennent les données de production de la collection ; ne jamais les écraser sans sauvegarde préalable.
- **Tests** : Plusieurs suites de tests existent dans `serveur/test_*.py` (`pytest`).
- **Spécifications** : Chaque vue du client dispose d'un document d'exigences détaillé dans `client_tablette/requirements/` et `serveur/roadmap.md`.
- **Intégration NAS** : Le conteneur `legoid-server` tourne en continu sur le NAS (`http://192.168.2.114:8000`) et dialogue avec `sorter-v2`.
