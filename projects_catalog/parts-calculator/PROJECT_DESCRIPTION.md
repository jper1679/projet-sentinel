# Sorter v2 — Parts Calculator (`parts-calculator`)

Calculateur de nomenclature (BOM), de filament mesuré et explorateur 3D/STL pour la construction de la machine de tri LEGO **Sorter V2** (`https://parts-calculator.basically.website`).

## Objectifs

- Permettre aux constructeurs de choisir leurs couleurs (*frame* / *core* Bambu Lab) et leur nombre d'étages (*layers*) afin de calculer avec exactitude le poids de filament requis (mesuré via OrcaSlicer, jamais estimé), la quincaillerie, les profilés d'aluminium et la découpe laser.
- Fournir en téléchargement direct les fichiers STL, plateaux `.3mf` pré-arrangés et plans de coupe validés.

## Fonctionnalités principales

- **Calculateur dynamique par étages et couleurs (`src/`)** :
  - Sélection du nombre de couches (*layers*), rôles de couleurs (`bambu-colors.ts`), calcul des quantités par section (`feeder`, `classification-channel`, `interface`, `chute`, `funnel`, `layer`, `lazy-susan`, `bins`, `electronics`, `external-bracket`).
  - Vues spécialisées : Assemblage (`/assembly`), Châssis/Extrusions (`/framing` avec scène 3D `ExtrusionScene.svelte`), Quincaillerie (`/hardware`), Découpe laser (`/lasercut` + plans de coupe `CutPlan.svelte`), Fiche détaillée par pièce (`/part/[id]` avec visionneuse `StlViewer.svelte`).
  - Export CSV des pièces (`parts-csv.ts`) et de la quincaillerie (`hardware-csv.ts`), et téléchargement groupé ZIP (`fflate`).
- **Pipeline Slicer automatisé (`slicer/filament.py`)** :
  - Pilote **OrcaSlicer** en local ou via GitHub Actions (`.github/workflows/regen-parts.yml`) pour trancher chaque STL, extraire `used_g`, générer les rendus miniatures (`static/renders/*.png`) et produire `src/lib/data/parts.generated.json` et `plates.generated.json`.
- **Stockage d'artefacts immuables (`scripts/sync_bucket.py`)** :
  - Synchronisation content-addressed (SHA-256) vers un espace DigitalOcean Spaces (`slicer/artifacts.json`).

## Architecture & Stack technique

- **Frontend** : SvelteKit `2.63`, Svelte `5`, TypeScript, Tailwind CSS v4, Three.js (`three` `0.185`), `lucide-svelte`, `fflate`.
- **Pipeline de données** : Python `3.11` (`slicer/filament.py`, `dxf_preview.py`, `stamp_versions.py`) + OrcaSlicer.
- **Déploiement** : Site statique (`@sveltejs/adapter-vercel`) déployé automatiquement sur Vercel à chaque push sur `main`.

## Structure du dépôt

```text
parts-calculator/
├── package.json                     # SvelteKit 2 + Svelte 5 + Three.js + Tailwind v4
├── CLAUDE.md                        # Règles strictes (ne pas éditer les .generated.json)
├── notes/                           # UNIFIED-PARTS-SYSTEM.md, TERMINOLOGY.md
├── slicer/
│   ├── parts.json                   # Source de vérité du catalogue des pièces
│   ├── filament.py                  # Script OrcaSlicer -> parts.generated.json
│   ├── parts/<section>/*.stl        # Fichiers STL sources
│   ├── plates/*.3mf                 # Plateaux pré-arrangés
│   └── artifacts.json               # Index des URLs hashées sur DigitalOcean Spaces
├── scripts/                         # sync_bucket.py, check_image_urls.py
├── src/
│   ├── lib/                         # Logique BOM, extrusion, lasercut, composants Svelte
│   └── routes/                      # Pages SvelteKit (+page, assembly, framing, hardware, lasercut, part/[id])
└── static/                          # Rendus PNG, STLs servis et ressources statiques
```

## Prérequis, Configuration & Démarrage

```bash
npm install
npm run dev      # Serveur de développement Vite
npm run check    # Vérification TypeScript / svelte-check
npm run build    # Build statique Vercel
```

Pour régénérer les données depuis `slicer/parts.json` (si OrcaSlicer est installé localement) :

```bash
python slicer/filament.py
```

## État actuel & Guide de reprise

- **Règle d'or** : Ne jamais modifier à la main `src/lib/data/parts.generated.json`, `plates.generated.json` ou `slicer/artifacts.json` — toujours modifier `slicer/parts.json` puis laisser `filament.py` / CI régénérer.
- **Images produits** : Ne pas commiter d'images binaires dans `slicer/` ; utiliser `scripts/sync_bucket.py --upload <image>` pour obtenir une `image_url` immuable.
- **Lien avec d'autres projets** : Aussi présent comme sous-module/répertoire lié dans `sorter-v2/parts-calculator`.
