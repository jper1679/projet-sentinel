# Gaming Table (`gaming-table`)

Suite de modélisation CAO paramétrique en **Python** (`build123d`) pour une table de jeu de société transformable de style *Wyrmwood Prophecy* (avec plateau élévateur à ciseaux, feuilles étanches, rail d'accessoires, banc coffre et chaises assorties), exportée aux formats **STEP** (Fusion 360) et **STL** (impression 3D).

## Objectifs

- Concevoir en code paramétrique l'ensemble mécanique complet d'une table à manger / table de jeu de 1900 × 1100 mm.
- Permettre l'ajustement centralisé des dimensions, jeux de coulissement, épaisseurs de bois et quincaillerie sans reconstruire le modèle dans un logiciel CAO graphique.
- Produire des assemblages B-Rep propres importables directement dans Autodesk Fusion 360 (`.step`) et des pièces imprimables en 3D (`.stl`).

## Fonctionnalités principales

- **Table complète (`src/table/`)** : Châssis, pieds coniques, tabliers, accoudoirs (110 mm), plateau de jeu encastré (85 mm de profondeur) avec rainure pour tapis néoprène et nervures de rigidité, et 5 feuilles de recouvrement (*toppers*) avec feuillures à chicane anti-renversement et gorge d'étanchéité silicone.
- **Mécanisme élévateur à ciseaux (`src/mechanism/` & `src/hardware/`)** : Bras ciseaux, chariot motorisé/vis sans fin T8, paliers et roulements standard 608 pour élever le plateau de jeu de 85 mm jusqu'au niveau des accoudoirs.
- **Rail d'accessoires périphérique** : Logements pour aimants néodyme 12×3 mm tous les 75 mm, rainure queue d'aronde mécanique et porte-verre assorti.
- **Assises assorties (`src/seating/`)** : Banc de 1500 mm intégrant un coffre de rangement pour les 5 feuilles de table, et chaise ergonomique à assise inclinée et dossier galbé.
- **Exports multi-fichiers (`exports/step/`, `exports/stl/`)** : Export individuel des sous-ensembles et de la suite complète (`gaming_table_suite_complete.step`).

## Architecture & Stack technique

- **Langage** : Python 3.
- **Moteur CAO B-Rep** : `build123d` (`>= 0.13.0`), `numpy`.
- **Formats générés** : STEP (`.step`) et STL (`.stl`).

## Structure du dépôt

```text
gaming-table/
├── main.py                  # Script principal qui assemble et exporte tous les modèles
├── requirements.txt         # build123d, numpy
├── conversation_context.md  # Historique de conception et spécifications initiales
├── config/
│   └── parameters.py        # Toutes les cotes, tolérances (0.25 mm), épaisseurs et courses
├── src/
│   ├── suite.py             # Assemblage complet (Table + Banc + Chaises)
│   ├── hardware/            # Composants standards (roulements 608, vis T8...)
│   ├── table/               # Structure de la table, toppers et rail
│   ├── mechanism/           # Mécanisme élévateur à ciseaux
│   ├── seating/             # Banc coffre et chaises
│   └── utils/               # Utilitaires d'export STEP / STL
└── exports/
    ├── step/
    └── stl/
```

## Prérequis, Configuration & Démarrage

```bash
pip install -r requirements.txt
python main.py
```

Les fichiers CAO régénérés apparaissent dans `exports/step/` et `exports/stl/`, prêts à être ouverts dans Autodesk Fusion 360 (`File > Open...`).

## État actuel & Guide de reprise

- Tous les paramètres géométriques se modifient dans `config/parameters.py` avant de relancer `python main.py`.
- Pour inspecter les choix mécaniques initiaux, consulter `conversation_context.md`.
- Les fichiers exportés dans `exports/` peuvent être volumineux ; vérifier `.gitignore` avant d'y pousser des binaires lourds.
