# NetPulse LAN / Home Network (`home-network`)

Solution complète de supervision, de cartographie topologique dynamique, d'audit de cybersécurité et de diagnostic DHCP continu pour le réseau local domestique, déployée en Docker sur le NAS Synology/XPEnology (`192.168.2.114`).

## Objectifs

- Cartographier automatiquement l'ensemble des équipements du réseau local (passerelle, switchs L2, points d'accès Wi-Fi, clients).
- Surveiller la réactivité du serveur DHCP de la borne Bell Giga Hub via une sonde périodique (`dhcp_probe.py`) afin de détecter les lenteurs ou blocages avant qu'ils n'affectent les appareils mobiles.
- Identifier les faiblesses de sécurité ou d'architecture réseau via un moteur d'audit automatisé (`audit.py`) et croiser les données avec **NetAlertX**.

## Fonctionnalités principales

- **NetPulse Collector & Topology Engine (Port `8099`)** :
  - Balayage ARP / réseau (`scanner.py`) avec résolution OUI des fabricants et base d'appareils connus (`known_devices.py`).
  - Sonde de diagnostic DHCP (`dhcp_probe.py`) via `scapy` émettant des requêtes *DHCP Discover* pour mesurer la latence du serveur DHCP.
  - Adaptateurs d'équipements (`app/adapters/`) pour **Bell Giga Hub** (`bell_adapter.py`), **Cisco SG200-50 / SG200-26** (`cisco_adapter.py`) et **ASUS RT-AX86U / RT-N12** (`asus_adapter.py`).
  - Graphe interactif côté web (`templates/index.html`, `static/app.js`) permettant de cliquer sur les nœuds, filtrer et inspecter l'état technique.
  - Moteur d'audit réseau (`audit.py`) avec recommandations priorisées.
- **NetAlertX (Port `20211`)** :
  - Conteneur complémentaire en mode `host` (`NET_ADMIN`, `NET_RAW`) pour la découverte continue et l'historique de présence.

## Architecture & Stack technique

- **Backend** : Python 3.11, FastAPI `0.115.5`, Uvicorn, Pydantic v2, Jinja2, Scapy `2.6.0`, Paramiko `3.5.0`.
- **Frontend** : Interface web statique (HTML/CSS/JS avec visualisation graphe `Vis-network`).
- **Infrastructure** : Docker Compose en `network_mode: "host"` (requis pour le sniffing ARP/DHCP L2).

## Structure du dépôt

```text
home-network/
├── docker-compose.yml        # Services netpulse (8099) et netalertx (20211)
├── Dockerfile                # Image du collecteur NetPulse
├── requirements.txt          # Dépendances Python (FastAPI, scapy, paramiko...)
├── nas_deploy.py / .bat      # Déploiement SMB + SSH vers le NAS
├── nas_cmd.py                # Commandes utilitaires sur le NAS
├── test_connections.py       # Tests de connectivité vers les équipements réseau
└── app/
    ├── main.py               # Serveur FastAPI principal
    ├── config.py / models.py # Configuration et schémas Pydantic
    ├── scanner.py            # Découverte ARP/OUI
    ├── topology.py           # Construction du graphe L2/L3
    ├── dhcp_probe.py         # Sonde DHCP continue
    ├── audit.py              # Audit sécurité et recommandations
    ├── known_devices.py      # Référentiel d'équipements connus
    ├── adapters/             # bell_adapter, cisco_adapter, asus_adapter
    ├── templates/            # index.html
    └── static/               # app.js, style.css
```

## Prérequis, Configuration & Démarrage

- Renseigner `.env` (d'après `.env.example`) et `nas_config.json` (d'après `nas_config.json.example`) pour les identifiants des équipements/NAS.
- Déploiement sur le NAS :

```powershell
python nas_deploy.py
# ou
nas_deploy.bat
```

- Accès une fois déployé :
  - NetPulse : `http://192.168.2.114:8099`
  - NetAlertX : `http://192.168.2.114:20211`

## État actuel & Guide de reprise

- **Points d'attention de sécurité** : Vérifier le contenu et le suivi Git du dossier `app/keys/` afin qu'aucune clé SSH privée ne soit exposée sur un dépôt distant.
- **Équipements de référence** : Passserelle Bell (`192.168.2.1`), Cisco SG200-50 (`192.168.2.91`), Cisco SG200-26 (`192.168.2.96`), ASUS RT-AX86U (`192.168.2.122`), ASUS RT-N12 (`192.168.2.119`).
- **Lien avec d'autres projets** : `network-tool` propose une architecture séparée backend/frontend plus moderne du même concept de tableau de bord réseau.
