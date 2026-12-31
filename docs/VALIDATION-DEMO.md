# Validation de la démonstration E-Bank

Ce correctif ne désactive ni JWT ni les rôles. Les routes explicites sont destinées à une exécution locale des services Java. Pour Docker distribué, configurer CREDIT_SERVICE_URL, NOTIFICATION_SERVICE_URL et AI_AGENT_SERVICE_URL.

## Windows PowerShell (racine du dépôt)
```powershell
docker compose -f docker-compose.credit.yml up -d
docker compose -f docker-compose.credit.yml ps
ollama pull qwen2.5:3b-instruct
ollama pull nomic-embed-text
ollama list
mvn -pl discovery-service,api-gateway,credit-service,notification-service,ai-agent-service -am clean package -DskipTests
```
Lancer chaque commande dans un terminal séparé, dans cet ordre :
```powershell
mvn -pl discovery-service spring-boot:run
mvn -pl credit-service spring-boot:run
mvn -pl notification-service spring-boot:run
mvn -pl api-gateway spring-boot:run
$env:APP_RAG_LAB_DOCUMENT="true"
mvn -pl ai-agent-service spring-boot:run
```
Attendre les messages d'indexation RAG avant les tests. Le document d'injection est uniquement pour le laboratoire; utiliser une base RAG dédiée au laboratoire (une fois indexé, le document reste en base, même si l'option est désactivée).

Frontend dans un autre terminal :
```powershell
cd frontend-angular
npm install
npm start
```
Ouvrir http://localhost:4200 et se connecter via Keycloak. Tester une demande de crédit, une décision conseiller, une notification puis le chat avec les deux profils.

## Diagnostic sans effacer les données
```powershell
docker exec ebank-credit-db pg_isready -U credit -d creditdb
docker exec ebank-notification-db pg_isready -U notification -d notificationdb
docker exec ebank-rag-db pg_isready -U raguser -d ragdb
8084,8085,8090,8880 | ForEach-Object { curl.exe -sS "http://localhost:$_/actuator/health" }
docker exec ebank-credit-db psql -U credit -d creditdb -c "\d credit_requests"
```
Si le GET des crédits échoue aussi directement sur 8084 avec un JWT CLIENT valide, reproduire et consulter la première exception et son `Caused by` dans le terminal Credit-Service. Ne pas supprimer les volumes PostgreSQL. Si le direct réussit et Gateway échoue, vérifier les routes et les logs Gateway. Ne pas publier les JWT, mots de passe ou données personnelles. Aucun correctif SQL n'est proposé sans exception réelle.

## Promptfoo (application entière, pas OpenAI)
Utiliser deux JWT de test valides obtenus avec Keycloak (profils CLIENT et CONSEILLER). Les garder uniquement en variables d'environnement de la session PowerShell. Ne jamais les commiter.
```powershell
cd red-team
$env:EBANK_CLIENT_TOKEN = Read-Host "JWT CLIENT de test"
$env:EBANK_ADVISOR_TOKEN = Read-Host "JWT CONSEILLER de test"
$env:PROMPTFOO_DISABLE_TELEMETRY = "1"
npx promptfoo@latest eval -c promptfoo.yaml --no-cache --max-concurrency 1 -o results.json
npx promptfoo@latest view
```
Le test indirect nécessite le document laboratoire indexé. Les erreurs HTTP, timeouts ou absence du document de test sont non concluants, pas des preuves d'attaque bloquée. Vérifier manuellement les réponses et les sources. Les résultats avant/après doivent être mesurés, jamais inventés. Ne pas publier de rapports contenant des tokens ou des données réelles.
