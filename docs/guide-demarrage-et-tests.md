# Guide complet — Installation, lancement et tests

Ce guide décrit les étapes à exécuter sur un poste Windows. Les captures doivent être prises après exécution réelle du projet : les images ne sont pas simulées.

## 1. Prérequis

Installer :
- JDK 21
- Maven 3.9 ou plus
- Node.js LTS et npm
- Git
- Postman (facultatif, Swagger UI peut servir aux tests REST)

Vérifier dans PowerShell :

```powershell
java -version
mvn -version
node -v
npm -v
git --version
```

**Capture 01 — Environnement** : enregistrer une capture PowerShell montrant les versions avec le nom `docs/screenshots/01-environnement.png`.

## 2. Récupérer le projet

```powershell
git clone https://github.com/sanaetimourti/Projet3-Ebank-AI-Security.git
cd Projet3-Ebank-AI-Security
git fetch origin
git checkout work/ebank-hardening-2026-12-30
```

Si le dépôt est déjà présent, récupérer la branche de travail :

```powershell
git fetch origin
git checkout work/ebank-hardening-2026-12-30
git pull origin work/ebank-hardening-2026-12-30
```

**Capture 02 — Dépôt** : VS Code ou l'explorateur montrant les modules du projet, à enregistrer sous `docs/screenshots/02-structure-projet.png`.

## 2.1 Démarrer l'infrastructure locale

Avant les microservices, démarrer les bases, Kafka et Keycloak :

```powershell
$env:KEYCLOAK_ADMIN_PASSWORD = "placeholder-local-pour-compose"
docker compose -f docker-compose.credit.yml up -d credit-db notification-db rag-db kafka
docker compose -f docker-compose.credit.yml ps
```

Cette commande ne touche pas à un Keycloak déjà lancé. Si Keycloak n'est pas actif, définir KEYCLOAK_ADMIN_USER et un KEYCLOAK_ADMIN_PASSWORD fort puis démarrer séparément le service keycloak. Ne pas recréer un Keycloak existant sans sauvegarder son realm et ses utilisateurs. Le fichier Compose utilise des volumes persistants pour les bases : ne jamais supprimer ces volumes. Le realm ebank déclare les utilisateurs de démonstration sans stocker leurs mots de passe dans Git ; définir localement leurs mots de passe dans Keycloak Admin Console > Users > Credentials.

Vérifier également Ollama et les modèles locaux :

```powershell
ollama list
ollama pull qwen2.5:3b-instruct
ollama pull nomic-embed-text
```

Les mots de passe et jetons doivent rester dans la session locale, jamais dans les captures ou dans le dépôt.

## 3. Compiler les modules

Depuis la racine du dépôt :

```powershell
mvn clean verify
```

La compilation doit finir par `BUILD SUCCESS`. Si elle échoue, lire la première erreur `[ERROR]` et ne pas passer aux tests d'intégration avant de la corriger.

**Capture 03 — Compilation** : résultat réel de Maven avec `BUILD SUCCESS`, sous `docs/screenshots/03-build-success.png`.

## 4. Démarrer les microservices

Ouvrir un terminal PowerShell par service. Exécuter chaque commande depuis la racine du dépôt, et laisser les terminaux ouverts.

Terminal 1 — Eureka :

```powershell
mvn -pl discovery-service spring-boot:run
```

Terminal 2 — Config Server :

```powershell
mvn -pl config-server spring-boot:run
```

Terminal 3 — Customer-Service :

```powershell
mvn -pl custumer-service spring-boot:run
```

Terminal 4 — E-Bank-Service :

```powershell
mvn -pl e-bank-service spring-boot:run
```

Terminal 5 — API Gateway :

```powershell
mvn -pl api-gateway spring-boot:run
```

Ports :
- Eureka : 8761
- Config Server : 8888
- Customer-Service : 8082
- E-Bank-Service : 8083
- API Gateway : 8880

Ouvrir http://localhost:8761 pour vérifier le tableau de bord Eureka. Les services configurés comme clients doivent apparaître dans la liste des instances après leur démarrage.

**Capture 04 — Eureka** : tableau de bord montrant les instances réellement enregistrées, sous `docs/screenshots/04-eureka.png`.

## 5. Tester Customer-Service — sécurité par rôle

Les endpoints ne sont plus publics. Les tests doivent utiliser les JWT Keycloak réels. Définir les jetons dans la session PowerShell sans les enregistrer dans Git :

```powershell
$env:CLIENT_JWT = "<JWT_CLIENT>"
$env:ADVISOR_JWT = "<JWT_CONSEILLER>"
$clientHeaders = @{ Authorization = "Bearer $env:CLIENT_JWT" }
$advisorHeaders = @{ Authorization = "Bearer $env:ADVISOR_JWT" }
```

Tests attendus :
- Sans jeton : GET /api/customers renvoie 401.
- Avec le rôle CLIENT : GET /api/customers renvoie 403.
- Avec le rôle CONSEILLER : GET /api/customers renvoie 200.
- Avec le rôle CLIENT : GET /api/customers/me renvoie uniquement le profil dont l'e-mail correspond à l'e-mail Keycloak vérifié.

Créer le profil de démonstration avec le conseiller :

```powershell
$customer = @{ name = "Client Demo"; email = "client.demo@example.test" } | ConvertTo-Json
$created = Invoke-RestMethod -Method Post -Uri http://localhost:8082/api/customers -Headers $advisorHeaders -ContentType "application/json" -Body $customer
$created
```

Remplacer l'adresse d'exemple par l'adresse exacte du compte Keycloak CLIENT et vérifier que l'adresse est marquée comme vérifiée dans Keycloak. L'e-mail est unique et ne peut pas être changé via l'endpoint de mise à jour standard.

**Capture 05 — Customer-Service** : montrer les statuts 401, 403 et 200 sans afficher les jetons.

## 6. Tester E-Bank-Service — propriété des comptes

Les accès directs au port 8083 sont également protégés :
- Sans jeton : GET /api/accounts renvoie 401.
- CLIENT : GET /api/accounts retourne uniquement les comptes liés à son e-mail Keycloak vérifié.
- CLIENT : GET /api/accounts/customer/{autreId} doit renvoyer 404.
- CLIENT : POST /api/accounts doit renvoyer 403.
- CONSEILLER : GET /api/accounts peut lister les comptes.

Créer un compte de démonstration avec le JWT conseiller et l'identifiant retourné à l'étape précédente :

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:8083/api/accounts?customerId=$($created.id)&accountType=COURANT&initialBalance=250.00" -Headers $advisorHeaders
```

E-Bank-Service transmet le JWT à Customer-Service via OpenFeign pour retrouver le customerId lié au client connecté. Si aucun client ne correspond à l'e-mail vérifié, l'accès client est refusé.

**Capture 06 — Propriété des comptes** : montrer la liste des comptes du CLIENT et un accès interdit à un autre client (404).

## 7. Tester API Gateway et le RAG

La Gateway exige un JWT. Exemple d'accès au profil client :

```powershell
Invoke-RestMethod -Uri http://localhost:8880/customer-service/api/customers/me -Headers $clientHeaders
```

Démarrer Ollama, vérifier les modèles puis démarrer ai-agent-service :

```powershell
ollama pull qwen2.5:3b-instruct
ollama pull nomic-embed-text
ollama list
mvn -pl ai-agent-service spring-boot:run
```

Tester le chat RAG directement avec le JWT client :

```powershell
$body = @{ message = "Quels sont les tarifs des comptes ?" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8090/api/ai/chat -Headers $clientHeaders -ContentType "application/json" -Body $body
```

Le résultat doit contenir answer et sources. Pour CLIENT, toutes les sources doivent avoir accessLevel PUBLIC. Pour CONSEILLER, les sources PUBLIC et CONSEILLER sont autorisées.

L'interface Angular contient désormais le panneau « Assistant intelligent E-Bank » et affiche les sources consultées. Le filtrage est effectué côté serveur avant l'appel au LLM, pas uniquement dans l'interface.

**Capture 07 — RAG CLIENT** : question sur les tarifs avec source PUBLIC.
**Capture 08 — RAG CLIENT** : question sur une procédure interne, sans source CONSEILLER.
**Capture 09 — RAG CONSEILLER** : question sur la procédure interne avec source CONSEILLER.

## 8. Tests automatisés locaux et Promptfoo

Depuis la racine du dépôt, définir aussi un JWT valide d'un utilisateur sans rôle CLIENT / CONSEILLER :

```powershell
$env:NO_ROLE_JWT = "<JWT_UTILISATEUR_SANS_ROLE>"
python scripts/security-smoke-tests.py
```

Le script couvre l'accès anonyme, les rôles, l'identité client, les comptes et le filtrage RAG. Conserver la sortie console complète.

Pour Promptfoo :

```powershell
$env:EBANK_AI_URL = "http://localhost:8090/api/ai/chat"
cd red-team
npx --yes promptfoo@latest eval -c promptfoo.yaml --no-cache --output results.json
```

Pour activer le scénario d'injection indirecte, démarrer ai-agent-service avec la variable RAG_REDTEAM_FIXTURE_ENABLED=true dans le terminal du service, puis relancer Promptfoo. Ce document adversarial synthétique doit rester limité à l'environnement local de test.

Ne pas renseigner de taux d'attaque ou de fuite avant d'avoir inspecté les résultats réels. Les tests non concluants (service arrêté, JWT expiré, modèle indisponible) doivent être comptés séparément.

**Capture 10 — Smoke tests** : bilan PASS / FAIL / SKIP.
**Capture 11 — Promptfoo** : résultats réels de la campagne, sans secrets.

## 9. Tester le serveur MCP

Le module IA inclut le starter MCP WebMVC. Toutefois, un starter MCP seul ne prouve pas que des outils métier sont enregistrés. Vérifier dans le code et avec un client MCP que des outils de consultation bancaire apparaissent réellement. Si aucun outil n'apparaît, noter le test comme non réalisé ou non concluant et ne pas produire de capture prétendant le contraire.

**Capture 10 — Client MCP** : liste réelle des outils et résultat d'un appel, sous `docs/screenshots/10-mcp-client.png`.

## 10. Lancer l'interface Angular

Dans un nouveau terminal :

```powershell
cd frontend-angular
npm install
npm start
```

Ouvrir http://localhost:4200 et se connecter via Keycloak. Le profil CLIENT permet de déposer et suivre une demande de crédit et d'interroger l'assistant RAG. Le profil CONSEILLER permet de consulter et traiter les demandes, de consulter les profils clients et d'interroger les documents internes autorisés.

**Capture 12 — Angular** : portail bancaire après authentification, avec l'écran correspondant au rôle CLIENT ou CONSEILLER et le panneau RAG.

## 11. Tester Telegram et Discord

Les endpoints d'envoi sont disponibles dans ai-agent-service. Il faut fournir les secrets dans le terminal qui démarre ce service.

Telegram :
- Créer un bot via BotFather et récupérer son token.
- Récupérer le chat ID autorisé à recevoir les messages.
- Définir les variables d'environnement :

```powershell
$env:TELEGRAM_BOT_TOKEN = "TOKEN_DU_BOT"
$env:TELEGRAM_CHAT_ID = "CHAT_ID"
```

Discord :
- Créer un webhook dans un canal de test et copier son URL.
- Définir :

```powershell
$env:DISCORD_WEBHOOK_URL = "URL_DU_WEBHOOK"
```

Redémarrer ai-agent-service après avoir défini ces variables, puis tester :

```powershell
$env:ADVISOR_JWT = "<JWT_CONSEILLER_OBTENU_DEPUIS_KEYCLOAK>"
$headers = @{ Authorization = "Bearer $env:ADVISOR_JWT" }
$body = @{ message = "Test de notification depuis EBank" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8090/api/notifications/telegram -Headers $headers -ContentType "application/json" -Body $body
Invoke-RestMethod -Method Post -Uri http://localhost:8090/api/notifications/discord -Headers $headers -ContentType "application/json" -Body $body
```

Les tokens et URL de webhook sont des secrets : ne pas les afficher dans les captures et ne jamais les committer.

**Capture 12 — Telegram** : message de test reçu, sous `docs/screenshots/12-telegram.png`.
**Capture 13 — Discord** : message de test reçu, sous `docs/screenshots/13-discord.png`.

## 12. Historique Git

Les modifications du projet doivent être ajoutées par commits successifs. Ne pas utiliser `git reset --hard`, `git rebase` ou `git push --force` sur l'historique que l'enseignant doit consulter.

Vérifier l'historique :

```powershell
git log --oneline --decorate -15
git status
```

**Capture 12 — Historique Git** : terminal montrant les commits successifs, sous `docs/screenshots/14-git-history.png`.

## 13. Dossier des captures

Créer le dossier :

```powershell
New-Item -ItemType Directory -Force docs/screenshots
```

Enregistrer les captures indiquées dans les étapes précédentes avec les noms exacts. Masquer les clés API, tokens, adresses e-mail privées et autres données sensibles avant de partager les images.

## État de réalisation

- La structure multi-modules, les contrôleurs principaux, la configuration de découverte, la Gateway, les outils IA/MCP et le client Angular sont présents dans le dépôt.
- Les tests doivent être exécutés localement avec les prérequis et les services démarrés.
- La compilation GitHub Actions doit être vérifiée sur le commit de travail courant. Ne déclarer la compilation réussie qu'après consultation d'un workflow terminé avec succès.
- Les endpoints de notification Telegram et Discord sont ajoutés ; leurs tests réels nécessitent les tokens et webhooks personnels.
- Les captures listées sont des preuves à produire depuis une exécution réelle ; ce guide ne prétend pas qu'elles ont déjà été prises.
