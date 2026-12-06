# FS25_FarmManager — Assistant ROI-Temps

Mod pour **Farming Simulator 25** (version `1.0.0.9`, `descVersion="107"`, compatible multijoueur) qui aide le joueur à prioriser ses tâches quotidiennes, contrats, cultures et entretien de machinerie en fonction du **ROI-Temps** (retour sur investissement par minute/heure).

## Objectifs

- Calculer et classer automatiquement les actions les plus rentables par unité de temps dans une **To-Do List unifiée**.
- Intégrer un tableau de bord lisible directement dans le menu pause du jeu (`ÉCHAP`) et en HUD optionnel.
- Centraliser la surveillance de l'état de la ferme : champs personnels, contrats disponibles, prix des cultures et usure du parc de véhicules.

## Fonctionnalités principales

- **Analyseur de ferme (`modules/farmAnalyzer.lua`)** : Inspection des champs possédés et des tâches agricoles prioritaires.
- **Analyseur de contrats (`modules/contractAnalyzer.lua`)** : Évaluation du gain financier vs temps estimé pour classer les contrats par ROI-Temps.
- **Planificateur de cultures (`modules/cropPlanner.lua`)** : Suivi des cultures et fenêtres optimales.
- **Gestionnaire de garage (`modules/garageManager.lua`)** : Surveillance de l'état des véhicules/outils, alertes d'entretien et coûts.
- **Intégration UI native FS25 (`gui/FarmManagerFrame.xml`, `gui/FarmManagerGui.xml`)** : Onglet dédié intégré dans `g_inGameMenu` (menu `ÉCHAP`) + affichage/masquage du HUD persistant.
- **Commandes console in-game** : `fmScan` (analyse immédiate) et `fmShowROI` (affichage de la To-Do List triée).
- **Rafraîchissement automatique** : Recalcul périodique toutes les 10 secondes (`updateInterval = 10000` ms).

## Architecture & Stack technique

- **Langage** : Lua (API Scripting GIANTS Engine / Farming Simulator 25).
- **UI** : XML GIANTS GUI (`FrameElement` / `GuiElement`).
- **Packaging** : Archive `.zip` générée par `tar` via `deploy.bat`.

## Structure du dépôt

```text
FS25_FarmManager/
├── modDesc.xml               # Descripteur du mod FS25 (v1.0.0.9)
├── FS25_FarmManager.lua      # Script principal, cycle de vie et To-Do List
├── icon.png                  # Icône du mod
├── deploy.bat                # Empaquetage ZIP, copie vers mods/ et relance du jeu
├── DEPLOYMENT.md             # Procédure de déploiement et chemin du log.txt
├── modules/
│   ├── farmAnalyzer.lua
│   ├── contractAnalyzer.lua
│   ├── cropPlanner.lua
│   └── garageManager.lua
└── gui/
    ├── FarmManagerFrame.xml
    └── FarmManagerGui.xml
```

## Prérequis, Configuration & Démarrage

1. Exécuter `deploy.bat` (Windows) :
   - Ferme FS25 s'il est ouvert.
   - Crée `FS25_FarmManager.zip` contenant `modDesc.xml`, `icon.png`, `FS25_FarmManager.lua`, `modules/` et `gui/`.
   - Copie l'archive dans `C:\Users\Jean-Philippe\Documents\My Games\FarmingSimulator2025\mods\FS25_FarmManager.zip`.
   - Relance `FarmingSimulator2025.exe`.
2. Pour diagnostiquer les erreurs Lua, consulter :
   `C:\Users\Jean-Philippe\Documents\My Games\FarmingSimulator2025\log.txt`

## État actuel & Guide de reprise

- Mod fonctionnel en version `1.0.0.9`, déclaré compatible multijoueur (`<multiplayer supported="true"/>`).
- Pour ajouter une nouvelle source de tâches dans la To-Do List ROI-Temps, créer ou modifier un analyseur dans `modules/` puis agréger ses résultats dans `FS25_FarmManager:refreshAnalysis()`.
- Attention : `deploy.bat` tue les processus du jeu et utilise un chemin d'installation spécifique (`D:\Farming Simulator 2025\...`) ; adapter si exécuté sur une autre machine.
