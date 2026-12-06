# BrickStore (`brickstore`)

Clone local du projet open-source **BrickStore** (version `2026.3.2`, licence GPL-3.0, upstream `rgriebl/brickstore`), outil multiplateforme de gestion hors-ligne d'inventaire et de lots pour **BrickLink**.

## Objectifs

- Permettre la consultation, l'édition, la tarification et l'import/export d'inventaires LEGO / BrickLink sans connexion permanente.
- Fournir une référence technique et des outils compatibles avec l'écosystème LEGO de l'atelier (`legoID`, `sorter-v2`, `parts-calculator`).

## Fonctionnalités principales

- **Gestion d'inventaires BrickLink hors-ligne** : Création et manipulation de listes de pièces (`.bsx` / BrickStore XML via `BrickStoreXML.rnc`), lots, prix, quantités, remarques et statuts.
- **Intégration LDraw** : Rendu et visualisation 3D des pièces LEGO (`src/ldraw/`).
- **Scanner & Reconnaissance** : Module `src/scanner/` intégré pour l'identification de pièces.
- **Multi-plateforme & Multilingue** : Interface Desktop (`src/desktop/`) et Mobile (`src/mobile/`), traduite en anglais, allemand, français, espagnol et suédois (`translations/`).
- **Backend asynchrone & Extensions** : Support coroutines C++20 (`QCoro`), mode `BACKEND_ONLY`, et scripts d'extension (`extensions/`).

## Architecture & Stack technique

- **Langage** : C++20 (`CMAKE_CXX_STANDARD 20`) & C.
- **Framework UI / Core** : Qt 6 (`Qt6 Core`, Widgets / QML selon cible Desktop ou Mobile), QCoro `0.12.0`.
- **Build System** : CMake `>= 3.19` avec `CMakePresets.json` et script `configure`.
- **Dépendances tierces** : `minizip`, `lzma`, `sentry` (optionnel via `-DSENTRY=ON`), `QAdwaitaDecorations` (Wayland Linux).

## Structure du dépôt

```text
brickstore/
├── CMakeLists.txt           # Configuration CMake principale
├── CMakePresets.json        # Presets de compilation
├── VERSION_NUMBER           # Version actuelle (2026.3.2)
├── BrickStoreXML.rnc        # Schéma Relax NG des fichiers .bsx
├── src/
│   ├── main.cpp             # Point d'entrée
│   ├── backend/             # Services et logique serveur/base
│   ├── bricklink/           # Modèles et API BrickLink
│   ├── common/              # Utilitaires et modèles partagés
│   ├── desktop/             # Interface bureau Qt Widgets
│   ├── mobile/              # Interface mobile QML/Qt Quick
│   ├── ldraw/               # Rendu 3D LDraw
│   ├── scanner/             # Module scanner de pièces
│   └── utility/             # Utilitaires bas niveau
├── translations/            # Fichiers .ts (en, de, fr, es, sv)
├── docker/, windows/, macos/, unix/, android/
└── 3rdparty/, extensions/, assets/, doc/
```

## Prérequis, Configuration & Démarrage

- **Prérequis** : Compilateur C++20 (MSVC, GCC ou Clang), CMake `>= 3.19`, SDK Qt 6 installé.
- **Compilation typique via CMake** :

```bash
cmake -B build -S . -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
```

Options CMake disponibles : `-DBACKEND_ONLY=ON`, `-DFORCE_MOBILE=ON`, `-DSANITIZE=ON`, `-DMODELTEST=ON`, `-DSENTRY=ON`.

## État actuel & Guide de reprise

- Dépôt suivi depuis `https://github.com/rgriebl/brickstore.git`.
- Vérifier `git status` et `git log -n 5` avant de modifier pour savoir si des patchs locaux ont été appliqués par rapport à l'upstream.
- Utile comme référence de schéma `.bsx` (`BrickStoreXML.rnc`) et de métadonnées BrickLink pour les projets internes `legoID` et `sorter-v2`.
