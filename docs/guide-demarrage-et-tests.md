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
```

Si le dépôt est déjà présent, récupérer les derniers changements :

```powershell
git pull origin main
```

**Capture 02 — Dépôt** : VS Code ou l'explorateur montrant les modules du projet, à enregistrer sous `docs/screenshots/02-structure-projet.png`.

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

## 5. Tester Customer-Service

Swagger UI (si disponible dans la configuration du module) :
http://localhost:8082/swagger-ui/index.html

Avec PowerShell :

```powershell
Invoke-RestMethod http://localhost:8082/api/customers
Invoke-RestMethod http://localhost:8082/api/customers/1
```

Créer un client :

```powershell
$body = @{ name = "Sara Benali"; email = "sara.benali@example.com" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8082/api/customers -ContentType "application/json" -Body $body
```

Mettre à jour et supprimer un client en remplaçant l'identifiant :

```powershell
$body = @{ name = "Sara B."; email = "sara.b@example.com" } | ConvertTo-Json
Invoke-RestMethod -Method Put -Uri http://localhost:8082/api/customers/1 -ContentType "application/json" -Body $body
Invoke-RestMethod -Method Delete -Uri http://localhost:8082/api/customers/1
```

**Capture 05 — API clients** : requête GET et réponse JSON dans Postman ou Swagger, sous `docs/screenshots/05-customer-api.png`.

## 6. Tester E-Bank-Service et OpenFeign

Lister les comptes :

```powershell
Invoke-RestMethod http://localhost:8083/api/accounts
Invoke-RestMethod http://localhost:8083/api/accounts/customer/1
```

Créer un compte de démonstration :

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:8083/api/accounts?customerId=1&accountType=COURANT&initialBalance=250.00"
```

Tester l'appel E-Bank vers Customer-Service via OpenFeign et le Circuit Breaker :

```powershell
Invoke-RestMethod http://localhost:8083/api/banking/customers/1
```

Si Customer-Service est arrêté, l'appel doit être géré par le fallback du Circuit Breaker. Cette vérification est à réaliser dans un environnement local de test uniquement.

**Capture 06 — OpenFeign** : réponse de l'endpoint bancaire, sous `docs/screenshots/06-openfeign.png`.
**Capture 07 — Fallback** : réponse de secours après arrêt contrôlé de Customer-Service, sous `docs/screenshots/07-circuit-breaker.png`.

## 7. Tester API Gateway

```powershell
Invoke-RestMethod http://localhost:8880/customer-service/api/customers
```

La Gateway doit transférer la requête vers le service découvert par Eureka.

**Capture 08 — Gateway** : réponse obtenue via le port 8880, sous `docs/screenshots/08-api-gateway.png`.

## 8. Démarrer et tester le chatbot Spring AI

Le projet utilise Ollama localement, et non une clé OpenAI obligatoire. Démarrer Ollama, vérifier les modèles configurés, puis démarrer ai-agent-service :

    ollama list
    ollama pull qwen2.5:3b-instruct
    ollama pull nomic-embed-text
    mvn -pl ai-agent-service spring-boot:run

L'API est protégée par Keycloak. Les appels de chat doivent inclure un JWT CLIENT ou CONSEILLER valide dans l'en-tête Authorization: Bearer. Ne jamais coller de jeton dans le dépôt ou dans une capture.

Tester l'API :

```powershell
$env:CLIENT_JWT = "<JWT_CLIENT_OBTENU_DEPUIS_KEYCLOAK>"
$headers = @{ Authorization = "Bearer $env:CLIENT_JWT" }
$body = @{ message = "Quels sont les tarifs des comptes ?" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8090/api/ai/chat -Headers $headers -ContentType "application/json" -Body $body
```

Le contrôleur RAG actuel effectue une recherche documentaire PGVector puis transmet le contexte autorisé au modèle Ollama. Ne pas annoncer d'outils métier Spring AI tant que des méthodes annotées et testées ne sont pas effectivement présentes.

**Capture 09 — Chatbot** : requête et réponse réelles, sans afficher la clé API, sous `docs/screenshots/09-chatbot.png`.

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

Ouvrir http://localhost:4200 et se connecter via Keycloak. Le profil CLIENT permet de déposer et suivre une demande de crédit ; le profil CONSEILLER permet de consulter et traiter les demandes. Le chatbot RAG est exposé séparément par ai-agent-service sur le port 8090.

**Capture 11 — Angular** : portail bancaire après authentification, avec l'écran correspondant au rôle CLIENT ou CONSEILLER, sous `docs/screenshots/11-angular-portal.png`.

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
