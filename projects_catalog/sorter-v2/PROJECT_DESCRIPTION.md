# Sorter V2 (`sorter-v2`)

Dépôt principal actif (fork `jper1679/sorter-v2` de `basicallysource/sorter-v2`) de la machine de tri automatisée de pièces LEGO **Sorter V2** : mécanique, électronique, firmware embarqué, logiciel de pilotage, plateforme cloud Hive, SorterOS et entraînement IA.

## Objectifs

- Singulariser automatiquement des pièces LEGO en vrac via une trémie/canal en C à 3 étages, les détecter et les classifier par numéro de pièce (et couleur) en temps réel, puis les acheminer vers le bac de destination correspondant.
- Fournir un écosystème modulaire et reproductible complet (matériel, firmware, OS, interface web, plateforme communautaire Hive et documentation).

## Fonctionnalités principales

- **Backend machine (`software/sorter/backend/`)** : Coordinateur temps réel, machines à états, gestionnaire de vision par ordinateur (caméras USB OV9732, détection d'objets NanoDet / YOLO11s, classification Brickognize / modèles locaux) et API REST/WebSocket.
- **Interface Web locale (`software/sorter/frontend/`)** : UI SvelteKit s'appuyant sur `sorter-design-system` (assistant de configuration, assignation et calibration des caméras, tableau de bord de tri en direct, réglages `machine.toml`).
- **Firmware embarqué (`software/firmware/sorter_interface_firmware/`)** : Firmware Raspberry Pi Pico pour les cartes *feeder* (pas-à-pas + TMC2209) et *distribution* (servos série ST3215, carrousel, goulotte).
- **Hive (`software/hive/`)** : Backend/Frontend + PostgreSQL (Docker) pour la synchronisation de profils de tri, l'échange de modèles et la vérification communautaire (aussi intégré avec `legoID`).
- **SorterOS (`software/sorteros/`)** : Constructeur d'image système pour Orange Pi 5 / Raspberry Pi 5, portail de premier démarrage et services `systemd/`.
- **Entraînement vision (`software/training/`)** : Pipeline reproductible (`uv`, Docker) d'entraînement de modèles de détection.
- **Électronique, Mécanique & Documentation** : Schémas KiCad et faisceaux (`electronics/`), liens CAO Onshape (`mechanical/`), site Jekyll (`docs/`), calculateur de pièces (`parts-calculator/`) et package de réplication (`replication_package/`).

## Architecture & Stack technique

- **Logiciel hôte** : Python 3.12/3.13 (`uv`), FastAPI/Uvicorn, OpenCV, NPU Hailo-8 / RKNN.
- **Frontend & Design System** : Node.js 20+, SvelteKit, TypeScript, `pnpm`.
- **Firmware** : C/C++ avec Raspberry Pi Pico SDK (`make flash-feeder`, `make flash-distribution`).
- **Matériel de référence** : Raspberry Pi 5 / Orange Pi 5, 3× caméras OV9732, TMC2209 UART, servos ST3215, alimentation 12V/24V, extrusions aluminium 2020.

## Structure du dépôt

```text
sorter-v2/
├── AGENTS.md / CLAUDE.md         # Index de navigation et conventions du dépôt
├── README.md                     # Liens officiels (site, docs, parts-calculator)
├── mechanical/                   # Liens CAO et documentation mécanique
├── electronics/                  # Cartes KiCad et wire_harness/
├── docs/                         # Site de documentation Jekyll
├── parts-calculator/             # Catalogue et calculateur de pièces
├── replication_package/          # Package de reproduction matériel
└── software/
    ├── README.md                 # Guide complet d'installation et démarrage
    ├── dev.sh / install.sh       # Scripts développeur et installation Linux
    ├── machine.example.toml      # Modèle de configuration matérielle
    ├── firmware/                 # SorterInterfaceFirmware (Pico)
    ├── sorter/                   # backend/ + frontend/ de la machine
    ├── sorter-design-system/     # Tokens et composants UI partagés
    ├── hive/                     # Plateforme serveur Hive + docker-compose
    ├── sorteros/                 # Image OS et portail de setup
    ├── training/                 # Pipeline d'entraînement ML/Vision
    └── systemd/                  # Services systemd et règles udev Pico
```

## Prérequis, Configuration & Démarrage

1. Consulter `software/README.md` et `AGENTS.md` pour l'ordre d'installation.
2. Préparer `software/.env` (d'après `.env.example`) et `software/machine.toml` (d'après `machine.example.toml`).
3. Démarrer en développement depuis `software/` :

```bash
# Terminal 1 — Interface Web
cd software/sorter/frontend && npm install && npm run dev

# Terminal 2 — Backend Machine (ou ./dev.sh api pour mode UI seul)
cd software/sorter/backend && uv run python main.py
```

Sous Windows, exécuter PowerShell en tant qu'Administrateur si un accès direct aux ports série USB des Pico est requis.

## État actuel & Guide de reprise

- **Branches/Remotes** : `origin` pointe sur le fork personnel (`jper1679/sorter-v2`) et `upstream` sur `basicallysource/sorter-v2`.
- **Historique local** : Les journaux d'exécution récents sont dans `software/logs/` ; `LegoSortingMachine/older backup/` conserve un instantané antérieur.
- **Intégration locale** : Dialogue avec `legoID` (`http://192.168.2.114:8000`) pour les profils de tri, la synchronisation des bacs et l'identification de pièces.
- **Règle de contribution** : Ne jamais commiter de binaires ni utiliser Git LFS dans ce dépôt, et ne jamais publier le contenu de `agents.local/` s'il est présent localement.
