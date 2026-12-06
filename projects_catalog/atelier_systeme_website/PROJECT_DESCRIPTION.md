# Atelier Système Website (`atelier_systeme_website`)

Site vitrine et moteur d'estimation instantanée pour **Atelier Système**, un atelier de fabrication numérique, prototypage rapide, usinage CNC, électronique/audio et services spécialisés LEGO fondé par Jean-Philippe Perron.

## Objectifs

- Présenter les services de l'atelier (usinage CNC, électronique & audio, projets LEGO, services généraux) tout en respectant strictement la réglementation de l'Ordre des ingénieurs du Québec (OIQ).
- Permettre aux clients d'obtenir une estimation interactive en ligne pour la fabrication / découpe à partir de géométries 3D ou de paramètres techniques.
- Offrir un point de contact direct avec gestion de devis et persistance côté Supabase.

## Fonctionnalités principales

- **Pages de services dédiées** :
  - `index.astro` : Page d'accueil.
  - `cnc.astro` : Présentation des capacités d'usinage CNC et fabrication.
  - `electronique-audio.astro` : Services électroniques, IoT et audio.
  - `lego.astro` : Projets et services liés à l'écosystème LEGO.
  - `a-propos.astro` & `contact.astro` : À propos et formulaire de prise de contact.
- **Moteur de devis / estimation (`estimation.astro` + `QuoteEngine.astro`)** :
  - Analyse géométrique (`src/utils/geometryAnalyzer.ts`) avec visualisation/calculs 3D via `three`.
  - Moteur de tarification paramétrable (`src/utils/calculatorEngine.ts` et `src/config/pricing.config.json`).
- **Backend Supabase** :
  - Migrations SQL (`supabase/migrations/20260722_init.sql`, `20260722_cron-cleanup.sql`).
  - Edge Function `cleanup-storage` pour le nettoyage périodique des fichiers temporaires.
- **Conformité légale OIQ (`OIQ_GUIDE.md`)** :
  - Règles éditoriales strictes : l'entité « Atelier Système » propose de la fabrication/prototypage, tandis que les actes réservés d'ingénierie sont exclusivement attribués à **Jean-Philippe Perron, ing.**

## Architecture & Stack technique

- **Framework Web** : Astro `7.0.7` (SSG/SSR léger).
- **Styles** : Tailwind CSS v4 (`@tailwindcss/vite` `4.3.2`).
- **3D & Calculs** : `three` (`0.185.1`) + TypeScript.
- **Backend / Stockage** : Supabase (`@supabase/supabase-js` `2.110.8`), PostgreSQL + Edge Functions.
- **Environnement requis** : Node.js `>= 22.12.0`.

## Structure du dépôt

```text
atelier_systeme_website/
├── astro.config.mjs         # Configuration Astro + plugin Tailwind
├── package.json             # Scripts et dépendances npm
├── OIQ_GUIDE.md             # Guide de conformité OIQ pour le contenu
├── CLAUDE.md / AGENTS.md    # Instructions de développement et règles légales
├── dev-start.bat / dev-stop.bat
├── public/ & pdfs/          # Ressources statiques et documents PDF
├── src/
│   ├── components/QuoteEngine.astro
│   ├── config/pricing.config.json
│   ├── layouts/Layout.astro
│   ├── pages/               # Routes Astro (index, cnc, lego, estimation, contact, ...)
│   ├── styles/global.css
│   └── utils/               # calculatorEngine.ts, geometryAnalyzer.ts
└── supabase/
    ├── functions/cleanup-storage/
    └── migrations/
```

## Prérequis, Configuration & Démarrage

```bash
npm install
npm run dev      # Serveur local sur http://localhost:4321
npm run build    # Build de production dans ./dist/
npm run preview  # Prévisualisation du build
```

Sous Windows, les scripts `dev-start.bat` et `dev-stop.bat` facilitent le lancement et l'arrêt du serveur local. Des variables d'environnement Supabase (URL et clé publique anon) sont nécessaires pour la persistance des devis si activée.

## État actuel & Guide de reprise

- **Points d'attention critiques** : Avant de modifier le texte marketing ou les intitulés de services, lire impérativement `OIQ_GUIDE.md` et `CLAUDE.md` pour ne jamais attribuer d'actes d'ingénierie à la personne morale « Atelier Système ».
- **Par où commencer** :
  - Ajuster les tarifs et paramètres de devis dans `src/config/pricing.config.json` et `src/utils/calculatorEngine.ts`.
  - Éditer les pages dans `src/pages/`.
  - Vérifier le build avec `npm run build` avant tout déploiement.
