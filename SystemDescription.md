# Sentinel — Description du Système (Vue Haut Niveau)

Ce document présente une vue synthétique et de haut niveau des fonctionnalités utilisateur actuellement implémentées dans l'application **Sentinel**.

---

## 1. Vue Carte Mentale (Mindmap Board)
Le cœur de l'application est une interface graphique interactive basée sur un canevas orienté graphe :
- **Création rapide de nœuds** : Par clic sur le canevas ou via le bouton `+ Nœud`.
- **Ouverture directe Fiche Jira** : **Double-clic sur n'importe quel nœud** pour ouvrir immédiatement sa fiche complète style Jira (`/node/:id`).
- **Types de nœuds supportés** : Idée (💡), Tâche (✅), Projet (📁), Composant (⚙️), **Procédure (📋)** et **Étape (🔹)** avec stylisation visuelle propre et icônes dédiées.
- **Création et typage des liaisons (`EXECUTE_AVANT`, `BLOQUÉE_PAR`, `RATTACHÉ_À`, `SUIVIE_DE`, `LIÉ_À`)** : Support de la relation d'ordonnancement *"... doit être exécuté avant ..."* (`EXECUTE_AVANT`) utilisable pour la vue Gantt. Glisser-déposer entre les poignées des nœuds ou via le bouton `+ Lien`.
- **Points de connexion au survol (Hover Handles)** : Les poignées de liaison des blocs sont invisibles par défaut et apparaissent avec une transition fluide uniquement au survol du curseur ou sur sélection du nœud.
- **Multi-Sélection & Groupement Solidaire (Node Grouping & Solid Blocks)** : Sélection de plusieurs nœuds simultanément par rectangle de sélection. Bouton `Grouper en bloc 📦` pour lier la position des nœuds entre eux (`group_id`) afin qu'ils se déplacent en bloc solidaire sur le canevas, et `Dissoudre le groupe 🔓` pour débloquer.
- **Auto-Arrangement Sélectif** : Possibilité d'appliquer un auto-arrangement (Horizontale LR, Verticale TB, Grille GRID) **uniquement aux nœuds sélectionnés**, sans impacter la position des autres nœuds sur le canevas.
- **Suppression Définitive Synchronisée & Persistance Inter-Vues** : Suppression unitaire ou groupée (touches `Delete`/`Backspace` ou barre d'actions) répercutée de façon transactionnelle dans Neo4j. Les nœuds supprimés ne réapparaissent jamais lors du basculement entre la Carte, le Kanban Jira, le Gantt ou la Vue Liste.
- **Sélecteur de champs affichés (Field Visibility Customization)** : Menu déroulant `Champs affichés 👁️` dans la barre d'outils permettant à l'utilisateur de cocher/décocher à la carte les attributs visibles sur le canevas (Type, Statut, Priorité, Temps estimé, Coût estimé, Extrait de description) avec persistance locale dans `localStorage`.
- **Importation de Cartes Heuristiques XMind** : Bouton **`Importer XMind 📥`** ouvrant une modal dédiée au glisser-déposer de fichiers `.xmind` (XMind ZEN, 2020+, XMind 8 et JSON). Extraction automatique de l'arborescence, des notes dans la description, des marqueurs d'avancement/priorité et création des liaisons `CONTIENT_ETAPE` et `LIE_A` avec mise en page spatiale automatique.
- **Déplacement et persistance** : Positionnement libre des nœuds avec sauvegarde automatique des coordonnées (`pos_x`, `pos_y`).
- **Auto-arrangement global** : Réorganisation automatique globale du canevas via le menu *Auto-Arranger* (dispositions : Mindmap Horizontale, Arbre Vertical, Grille Matrice).
- **Contrôles du canevas** : Zoom avant/arrière, réinitialisation de vue (vue d'ensemble) et rechargement dynamique du graphe.
- **Statistiques & Légende** : Compteurs de nœuds/liens en temps réel et légende visuelle par type de nœud.

---

## 2. Vue Page Dédiée Nœud (Mode Fiche Jira `/node/:id`)
Une vue complète et autonome simulant une fiche de ticket Jira pour chaque nœud du système :
- **Accès universel** : Accessible via double-clic sur le canevas, bouton *Pleine page* du tiroir ou route directe `/node/:id`.
- **Barre d'actions & Fil d'Ariane** : Navigation de retour au canevas, identifiant unique de ticket (`SENT-node_id`), raccourci vers la vue Gantt, boutons de partage d'URL, de suppression et de sauvegarde.
- **Zone principale (2/3)** : Édition du titre en grand format, zone de description détaillée (support Markdown) et gestionnaire complet des dépendances et relations Neo4j avec labels clairs (*Doit être exécuté avant*, *Bloquée par*, *Rattaché à*) et formulaire d'ajout direct de liaisons.
- **Panneau latéral (1/3)** : Panneau complet de métadonnées avec sélecteurs de Type (Idée, Tâche, Projet, Composant), Statut (Backlog, À faire, En cours, Terminé, Bloqué 🔒), Priorité (Basse, Normale, Haute, Critique), Temps estimé (h), Coût ($) et dates de création/modification.

---

## 3. Vue Diagramme de Gantt & Dépendances (`/gantt`)
Une vue chronologique et visuelle d'ordonnancement d'exécution des tâches :
- **Analyse des dépendances** : Calcul automatique des niveaux d'exécution (Phases 1, 2, 3...) basé sur les liaisons `EXECUTE_AVANT`, `SUIVIE_DE` et `BLOQUEE_PAR`.
- **Visualisation par phases** : Barres chronologiques colorées selon le statut Jira (Backlog, À faire, En cours, Terminé, Bloqué 🔒) avec durée estimée (`temps_estime_h`).
- **Filtres interactifs** : Recherche textuelle en temps réel, filtres par type de nœud et par statut.
- **Navigation directe** : Clic direct sur une barre du Gantt pour ouvrir sa fiche complète Jira (`/node/:id`).

---

## 4. Ingestion IA Scratchpad (Daily Scratchpad — Gemini AI Ops)
Module d'analyse automatique des notes brutes et procédures piloté par l'IA Gemini 3.6 Flash :
- **Bouton & Raccourci Clavier** : Bouton `⚡ Scratchpad` dans la barre d'outils et déclencheur global `Ctrl+K`.
- **Mode "Brain Dump en vrac" Multi-Projets** : Accepte un flux de texte libre chaotique mélangeant plusieurs projets simultanés, idées, tâches à exécuter et achats/composants. L'IA extrait et normalise automatiquement les projets parents, associe chaque tâche au bon projet via `RATTACHÉ_À`, détecte les durées estimées (`temps_estime_h`) et les coûts prévisionnels (`cout_estime`).
- **Détection Automatique des Blocages (`BLOQUÉE_PAR`)** : Identifie les contraintes matérielles ou d'ordonnancement ("impossible de faire X tant que Y n'est pas reçu/fait") et relie les nœuds correspondants dans Neo4j.
- **Garantie Zéro Perte de Données (`:LogEntry`)** : Enregistrement inconditionnel et instantané du texte brut saisi dans un nœud `:LogEntry` avec horodatage avant même le traitement LLM. Aucun incident réseau ou plantage d'API ne peut causer de perte de données.
- **Dialogue Clarifiant Sans Devinette (Clarification Mode)** : Si une ambiguïté bloquante totale empêche de rattacher les notes, l'agent suspend l'ingestion et déclenche un encadré interactif de clarification avec boutons rapides vers les projets existants.
- **Génération de Procédures Séquentielles** : Si le texte décrit une procédure ou un protocole d'atelier ordonné, extraction automatique de la racine `:PROCEDURE`, des étapes ordonnées `:ETAPE` et des liaisons Neo4j (`:CONTIENT_ÉTAPE`, `:SUIVIE_DE`).
- **Mode Révision Interactif (Review Mode)** : Visualisateur détaillé des éléments extraits avec sélection/désélection, modification directe des titres/projets/durées et prévisualisation explicite des blocages détectés avant injection dans Neo4j.

---

## 5. Tiroir d'Enrichissement (Node Detail Drawer)
Lorsqu'un nœud est simplement sélectionné sur le canevas :
- **Édition rapide** : Modification du titre, de la description, du type, de la priorité et du statut.
- **Accès rapide page Jira** : Bouton `Pleine page ↗` pour ouvrir la fiche complète `/node/:id`.
- **Suppression** : Option de suppression définitive du nœud et de ses liaisons associées.

---

## 6. Vue Tableau & Liste des Tâches (`/list`)
Une vue opérationnelle tabulaire conçue pour la sélection et l'exécution rapide d'actions :
- **Filtre rapide "⚡ Actionnable maintenant"** : Masque instantanément toutes les tâches terminées ou bloquées par une dépendance `BLOQUÉE_PAR` (ou `EXECUTE_AVANT`) vers un nœud dont le statut n'est pas encore `TERMINE`. Permet de voir immédiatement ce qui peut être commencé sans blocage.
- **Filtre par Durée Estimée** : Sélecteur contextuel de temps disponible (`⚡ Express < 30 min`, `⏱️ Courte ≤ 1h`, `⏳ Moyenne 1h+`, `🏋️ Projet 4h+`, `❓ Non estimée`) pour choisir une tâche adaptée au créneau horaire disponible.
- **Badges d'état et de blocage** : Indicateurs visuels directs dans les lignes du tableau (`⚡ Prêt à faire`, `🔒 Bloqué par [Nom]`, `✅ Terminé`).
- **Filtres combinés** : Recherche textuelle instantanée, filtres par type (`Idée`, `Tâche`, `Projet`, `Composant`, `Procédure`, `Étape`) et par statut Jira (`Backlog`, `À faire`, `En cours`, `Terminé`, `Bloqué 🔒`).
- **Édition directe en ligne** : Changement immédiat du statut via menu déroulant et raccourci direct vers la fiche complète Jira.

---

## 7. Vue Tableau Kanban Jira (`/kanban`)
Un tableau agile interactif pour le suivi et la gestion du flux de travail :
- **Colonnes par statut Jira** : Visualisation en colonnes (`Backlog`, `À faire`, `En cours`, `Terminé`, `Bloqué 🔒`).
- **Cartes riches** : Affichage des clés `SENT-id`, types, priorités, temps estimé et coûts.
- **Création rapide directe** : Formulaire d'ajout immédiat de tâche dans une colonne donnée.
- **Navigation fluide** : Basculement direct en un clic vers la Carte Mentale, la Vue Liste, le Gantt ou le Catalogue des Projets.

---

## 8. Vue Catalogue des Projets (`/projects`)
Une vue dédiée à l'inventaire et à la documentation de reprise de tous les projets du répertoire Git (`C:\Users\Jean-Philippe\git`) :
- **Onglet Projets** : Accessible directement depuis la barre d'onglets de la Carte Mentale et l'en-tête de toutes les vues (`/kanban`, `/gantt`, `/list`, `/node/:id`).
- **Liste et suivi de couverture** : Recherche instantanée, filtrage par état (`Tous`, `Documentés`, `À faire`) et barre de progression de la couverture documentaire.
- **Fichier standardisé `PROJECT_DESCRIPTION.md`** : Lecture et affichage complet (rendu Markdown structuré ou texte brut avec copie en un clic) du fichier `PROJECT_DESCRIPTION.md` de chaque projet, incluant ses objectifs, fonctionnalités, architecture, démarrage et guide de reprise.
- **Synchronisation vers le NAS** : Script `sync_projects.py` qui regroupe les descriptions dans `projects_catalog/` et les pousse sur le NAS en direct.

---

## 9. Authentification & Sécurité
- **Connexion utilisateur** : Écran de login sécurisé par jetons JWT.
- **Gestion des rôles (RBAC)** : Différenciation des droits (Admin, Éditeur, Lecteur).
- **Gestion de session** : Déconnexion rapide et persistance de l'état utilisateur via Zustand.

---

## 10. Persistance des Données & Migration Zéro Perte
- **Garantie de persistance lors des déploiements** : Conservation stricte des volumes Docker Neo4j (`neo4j_data`) lors des mises à jour NAS sans aucune purge.
- **Sauvegarde pré-déploiement automatisée** : Export automatique d'instantanés Cypher/JSON avant toute opération d'arrêt de conteneurs dans `deploy_nas.py`.
- **Migrations idempotentes au démarrage** : Module `migration.py` qui applique les contraintes, index et valeurs par défaut aux nœuds et relations existants sans altérer les données saisies.

---

## 11. Agent Autonome de Maintenance GitHub & Bot Discord
- **Moteur Agent Brad configurable (`AGENT_BACKEND`)** :
  - Mode par défaut `gemini_cli` : exécution via `@google/gemini-cli` en session **OAuth Gemini Pro** persistante (`./data/gemini_cli`), avec désactivation explicite des clés API dans le sous-processus pour utiliser l'abonnement Gemini Pro.
  - Mode de secours `api` : exécution via le SDK `google-genai` (`GEMINI_API_KEY`) avec outils GitHub (`PyGithub`) et client MCP NAS (`mcp_client.py`).
- **Accès NAS en Lecture Seule (`mcp_client.py` & `settings.json`)** : Connexion optionnelle et tolérante aux pannes au serveur MCP local du NAS (transport *Streamable HTTP* + Bearer Token) permettant à Agent Brad d'explorer les dossiers et lire les documents autorisés du NAS.
- **Règles de Sécurité** : Création systématique de branche dédiée et ouverture de Pull Request sur GitHub ; accès strictement en lecture seule sur le NAS ; tokens OAuth exclus de Git.
- **Passerelle Bot Discord (`@SentinelBot` / Brad)** : Écouteur Discord avec limitation de débit à 5 RPM et découpage automatique des réponses longues.
- **Traçabilité Neo4j** : Nœuds `:AgentAction` (avec la liste des outils utilisés) et `:PullRequest` enregistrés dans le graphe.

---

## 12. Infrastructure & Backend
- **Base de données Graphe** : Neo4j 5.21 Community.
- **API REST FastAPI & Agents IA** : Services web Python 3.11 avec Swagger/OpenAPI (`/docs`).
- **Déploiement Docker & Nginx** : Architecture conteneurisée sur NAS XPEnology.
