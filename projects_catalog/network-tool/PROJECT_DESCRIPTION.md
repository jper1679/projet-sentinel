# NetPulse Suite (`network-tool`)

Application locale Windows (FastAPI + dashboard web) de diagnostic et de supervision du réseau domestique, spécialisée dans l'inspection des routeurs/switchs (Bell Giga Hub, ASUS, Cisco) et le diagnostic DHCP par paquets bruts.

## Objectifs

- Exécuter rapidement depuis un poste Windows un tableau de bord réseau complet sur `http://localhost:999` sans nécessiter Docker.
- Classifier les équipements du sous-réseau selon leur connectivité réelle (`ONLINE_INTERNET`, `ONLINE_NO_INTERNET`, `OFFLINE`).
- Diagnostiquer les pannes DHCP et problèmes SSID/Wi-Fi en émettant de véritables trames *BOOTP/DHCP Discover* en UDP broadcast.

## Fonctionnalités principales

- **Scanner réseau (`backend/network_scanner.py`)** : Balayage périodique et à la demande du sous-réseau configuré (`/api/devices`) avec mise en cache de 60 secondes.
- **Moteur de diagnostic DHCP (`backend/dhcp_diagnostics.py`)** : Construction bas niveau de paquets *DHCP Discover* (options 53 et 55) sur socket UDP broadcast et mesure du RTT de réponse *DHCP Offer*.
- **Adaptateurs matériels (`backend/adapters/`)** :
  - `bell_hub.py` (`BellGigaHubAdapter`) : Borne Bell Giga Hub.
  - `asus_router.py` (`AsusRouterAdapter`) : Routeurs/AP ASUS.
  - `cisco_switch.py` (`CiscoSwitchAdapter`) : Switchs managés Cisco.
- **Configuration dynamique (`/api/config`)** : Consultation et sauvegarde des paramètres réseau (`backend/config.py`).
- **Interface Web (`frontend/index.html`)** : Tableau de bord servi directement par FastAPI.

## Architecture & Stack technique

- **Backend** : Python 3.11, FastAPI, Uvicorn (`--port 999`), Pydantic, `requests`, `paramiko`, `netmiko`, `scapy`.
- **Frontend** : Fichier unique SPA `frontend/index.html`.
- **Environnement Windows** : Scripts `run.bat` / `start_netpulse.bat` gérant la création automatique du `venv` et l'ouverture du navigateur.

## Structure du dépôt

```text
network-tool/
├── run.bat / start_netpulse.bat  # Création venv, lancement uvicorn :999 et ouverture navigateur
├── network-tool.code-workspace   # Workspace VS Code
├── venv/                         # Environnement virtuel Python local
├── backend/
│   ├── main.py                   # API FastAPI + service statique du frontend
│   ├── config.py                 # Chargement/sauvegarde AppConfig
│   ├── network_scanner.py        # Découverte réseau et statut Internet
│   ├── dhcp_diagnostics.py       # Sondes BOOTP/DHCP Discover UDP
│   └── adapters/                 # bell_hub.py, asus_router.py, cisco_switch.py
└── frontend/
    └── index.html                # Tableau de bord web NetPulse
```

## Prérequis, Configuration & Démarrage

Double-cliquer sur `run.bat` (ou `start_netpulse.bat`), ou lancer manuellement :

```powershell
.\venv\Scripts\activate.bat
python -m uvicorn backend.main:app --host 0.0.0.0 --port 999
```

Accès local : `http://localhost:999` (nécessite parfois des droits administrateur ou un pare-feu ouvert pour le broadcast DHCP).

## État actuel & Guide de reprise

- Ce projet constitue la version poste local Windows de NetPulse, alors que **`home-network`** en est la déclinaison conteneurisée déployée 24/7 sur le NAS (`:8099`, enrichie de NetAlertX et Vis-network).
- Pour ajouter un nouvel équipement réseau, implémenter un adaptateur dans `backend/adapters/` et l'enregistrer dans `backend/main.py`.
