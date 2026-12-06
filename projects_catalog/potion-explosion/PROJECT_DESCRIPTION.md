# Potion Explosion Dispenser (`potion-explosion`)

Projet de rétro-ingénierie géométrique, de génération d'ornements vectoriels et de modélisation CAO 2D/3D en Python pour fabriquer à la **découpeuse laser** et valider en 3D un distributeur de billes pour le jeu de société *Potion Explosion* (16 pièces en contreplaqué 3 mm).

## Objectifs

- Extraire avec précision les 16 pièces à partir d'un plan PDF source (`lasercut/potion_explotion_version_2.1 (1).pdf`) en géométries fermées (*watertight*).
- Générer automatiquement des gravures et textures thématiques Victorien / Steampunk / Alchimie prêtes pour la découpe et la gravure laser.
- Vérifier l'assemblage mécanique complet en 3D avant découpe et exporter des fichiers exploitables dans LightBurn, Fusion 360 et slicers/visionneuses 3D.

## Fonctionnalités principales

- **Extraction et reconstruction des pièces (`scripts/build_pieces.py`, `inspect_geometry.py`, `solve_assembly.py`)** : Analyse des polygones 2D du PDF et validation des tenons/mortaises et cales internes.
- **Génération artistique vectorielle (`scripts/generate_artwork.py`)** :
  - Couvercle : fiole de potion, vapeurs mystiques, filigranes d'angle, cadre festonné et mouche iconique.
  - Panneaux latéraux : bordures étagées, poignée de tiroir d'apothicaire, texture grain de bois.
  - Séparateur à arches, butées avant, paroi arrière avec chiffres romains (`I` à `V`) et repères de chargement.
- **Pipeline d'export complet (`scripts/build_full_project.py`, `scripts/build_3d_model.py`)** :
  - Fichiers laser multi-calques (`CUT`, `ENGRAVE_FILL`, `VECTOR_SCORE`, `WOOD_GRAIN`) en **SVG**, **DXF** et **LBRN2** (LightBurn natif).
  - Modèle 3D assemblé (extrusion 3.0 mm) exporté en **STEP**, **STL** et **OBJ**, plus script API Fusion 360 (`output/build_dispenser_fusion360.py`).
  - Aperçus visuels PNG (`dispenser_3d_render.png`, `laser_cutting_preview.png`).

## Architecture & Stack technique

- **Langage** : Python 3.11.
- **Géométrie 2D & CAO 3D** : `shapely`, `build123d`, `numpy`, `svgwrite`, `ezdxf`, `matplotlib`.

## Structure du dépôt

```text
potion-explosion/
├── lasercut/                 # Plan PDF source v2.1
├── photos_from_original/     # Photos de référence du distributeur original
├── analysis/                 # Masques, rendus intermédiaires, test_box.step
├── scripts/
│   ├── build_pieces.py       # Reconstruction des 16 polygones depuis le PDF
│   ├── generate_artwork.py   # Motifs Victorien/Alchimie & grain de bois
│   ├── build_3d_model.py     # Assemblage B-Rep 3D (build123d)
│   ├── build_full_project.py # Pipeline complet 2D + 3D + rendu
│   └── inspect_*.py / solve_assembly.py
└── output/                   # Exports finaux (.lbrn2, .svg, .dxf, .step, .stl, .obj, .png)
```

## Prérequis, Configuration & Démarrage

```bash
pip install shapely numpy svgwrite ezdxf build123d matplotlib
python scripts/build_full_project.py
```

Les fichiers prêts pour LightBurn (`output/potion_explosion_dispenser.lbrn2`) et Fusion 360 (`output/potion_explosion_dispenser_assembly.step`) sont générés dans `output/`.

## État actuel & Guide de reprise

- Tous les exports (`.lbrn2`, `.svg`, `.dxf`, `.step`, `.stl`, `.obj`) sont déjà générés dans `output/`.
- Épaisseur matière paramétrée à `t = 3.0` mm (`inside_w = 155.15` mm, `total_len = 272.78` mm) ; adapter `t` dans `scripts/build_3d_model.py` si vous utilisez du contreplaqué d'une autre épaisseur réelle.
