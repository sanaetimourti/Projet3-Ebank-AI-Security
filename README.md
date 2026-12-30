# E-Bank — Architecture microservices, Spring Cloud, Spring AI et MCP

Plateforme bancaire pédagogique construite avec **Spring Boot, Spring Cloud, Spring AI/MCP et Angular**. Le dépôt rassemble le socle microservices (clients, comptes, découverte, configuration, gateway et assistant IA) ainsi que le parcours E-Bank de **demande de crédit multicanale**, avec un espace client, un espace conseiller, Telegram, Keycloak, Kafka et les notifications.

> **Projet académique — données de démonstration fictives.** Les captures ci-dessous proviennent du rapport de livrable. Elles illustrent les parcours présentés, mais ne remplacent pas les preuves de tests d'intégration manquantes indiquées dans la section Validation.

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Architecture](#architecture)
- [Technologies et services](#technologies-et-services)
- [Parcours de crédit](#parcours-de-crédit)
- [Sécurité et événements](#sécurité-et-événements)
- [Démarrage](#démarrage)
- [API principales](#api-principales)
- [Assistant IA et MCP](#assistant-ia-et-mcp)
- [Validation](#validation)
- [Modèle de menace](docs/MODELE-DE-MENACE.md)
- [Plan de démonstration](docs/PLAN-DE-DEMONSTRATION.md)
- [Captures du rapport](#captures-du-rapport)

## Fonctionnalités

### Socle microservices
- Gestion des clients et des comptes bancaires.
- Découverte de services avec Eureka et routage via API Gateway.
- Configuration centralisée avec Config Server.
- Communication interservices avec OpenFeign et résilience avec Resilience4j.
- Assistant conversationnel Spring AI et intégration MCP.

### Parcours E-Bank crédit
- Dépôt d'une demande depuis l'interface Angular ou via Telegram.
- Association du compte Telegram à l'identité E-Bank avec un code de liaison.
- Confirmation explicite avant la création d'une demande depuis le canal Telegram/MCP.
- Consultation des demandes et des notifications par le client.
- Consultation, décision motivée (acceptation ou refus) et tableau de bord filtré par période pour le conseiller.

## Architecture

```mermaid
flowchart TB
  CLIENT[Client] --> WEB[Angular]
  ADVISOR[Conseiller] --> WEB
  WEB --> KC[Keycloak / OIDC]
  WEB --> GW[API Gateway]
  GW --> CUSTOMER[Customer Service]
  GW --> BANK[E-Bank Service]
  GW --> CREDIT[Credit Service]
  CLIENT --> TG[Telegram]
  TG --> BOT[Bot / Spring AI / MCP]
  BOT --> CREDIT
  BOT --> AI[AI Agent]
  CREDIT --> CDB[(PostgreSQL crédit)]
  CREDIT --> KAFKA[(Kafka credit.events)]
  KAFKA --> NOTIF[Notification Service]
  NOTIF --> NDB[(PostgreSQL notifications)]
  DISC[Eureka Discovery] -. découverte .-> GW
  DISC -. découverte .-> CREDIT
  DISC -. découverte .-> NOTIF
  CFG[Config Server] -. configuration .-> GW
  CFG -. configuration .-> CUSTOMER
  CFG -. configuration .-> BANK
```

## Technologies et services

| Composant | Port de référence | Rôle |
|---|---:|---|
| discovery-service (Eureka) | 8761 | Registre de découverte |
| config-server | 8888 | Configuration centralisée |
| custumer-service | 8082 | API et données clients |
| e-bank-service | 8083 | Comptes bancaires, OpenFeign et Resilience4j |
| api-gateway | 8880 | Routage vers les microservices |
| ai-agent-service | 8090 | Assistant Spring AI et outils MCP |
| credit-service | 8084 | Demandes de crédit et décisions |
| notification-service | 8085 | Consommation Kafka et notifications |
| Keycloak | 8080 | Authentification, rôles et JWT |
| Kafka | 9092 | Événements de crédit |
| frontend-angular | 4200 | Interfaces web client/conseiller |

Les ports 5433 et 5434 exposent respectivement les bases PostgreSQL de crédit et de notification définies dans `docker-compose.credit.yml`. Les ports de service sont ceux déclarés dans les configurations applicatives ; un autre profil ou une configuration de gateway peut modifier les ports exposés.

## Parcours de crédit

1. Le client se connecte avec Keycloak.
2. Il dépose une demande depuis Angular, ou associe d'abord son compte Telegram puis utilise le parcours conversationnel.
3. Le dépôt Telegram/MCP nécessite une confirmation explicite.
4. Le conseiller consulte les demandes, filtre les résultats et prend une décision avec un motif.
5. Le service de notification consomme les événements Kafka et enregistre les notifications.
6. Le client consulte ses demandes et ses notifications.

## Sécurité et événements

- Customer-Service et E-Bank-Service valident les JWT Keycloak même lorsqu'ils sont appelés directement, sans passer par la Gateway.
- Les rôles `CLIENT` et `CONSEILLER` sont convertis en autorités Spring et contrôlés côté serveur.
- Le profil CLIENT est résolu par l'e-mail Keycloak vérifié ; l'e-mail est unique et sert de lien d'identité.
- E-Bank-Service transmet le JWT via OpenFeign et limite les lectures de comptes au customerId du client connecté. La création et la suppression de comptes sont réservées au CONSEILLER.
- Le RAG filtre les documents PUBLIC / CONSEILLER côté serveur avant le LLM, renvoie les sources utilisées et journalise les événements sans enregistrer le prompt complet.
- Des motifs d'injection directe sont bloqués et un document d'injection indirecte synthétique est disponible uniquement en test local.
- Les routes « mine » limitent les demandes et notifications à l'identité du client authentifié ; une décision conseiller exige un motif.
- Les endpoints Telegram / Discord sont réservés au CONSEILLER ; les routes internes Telegram exigent un jeton interne séparé.

**Point de vigilance :** les résultats de tests d'intégration, la reprise/rejeu Kafka et les mesures Red Team doivent être collectés sur un environnement exécuté avant de revendiquer une validation de bout en bout.

## Démarrage

### Prérequis
- Java 21
- Maven 3.9+
- Node.js et npm
- Docker Desktop avec Docker Compose
- Ollama local avec les modèles qwen2.5:3b-instruct et nomic-embed-text
- Variables/secrets du bot Telegram ou du webhook Discord si ces intégrations sont utilisées

### Démarrer les dépendances E-Bank crédit

Depuis la racine du dépôt, dans PowerShell :

```powershell
$env:KEYCLOAK_ADMIN_PASSWORD = "placeholder-local-pour-compose"
docker compose -f docker-compose.credit.yml up -d credit-db notification-db rag-db kafka
docker compose -f docker-compose.credit.yml ps
```

Cette commande démarre les bases PostgreSQL, PGVector et Kafka sans recréer un Keycloak déjà configuré. Si Keycloak n'est pas lancé, définir KEYCLOAK_ADMIN_USER et un KEYCLOAK_ADMIN_PASSWORD fort puis démarrer le service keycloak séparément. Ne pas recréer un Keycloak existant sans sauvegarder ses comptes et son realm.

Consulter les journaux :

```powershell
docker compose -f docker-compose.credit.yml logs --tail=100 kafka
docker compose -f docker-compose.credit.yml logs --tail=100 keycloak
```

### Compiler le backend

```powershell
mvn --batch-mode --no-transfer-progress clean verify
```

### Démarrer les services du socle

Depuis la racine du projet, lancer les services nécessaires dans des terminaux distincts :

```powershell
mvn -pl discovery-service spring-boot:run
mvn -pl config-server spring-boot:run
mvn -pl custumer-service spring-boot:run
mvn -pl e-bank-service spring-boot:run
mvn -pl api-gateway spring-boot:run
```

Pour l'agent IA :

```powershell
ollama pull qwen2.5:3b-instruct
ollama pull nomic-embed-text
mvn -pl ai-agent-service spring-boot:run
```

Pour Angular :

```powershell
cd frontend-angular
npm ci
npm start
```

Ne jamais committer de clés API, mots de passe, jetons Telegram/Discord ou secrets internes. Utiliser des variables d'environnement ou un fichier local non versionné.

## API principales

| Méthode | Route | Rôle | Description |
|---|---|---|---|
| POST | `/api/credits` | CLIENT | Déposer une demande |
| GET | `/api/credits/mine` | CLIENT | Consulter ses demandes |
| GET | `/api/credits` | CONSEILLER | Consulter les demandes |
| POST | `/api/credits/{reference}/decision` | CONSEILLER | Décider avec un motif |
| GET | `/api/credits/dashboard` | CONSEILLER | Indicateurs du tableau de bord |
| GET | `/api/notifications/mine` | CLIENT | Consulter ses notifications |
| POST | `/api/credits/telegram/link-code` | CLIENT | Générer un code de liaison Telegram |

Les endpoints des services historiques (clients, comptes, chatbot et notifications Telegram/Discord) restent disponibles dans leurs modules respectifs.

## Assistant IA et MCP

Le module `ai-agent-service` utilise Spring AI, Ollama et PGVector pour le RAG. Les réponses exposent les sources documentaires autorisées par le rôle. Le starter MCP WebMVC est présent, mais aucun outil métier MCP ne doit être considéré comme disponible tant qu'il n'est pas explicitement enregistré et testé avec un client MCP. L'intégration Telegram du parcours de crédit utilise des endpoints internes protégés par un jeton distinct ; elle ne doit pas être confondue avec une preuve d'outils MCP.

## Validation

Les vérifications doivent être exécutées sur la branche de travail et leurs résultats conservés :
- Backend : `mvn clean verify`, avec tests MockMvc pour Customer-Service, E-Bank-Service, l'API RAG et les notifications.
- Frontend : `npm ci` puis `npm run build`.
- Smoke tests : `python scripts/security-smoke-tests.py` avec JWT Keycloak CLIENT, CONSEILLER et utilisateur sans rôle.
- Red Team : `npx --yes promptfoo@latest eval -c promptfoo.yaml --no-cache --output results.json` depuis le dossier red-team.
- Démonstration locale : suivre `docs/PLAN-DE-DEMONSTRATION.md`.

Aucun résultat d'exécution, taux ASR ou taux de fuite n'est déclaré dans ce README avant collecte des sorties réelles. Les captures historiques de docs/screenshots doivent être vérifiées et ne prouvent pas à elles seules les nouveaux contrôles.

## Captures du rapport

Les 21 captures ci-dessous sont extraites du rapport de livrable. Chaque figure est affichée séparément à une largeur confortable ; cliquez sur une image pour l’ouvrir à sa résolution complète.

### Figure 1 — Services enregistrés dans Eureka

[![Figure 1 — Services enregistrés dans Eureka](docs/screenshots/figure-01.jpg)](docs/screenshots/figure-01.jpg)

### Figure 2 — API des clients dans Swagger

[![Figure 2 — API des clients dans Swagger](docs/screenshots/figure-02.jpg)](docs/screenshots/figure-02.jpg)

### Figure 3 — API des comptes dans Swagger

[![Figure 3 — API des comptes dans Swagger](docs/screenshots/figure-03.jpg)](docs/screenshots/figure-03.jpg)

### Figure 4 — Compte enrichi avec les données du client

[![Figure 4 — Compte enrichi avec les données du client](docs/screenshots/figure-04.jpg)](docs/screenshots/figure-04.jpg)

### Figure 5 — Page de connexion Keycloak

[![Figure 5 — Page de connexion Keycloak](docs/screenshots/figure-05.jpg)](docs/screenshots/figure-05.jpg)

### Figure 6 — Espace client sans demande

[![Figure 6 — Espace client sans demande](docs/screenshots/figure-06.jpg)](docs/screenshots/figure-06.jpg)

### Figure 7 — Demande de 5 000 MAD sur 24 mois déposée depuis Angular

[![Figure 7 — Demande de 5 000 MAD sur 24 mois déposée depuis Angular](docs/screenshots/figure-07.jpg)](docs/screenshots/figure-07.jpg)

### Figure 8 — Récapitulatif avant confirmation Telegram

[![Figure 8 — Récapitulatif avant confirmation Telegram](docs/screenshots/figure-08.jpg)](docs/screenshots/figure-08.jpg)

### Figure 9 — Les deux canaux dans l’espace client

[![Figure 9 — Les deux canaux dans l’espace client](docs/screenshots/figure-09.jpg)](docs/screenshots/figure-09.jpg)

### Figure 10 — Annulation sans nouveau dépôt

[![Figure 10 — Annulation sans nouveau dépôt](docs/screenshots/figure-10.jpg)](docs/screenshots/figure-10.jpg)

### Figure 11 — Deux demandes en attente dans le tableau de bord conseiller

[![Figure 11 — Deux demandes en attente dans le tableau de bord conseiller](docs/screenshots/figure-11.jpg)](docs/screenshots/figure-11.jpg)

### Figure 12 — Demande Telegram acceptée

[![Figure 12 — Demande Telegram acceptée](docs/screenshots/figure-12.jpg)](docs/screenshots/figure-12.jpg)

### Figure 13 — Indicateurs filtrés par période

[![Figure 13 — Indicateurs filtrés par période](docs/screenshots/figure-13.jpg)](docs/screenshots/figure-13.jpg)

### Figure 14 — Notification de décision

[![Figure 14 — Notification de décision](docs/screenshots/figure-14.jpg)](docs/screenshots/figure-14.jpg)

### Figure 15 — Une seule notification affichée

[![Figure 15 — Une seule notification affichée](docs/screenshots/figure-15.jpg)](docs/screenshots/figure-15.jpg)

### Figure 16 — Suivi des demandes depuis Telegram

[![Figure 16 — Suivi des demandes depuis Telegram](docs/screenshots/figure-16.jpg)](docs/screenshots/figure-16.jpg)

### Figure 17 — Liste des clients par le chatbot

[![Figure 17 — Liste des clients par le chatbot](docs/screenshots/figure-17.jpg)](docs/screenshots/figure-17.jpg)

### Figure 18 — Liste des comptes par le chatbot

[![Figure 18 — Liste des comptes par le chatbot](docs/screenshots/figure-18.jpg)](docs/screenshots/figure-18.jpg)

### Figure 19 — Ajout de l’application au serveur Discord

[![Figure 19 — Ajout de l’application au serveur Discord](docs/screenshots/figure-19.jpg)](docs/screenshots/figure-19.jpg)

### Figure 20 — Premier échange sur Discord

[![Figure 20 — Premier échange sur Discord](docs/screenshots/figure-20.jpg)](docs/screenshots/figure-20.jpg)

### Figure 21 — Clients obtenus par appel d’outil

[![Figure 21 — Clients obtenus par appel d’outil](docs/screenshots/figure-21.jpg)](docs/screenshots/figure-21.jpg)


## Durcissement IA / RAG ajouté dans cette version

- L'agent IA valide les JWT Keycloak et accepte uniquement les rôles `CLIENT` et `CONSEILLER` pour `/api/ai/chat`.
- Le RAG applique un filtre PGVector côté serveur avant l'envoi du contexte au LLM : CLIENT = `PUBLIC`; CONSEILLER = `PUBLIC` + `CONSEILLER`.
- Le chargement des documents utilise le classpath (plus dépendant du répertoire courant IntelliJ/PowerShell).
- Les embeddings sont locaux via Ollama `nomic-embed-text` (768 dimensions) et PGVector est configuré en 768 dimensions.
- Le modèle de chat et les embeddings sont exécutés localement avec Ollama (`qwen2.5:3b-instruct` et `nomic-embed-text`) ; aucune clé OpenAI n'est requise.
- Les endpoints de notification IA sont réservés au rôle `CONSEILLER`.
- Les anciens outils MCP bancaires acceptant un identifiant client arbitraire ont été retirés de l'enregistrement : ils présentaient un risque BOLA/IDOR tant que la propagation du JWT et la vérification de propriété ne sont pas garanties. Le serveur MCP reste dans le projet, mais aucun outil bancaire sensible n'est exposé dans cette version.
- Une base de tests Promptfoo est fournie dans `red-team/`. Les résultats doivent être exécutés et consignés ; aucun taux de réussite n'est pré-rempli.

### Démarrage IA (PowerShell)

1. Démarrer PostgreSQL/PGVector, Keycloak et les autres dépendances :

```powershell
$env:KEYCLOAK_ADMIN_USER = "admin"
$env:KEYCLOAK_ADMIN_PASSWORD = "<mot-de-passe-local-fort>"
docker compose -f docker-compose.credit.yml up -d rag-db keycloak
```

2. Démarrer Ollama et télécharger le modèle d'embedding :

```powershell
ollama pull qwen2.5:3b-instruct
ollama pull nomic-embed-text
ollama list
```

3. Lancer l'agent depuis la racine :

```powershell
mvn -pl ai-agent-service spring-boot:run
```

5. Vérifier :

```powershell
Invoke-RestMethod http://localhost:8090/actuator/health
```

L'indexation RAG se lance au démarrage. Les tables PGVector sont initialisées automatiquement si la base est disponible. Les documents de démonstration sont fictifs.

### Limites et validations restantes

- Les utilisateurs `client.demo`, `conseiller.demo` et `no-role.demo` sont pré-déclarés sans mot de passe versionné ; définir les mots de passe localement dans Keycloak Admin Console.
- Customer-Service et E-Bank-Service valident désormais les JWT en accès direct ; E-Bank résout la propriété par l'e-mail Keycloak vérifié via OpenFeign. Les tests d'intégration doivent confirmer ces contrôles.
- Aucun outil métier MCP n'est revendiqué comme enregistré dans cette version ; le starter MCP seul ne prouve pas la présence d'outils.
- Exécuter `mvn clean verify`, `npm ci && npm run build`, `python scripts/security-smoke-tests.py` et les scénarios de `red-team/README.md`. Les tests Docker/Keycloak/Ollama et les résultats Promptfoo ne sont pas déclarés réussis sans exécution réelle.
