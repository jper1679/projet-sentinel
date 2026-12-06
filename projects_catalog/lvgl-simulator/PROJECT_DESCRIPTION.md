# LVGL Simulator (`LVGL Simulator`)

Simulateur PC pour la bibliothèque graphique embarquée **LVGL** (basé sur `lvgl/lv_port_pc_vscode`), permettant de développer, prévisualiser et déboguer des interfaces graphiques embarquées sur Windows/Linux/macOS via **SDL2** (avec support optionnel **FreeRTOS**) avant déploiement sur microcontrôleur.

## Objectifs

- Prototyper rapidement des écrans et widgets LVGL en C99/C++17 directement sur PC sans avoir besoin du matériel cible branché.
- Faciliter le portage vers les systèmes embarqués : le code UI écrit dans `src/` est directement réutilisable sur MCU.
- Simuler optionnellement l'ordonnancement temps réel FreeRTOS (`-DUSE_FREERTOS=ON`).

## Fonctionnalités principales

- **Rendu graphique PC via SDL2 (`src/hal/hal.c`)** : Affichage en fenêtre SDL2, gestion souris/clavier (`mouse_cursor_icon.c`), démos intégrées (`lv_demo_widgets`, `lv_demo_benchmark`, etc.).
- **Support FreeRTOS optionnel** : Mode `freertos_main.c` + `FreeRTOS/` configuré avec 512 Mo de heap pour la fenêtre SDL.
- **Options CMake modulaires** : `LV_USE_DRAW_SDL`, `LV_USE_LIBPNG`, `LV_USE_LIBJPEG_TURBO`, `LV_USE_FFMPEG`, `LV_USE_FREETYPE`, et `LVGL_PRO_PROJECT_DIR`.
- **Intégration VS Code** : Workspace `simulator.code-workspace` préconfiguré avec build CMake et debug GDB.

## Architecture & Stack technique

- **Langages** : C99 (`CMAKE_C_STANDARD 99`), C++17 (`CMAKE_CXX_STANDARD 17`).
- **Bibliothèques** : LVGL (`lvgl/`), SDL2 (`FindSDL2`), ThorVG (`lvgl::thorvg`), FreeRTOS (sous-module optionnel).
- **Build System** : CMake `>= 3.12.4`, sortie binaire dans `bin/`.

## Structure du dépôt

```text
LVGL Simulator/
├── CMakeLists.txt             # Configuration CMake (SDL2, LVGL, FreeRTOS)
├── lv_conf.h / lv_conf.defaults
├── simulator.code-workspace   # Workspace VS Code
├── config/                    # Configuration FreeRTOS
├── lvgl/                      # Sous-module LVGL
├── FreeRTOS/                  # Sous-module FreeRTOS
├── src/
│   ├── main.c                 # Boucle principale sans FreeRTOS
│   ├── freertos_main.c        # Point d'entrée avec FreeRTOS activé
│   ├── mouse_cursor_icon.c    # Curseur SDL
│   ├── hal/                   # Couche d'abstraction matérielle SDL2
│   └── freertos/              # Port POSIX FreeRTOS
└── bin/ & build/              # Exécutable compilé et cache CMake
```

## Prérequis, Configuration & Démarrage

1. Installer **SDL2**, **CMake** et un compilateur C/C++ (sous Windows via `vcpkg install sdl2` + MinGW ou MSVC).
2. Compiler et exécuter :

```bash
cmake -B build -S .
cmake --build build --parallel
# Ou avec FreeRTOS :
cmake -B build -S . -DUSE_FREERTOS=ON
```

Dans VS Code : ouvrir `simulator.code-workspace` et lancer *Debug LVGL demo with gdb* (`F5`).

## État actuel & Guide de reprise

- Dépôt suivi depuis `https://github.com/lvgl/lv_port_pc_vscode.git`.
- Note sur le nom du dossier : contient un espace (`LVGL Simulator`), veiller à toujours entourer le chemin de guillemets dans les scripts shell.
- Pour tester une nouvelle interface LVGL, éditer `src/main.c` (ou ajouter des fichiers UI dans `src/` en les ajoutant dans `CMakeLists.txt`).
