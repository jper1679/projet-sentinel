# Prusa Cams (`prusa-cams`)

Tableau de bord vidéo temps réel multi-caméras et synchroniseur **Prusa Connect** conçu pour tourner sur **Raspberry Pi 4** (`192.168.2.138` / `prusa-cams.local:8080`), afin de superviser simultanément une **Original Prusa MK3.5** et une **Original Prusa XL**.

## Objectifs

- Fournir un flux vidéo fluide (15 FPS, 720p MJPEG) à très faible latence pour les deux imprimantes 3D sans bloquer l'envoi vers Prusa Connect.
- Pousser automatiquement des clichés JPEG toutes les 10 secondes vers l'API Prusa Connect (`https://connect.prusa3d.com/c/snapshot`) pour les deux caméras.
- Offrir une interface web responsive adaptée aux ordinateurs et smartphones.

## Fonctionnalités principales

- **Streaming vidéo `ustreamer`** :
  - `ustreamer-mk35.service` : Caméra USB Vimicro PC-W3 (MK3.5) exposée sur le port local `8081`.
  - `ustreamer-xl.service` : Caméra USB Logitech C270 (XL) exposée sur le port local `8082`.
- **Tableau de bord Web (`server.py` + `static/`)** :
  - Vue double (côte à côte sur desktop, empilée sur mobile) et vues isolées MK3.5 ou XL.
  - Capture photo haute résolution instantanée.
  - Mode plein écran global ou par caméra.
  - Télémétrie temps réel (uptime, charge CPU du Raspberry Pi, statut en ligne et compteur d'uploads Prusa Connect).
- **Synchronisation Prusa Connect en arrière-plan** : Threads dédiés récupérant `/snapshot` sur chaque instance `ustreamer` locale et poussant vers Prusa Connect sans bloquer les flux live.

## Architecture & Stack technique

- **Backend** : Python 3 (`http.server` + `ThreadingMixIn`, `urllib`), zéro dépendance Python externe lourde.
- **Capture vidéo** : `ustreamer` piloté par services `systemd`.
- **Frontend** : HTML/CSS/JS statique (`static/index.html`, `static/app.js`, `static/style.css`).

## Structure du dépôt

```text
prusa-cams/
├── server.py               # Serveur web HTTP multithread + boucle d'upload Prusa Connect
├── prusa_cameras.sh        # Script de lancement legacy des caméras
├── prusa_cameras.service   # Service systemd global legacy
├── README.md               # Documentation d'exploitation
├── static/
│   ├── index.html          # Interface responsive
│   ├── app.js              # Logique client, vues et télémétrie
│   └── style.css
└── systemd/
    ├── prusa-cams-web.service
    ├── ustreamer-mk35.service
    └── ustreamer-xl.service
```

## Prérequis, Configuration & Démarrage

1. Installer `ustreamer` et Python 3 sur le Raspberry Pi 4.
2. Vérifier les identifiants matériels `/dev/v4l/by-id/...` et configurer les tokens/fingerprints Prusa Connect dans `CAMERAS` (`server.py`).
3. Déployer les unités `systemd/` et vérifier leur état :

```bash
sudo systemctl status prusa-cams-web.service
sudo systemctl status ustreamer-mk35.service
sudo systemctl status ustreamer-xl.service
```

Accès navigateur : `http://192.168.2.138:8080` ou `http://prusa-cams.local:8080`.

## État actuel & Guide de reprise

- **Point d'attention sécurité** : `server.py` embarque actuellement les tokens et empreintes Prusa Connect en dur dans le dictionnaire `CAMERAS` ; en cas de passage en dépôt public, les déplacer dans des variables d'environnement.
- **Maintenance** : Si une caméra change de port ou de modèle, mettre à jour le chemin `/dev/v4l/by-id/...` dans le fichier `.service` `ustreamer-*` correspondant et dans `server.py`.
