# Databunker NAS Homepage (`homepage`)

Portail d'accueil centralisé basé sur **Homepage** (`ghcr.io/gethomepage/homepage:latest`) déployé sur le NAS Databunker (`http://192.168.2.114:49154`), regroupant l'accès et l'état Docker de tous les services auto-hébergés de l'écosystème.

## Objectifs

- Offrir un point d'entrée unique, rapide et visuel pour naviguer vers tous les services du NAS et du réseau local.
- Surveiller en temps réel la disponibilité HTTP (`siteMonitor` / `ping`) et l'état des conteneurs Docker via le socket `/var/run/docker.sock`.
- Versionner et déployer la configuration YAML et les icônes personnalisées depuis Windows vers le NAS.

## Fonctionnalités principales

- **Sections thématiques (`config/services.yaml`)** :
  - *Infrastructure & Réseau* : NetPulse Topology (`:8099`), NetAlertX Monitor (`:20211`).
  - *Services Databunker* : Synology DSM (`:5000`), Cloudflare Tunnel (`cloudflared-tunnel`).
  - *Applications & Outils* : Sentinel (`:9080`), Sentinel API Docs (`/docs`), LegoID (`:8000`), Neo4j Browser (`:7474`).
  - *Lego Sorter v2* : Documentation, Part Calculator, GitHub Repository.
  - *Impression 3D* : PrusaConnect.
  - *Media & Streaming* : Jellyfin (`:8096`), Lyrion Music Server (`:9000`), etc.
- **Intégration Docker (`config/docker.yaml`)** : Affichage en direct de l'état et des métriques des conteneurs du NAS (`my-docker`).
- **Icônes et styles personnalisés** : Thème sombre accent orange (`config/settings.yaml`), CSS/JS sur mesure (`custom.css`, `custom.js`) et icônes dédiées dans `public/` (`legoid.ico`, `prusaconnect.ico`, `synology-dsm.ico`, etc.).

## Architecture & Stack technique

- **Conteneur** : `ghcr.io/gethomepage/homepage:latest` (port hôte `49154` → `3000`).
- **Configuration** : Fichiers YAML (`services.yaml`, `settings.yaml`, `bookmarks.yaml`, `widgets.yaml`, `docker.yaml`).
- **Déploiement** : Python (`nas_deploy.py` / `nas_deploy.bat`) via partage SMB et SSH.

## Structure du dépôt

```text
homepage/
├── docker-compose.yml        # Définition du conteneur Homepage (port 49154)
├── nas_deploy.py / .bat      # Déploiement automatisé vers le NAS
├── nas_config.json           # Credentials NAS (local uniquement, ne pas commiter)
├── config/
│   ├── services.yaml         # Définition de toutes les cartes de services
│   ├── settings.yaml         # Thème, titre ("Databunker NAS"), mise en page en grille
│   ├── bookmarks.yaml        # Signets rapides
│   ├── widgets.yaml          # Widgets d'en-tête
│   ├── docker.yaml           # Connexion au daemon Docker local
│   └── custom.css / .js
└── public/                   # Icônes locales montées dans /app/public/images
```

## Prérequis, Configuration & Démarrage

1. Éditer les services dans `config/services.yaml` ou la mise en page dans `config/settings.yaml`.
2. Déployer vers le NAS :

```powershell
python nas_deploy.py
# ou
nas_deploy.bat
```

Accès navigateur : `http://192.168.2.114:49154`

## État actuel & Guide de reprise

- Conteneur actif sur le port `49154`.
- `HOMEPAGE_ALLOWED_HOSTS` dans `docker-compose.yml` inclut les hôtes locaux (`192.168.2.114`, `databunker`, `localhost`, `*`).
- Pour ajouter une nouvelle application hébergée sur le NAS, ajouter une entrée dans `config/services.yaml` avec son `container:` et `siteMonitor:` puis relancer `nas_deploy.py`.
