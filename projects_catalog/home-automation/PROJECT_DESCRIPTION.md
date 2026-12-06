# Home Automation (`home-automation`)

Stack domotique complète déployée par Docker sur le NAS Synology/XPEnology (`192.168.2.114`, `/volume1/docker/home-automation`), accompagnée d'outils Python de maintenance, d'analyse thermique Neviweb/Open-Meteo et d'un générateur de plan CVC interactif de la maison.

## Objectifs

- Héberger localement une plateforme domotique fiable (**Home Assistant + Mosquitto MQTT + ESPHome**) avec persistance sur le NAS et accès externe sécurisé via Cloudflare Tunnel.
- Automatiser les sauvegardes, mises à jour et vérifications de configuration YAML depuis le poste Windows (`nas_deploy.py`, `nas_maintain.py`).
- Analyser la performance thermique de la maison (thermostats Sinopé/Neviweb vs météo extérieure) et visualiser les températures et flux CVC sur un plan 2D interactif.

## Fonctionnalités principales

- **Suite domotique Docker (`docker-compose.yml`)** :
  - `homeassistant` (`network_mode: host`, port `8123`) avec intégration HACS et configuration proxy pour Cloudflare Tunnel (`templates/configuration.yaml`).
  - `mosquitto` (ports `1883` MQTT et `9001` WebSocket) avec authentification par utilisateur/mot de passe.
  - `esphome` (`network_mode: host`, port `6052`) pour compiler et gérer les microcontrôleurs ESP32/ESP8266.
- **Outils d'administration NAS (`nas_maintain.py`, `nas_deploy.py`)** :
  - `status`, `logs`, `check-config` (validation YAML HA), `backup` (archive `.tar.gz` avec rétention de 10 copies), `update`, `restart`, `install-hacs`, `pull-config`.
- **Analyse thermique (`analyze_thermal.py`)** :
  - Croisement des historiques de consommation/consignes des thermostats Sinopé avec les données météo Open-Meteo (température, rayonnement solaire, vent) → exports CSV/JSON dans `./analysis/`.
- **Plan architectural & thermique interactif (`generate_floorplan.py`, `thermal_model/house_model.json`)** :
  - Modèle 2D (`Rez-de-chaussée`, `Sous-sol`, `Garage détaché`) avec fenêtres, bouches d'air pulsé, retours d'air, plinthes et thermostats.
  - Génère `house_thermal_plan.html` (valeurs en direct depuis Home Assistant ou mode `--offline`, simulateur de grand froid / point de rosée / givre) et des plans vectoriels SVG (`floorplan_rdc.svg`, `floorplan_ss.svg`).
  - Option `--publish-ha` pour publier le plan directement dans `/config/www/` (`/local/house_thermal_plan.html`).

## Architecture & Stack technique

- **Conteneurs** : Docker Compose (`homeassistant:stable`, `eclipse-mosquitto:2`, `esphome:stable`).
- **Scripts d'exploitation & analytique** : Python 3 (`paramiko` via `nas_utils.py`, requêtes HTTP API Home Assistant / Open-Meteo).
- **Modélisation visuelle** : HTML/SVG généré dynamiquement depuis `thermal_model/house_model.json`.

## Structure du dépôt

```text
home-automation/
├── docker-compose.yml           # Orchestration Home Assistant, Mosquitto, ESPHome
├── .env.example                 # Modèle variables d'environnement (TZ, MQTT_USER, MQTT_PASSWORD)
├── nas_config.json.example      # Modèle connexion SMB/SSH vers le NAS
├── nas_deploy.py / .bat         # Déploiement initial et mises à jour sur le NAS
├── nas_maintain.py              # CLI complète de maintenance SSH/Docker
├── nas_utils.py                 # Utilitaires SSH/Paramiko partagés
├── analyze_thermal.py           # Corrélation thermique Neviweb + Open-Meteo
├── generate_floorplan.py        # Générateur de plan thermique HTML & SVG
├── templates/configuration.yaml # Template config HA (trusted_proxies, http)
├── mosquitto/config/            # Configuration Mosquitto
└── thermal_model/               # Modèle maison JSON, plans SVG et HTML généré
```

## Prérequis, Configuration & Démarrage

1. Préparer `.env` (d'après `.env.example`) et `nas_config.json` (d'après `nas_config.json.example`) — ne jamais les commiter.
2. Déployer sur le NAS : `python nas_deploy.py` (ou `nas_deploy.bat`).
3. Commandes de maintenance courantes :

```powershell
python nas_maintain.py status
python nas_maintain.py check-config
python nas_maintain.py backup
python generate_floorplan.py --publish-ha
```

## État actuel & Guide de reprise

- Stack déployée et opérationnelle sur le NAS (`http://192.168.2.114:8123` pour Home Assistant, `:6052` pour ESPHome, `:1883` pour MQTT).
- Si vous ajoutez un coordinateur USB Zigbee/Z-Wave, identifier `/dev/serial/by-id/...` en SSH puis décommenter `devices:` dans `docker-compose.yml`.
- Les sauvegardes avant mise à jour sont gérées automatiquement par `python nas_maintain.py update`.
