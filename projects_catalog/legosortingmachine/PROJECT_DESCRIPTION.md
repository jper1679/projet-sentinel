# LegoSortingMachine (Archive Snapshot `older backup`)

Archive de sauvegarde locale d'une version antérieure du projet **Sorter V2** (machine de tri LEGO open-source `basicallysource/sorter-v2`), conservée dans le sous-dossier `older backup/` (état de juillet–août 2026). Le développement actif se poursuit dans le dépôt principal **`sorter-v2`**.

## Objectifs

- Conserver une copie de référence horodatée des schémas électroniques, firmwares, logiciels (Sorter, Hive, SorterOS) et documentations tels qu'ils étaient avant les évolutions plus récentes de `sorter-v2`.
- Permettre de comparer d'anciens comportements, configurations (`machine.example.toml`) ou scripts de démarrage (`start_backend.bat`, `start_frontend.bat`).

## Contenu de l'archive (`older backup/`)

- **Électronique (`older backup/electronics/`)** : Projets KiCad, faisceaux de câblage (`wire_harness/`) et carte d'adaptation (`Downloads/0_Adapter_Board/`).
- **Mécanique (`older backup/mechanical/`)** : Documentation CAO Onshape du châssis, trémie en C et distribution.
- **Logiciel (`older backup/software/`)** :
  - `sorter/` : Backend Python (`uv`) et interface frontend SvelteKit/Node.js de pilotage du trieur.
  - `hive/` : Plateforme communautaire (backend + frontend + docker-compose) de partage de profils de tri.
  - `firmware/sorter_interface_firmware/` : Firmware pour Raspberry Pi Pico (`feeder` et `distribution`).
  - `sorteros/`, `training/`, `systemd/`, `scripts/` : Outils système, entraînement de détection d'objets et scripts d'installation (`install.sh`, `dev.sh`).
- **Documentation Jekyll (`older backup/docs/`)** : Guides matériels, recherche ML/vision, revue de comportement C1-C3 et concepts UX.

## Architecture & Stack technique (Archive)

- **Matériel cible** : Raspberry Pi 5 + accélérateur IA (Hailo-8 / RKNN), caméras USB OV9732, moteurs pas-à-pas + pilotes TMC2209, servos série ST3215, cartes à base de Raspberry Pi Pico.
- **Logiciel** : Python 3.12/3.13 (`uv`), Node.js 20+ (SvelteKit), Pico SDK (C/C++), Jekyll (docs).

## État actuel & Guide de reprise

- **Statut** : Archive de référence en lecture seule (`older backup/`).
- **Pour reprendre le développement actif** : Utiliser le projet **`sorter-v2`** dans `C:\Users\Jean-Philippe\git\sorter-v2` qui contient la version la plus récente.
- Si vous devez exécuter cet instantané précis sous Windows : utiliser `older backup/start_backend.bat` et `older backup/start_frontend.bat` après avoir configuré `older backup/software/.env` et `machine.toml`.
