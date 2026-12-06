# Sentinel (`sentinel`)

Application PLM/ALM par graphe orientée gestion de projets, planification opérationnelle et ingénierie assistée par IA, déployée en conteneurs Docker sur le NAS XPEnology/Synology (`http://192.168.2.114:9080`).

## Objectifs

- Centraliser idées, tâches, projets, composants, procédures et dépendances techniques dans un graphe **Neo4j** unique.
- Offrir plusieurs vues complémentaires sur les mêmes données : **Carte Mentale (Mindmap)**, **Kanban Jira**, **Gantt & Dépendances**, **Liste opérationnelle** et **Catalogue des Projets Git**.
- Accélérer la capture brute (*Brain Dump*) grâce à un module IA **Gemini** (`Ctrl+K`) garantissant zéro perte de données (`:LogEntry`).

## Fonctionnalités principales

- **Carte Mentale Interactive (`/`)** : Canevas React Flow (`@xyflow/react`), nœuds typés (`IDEE`, `TACHE`, `PROJET`, `COMPOSANT`, `PROCEDURE`, `ETAPE`), liaisons typées (`EXECUTE_AVANT`, `BLOQUEE_PAR`, `RATTACHE_A`, `SUIVIE_DE`, `CONTIENT_ETAPE`, `LIE_A`), groupement en blocs solidaires (`group_id`), auto-arrangement global ou sélectif, visibilité de champs configurable et import de cartes `.xmind` (`xmind_parser.py`).
- **Fiche Nœud style Jira (`/node/:id`)** : Édition complète (Markdown, statut, priorité, estimation temps/coût, gestion des relations directes).
- **Tableau Kanban (`/kanban`)** : Colonnes par statut (`BACKLOG`, `A_FAIRE`, `EN_COURS`, `TERMINE`, `BLOQUE`) avec création rapide.
- **Diagramme de Gantt (`/gantt`)** : Ordonnancement topologique automatique par phases depuis `EXECUTE_AVANT`, `SUIVIE_DE` et `BLOQUEE_PAR`.
- **Vue Liste Opérationnelle (`/list`)** : Filtre rapide **« Actionnable maintenant »** (masque les tâches terminées ou bloquées par une dépendance non terminée) et filtre par durée estimée (`< 30 min`, `≤ 1h`, `1h+`, `4h+`).
- **Catalogue des Projets (`/projects`)** : Inventaire des projets de `C:\Users\Jean-Philippe\git` alimenté par `sync_projects.py` et lecteur Markdown des fichiers `PROJECT_DESCRIPTION.md`.
- **Daily Scratchpad IA (`Ctrl+K`)** : Mode *Brain Dump* multi-projets via Gemini (`google-genai`), extraction de durées/coûts/dépendances et sauvegarde systématique du texte brut dans `:LogEntry`.
- **Automatisation & Ops** : Bot Discord 24/7 (`app/workers/discord_bot.py`) et agent de maintenance GitHub (`PyGithub`) ouvrant des Pull Requests.

## Architecture & Stack technique

- **Backend** : Python 3.11, FastAPI `0.115.5`, Uvicorn, Pydantic v2, `neo4j` driver `5.27.0`, JWT + RBAC (`passlib`/`bcrypt`), `structlog`, `google-genai`, `PyGithub`, `discord.py`.
- **Base de données** : Neo4j `5.21-community` (avec plugin APOC et volume persistant `neo4j_data:/data`).
- **Frontend** : React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router v6, Zustand, Axios, `@xyflow/react`, `lucide-react`.
- **Infrastructure** : Docker Compose (5 services : `neo4j`, `backend`, `discord_bot`, `frontend`, `nginx` en reverse proxy sur le port `9080`).

## Structure du dépôt

```text
sentinel/
├── docker-compose.yml       # Orchestration Neo4j, Backend, Discord Bot, Frontend, Nginx
├── deploy_nas.py / .bat     # Sync SMB + Git + sauvegarde Neo4j + rebuild Docker sur NAS
├── sync_projects.py         # Synchronisation des PROJECT_DESCRIPTION.md vers projects_catalog/
├── SystemDescription.md     # Description haut niveau maintenue selon AGENTS.md
├── backend/app/
│   ├── main.py / config.py  # FastAPI + lifespan + Settings
│   ├── auth/                # JWT, bcrypt, RBAC
│   ├── database/            # Connexion Neo4j, queries, migrations idempotentes
│   ├── models/ & schemas/   # Modèles Item, Link, User, Agent
│   ├── routers/             # auth, nodes, links, mailer, agent, projects
│   ├── services/            # gemini_agent, github_agent, xmind_parser, mailer
│   └── workers/             # discord_bot.py
├── frontend/src/
│   ├── App.tsx              # Routes privées (/, /kanban, /gantt, /list, /projects, /node/:id)
│   ├── views/               # MindmapBoard, KanbanView, GanttView, TaskListView, ProjectsView, NodeDetailView
│   ├── components/          # Toolbar, ScratchpadModal, ImportXMindModal, MarkdownRenderer...
│   └── services/ & store/   # Client Axios, services API, store Zustand
├── nginx/default.conf       # Reverse proxy /api/* -> backend:8000, / -> frontend:80
└── projects_catalog/        # Manifeste et copies des PROJECT_DESCRIPTION.md pour Docker
```

## Prérequis, Configuration & Démarrage

1. Copier `.env.example` → `.env` et renseigner `NEO4J_PASSWORD`, `JWT_SECRET_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GEMINI_API_KEY`, et optionnellement `BREVO_API_KEY`, `GITHUB_TOKEN`, `DISCORD_BOT_TOKEN`.
2. **Déploiement NAS complet** : `python deploy_nas.py` (ou `deploy_nas.bat`).
3. **Sync live du catalogue Projets uniquement** : `python sync_projects.py --push-nas`.
4. **Développement local** :
   - Backend : `uvicorn app.main:app --reload --port 8000` (avec Neo4j sur `bolt://localhost:7687`).
   - Frontend : `cd frontend && npm install && npm run dev` (`http://localhost:5173`).

## État actuel & Guide de reprise

- En production sur le NAS à l'adresse `http://192.168.2.114:9080` (Swagger `/docs`, Neo4j Browser `:7474`).
- **Règle de dépôt (`AGENTS.md`)** : Toute modification d'une fonctionnalité utilisateur ou d'architecture majeure doit être reportée dans `SystemDescription.md`.
- **Persistance** : `deploy_nas.py` effectue `docker compose down --remove-orphans` (sans `-v`) afin de préserver intégralement `neo4j_data`.
- **À noter au redémarrage** : Neo4j met ~20–30 s à ouvrir Bolt `7687` ; si `sentinel_backend` répond 502 au tout début, attendre ou exécuter `docker restart sentinel_backend`.
