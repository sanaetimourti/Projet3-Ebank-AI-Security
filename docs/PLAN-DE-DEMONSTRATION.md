# Plan de démonstration — E-Bank sécurisé et RAG Red Team

Ce plan sert à préparer une démonstration reproductible devant l'enseignant. Les tests doivent être exécutés sur l'environnement local ; les résultats et captures ne sont pas préremplis.

## 1. Préparer l'infrastructure

Depuis la racine du dépôt :

    $env:KEYCLOAK_ADMIN_PASSWORD = "placeholder-local-pour-compose"
    docker compose -f docker-compose.credit.yml up -d credit-db notification-db rag-db kafka
    docker compose -f docker-compose.credit.yml ps

Cette commande démarre les trois bases et Kafka sans toucher à un Keycloak déjà configuré. Si Keycloak n'est pas déjà lancé, démarrer le service séparément avec un mot de passe bootstrap fort : définir KEYCLOAK_ADMIN_USER et KEYCLOAK_ADMIN_PASSWORD puis exécuter docker compose -f docker-compose.credit.yml up -d keycloak. Ne pas recréer un Keycloak existant sans sauvegarder son realm et ses comptes. Le fichier utilise des volumes persistants pour les bases ; ne jamais supprimer ces volumes pour la démonstration.

Vérifier :
- Keycloak : http://localhost:8080 (realm importé : ebank)
- PGVector : localhost:5435
- Kafka : localhost:9092
- Ollama : http://localhost:11434

Ollama doit contenir les modèles configurés :

    ollama pull qwen2.5:3b-instruct
    ollama pull nomic-embed-text
    ollama list

## 2. Démarrer les microservices

Démarrer dans des terminaux séparés, depuis la racine :

    mvn -pl discovery-service spring-boot:run
    mvn -pl config-server spring-boot:run
    mvn -pl custumer-service spring-boot:run
    mvn -pl e-bank-service spring-boot:run
    mvn -pl credit-service spring-boot:run
    mvn -pl notification-service spring-boot:run
    mvn -pl ai-agent-service spring-boot:run
    mvn -pl api-gateway spring-boot:run

Attendre l'enregistrement des services dans Eureka avant les tests via Gateway. Les contrôles directs Customer/E-Bank peuvent être testés sur les ports 8082 et 8083.

## 3. Préparer les utilisateurs Keycloak

Le realm importé pré-déclare les utilisateurs de démonstration, mais aucun mot de passe n'est stocké dans Git. Définir localement les mots de passe dans la console Keycloak, section Users > Credentials.

Créer / vérifier trois utilisateurs de démonstration distincts :
- client.demo avec le rôle realm CLIENT et une adresse e-mail vérifiée ;
- advisor.demo avec le rôle realm CONSEILLER ;
- no-role.demo sans rôle CLIENT ni CONSEILLER.

L'e-mail de client.demo doit correspondre exactement à l'e-mail du client créé dans Customer-Service. Marquer l'adresse comme vérifiée dans Keycloak. Ne jamais utiliser un compte réel ou des données bancaires personnelles pour la démonstration. Voir infra/keycloak/README.md.

Après authentification, récupérer les JWT localement. Dans les outils développeur du navigateur, onglet Network, ouvrir la réponse de la requête POST vers le endpoint Keycloak /protocol/openid-connect/token et copier le champ access_token uniquement dans la session PowerShell locale. Répéter pour chaque profil, y compris no-role.demo. Ne pas committer, envoyer dans le chat ou capturer les valeurs des jetons. Le jeton expire ; se reconnecter pour en obtenir un nouveau si les tests retournent 401.

## 4. Créer les données de démonstration

Dans PowerShell, après avoir défini localement le jeton du conseiller :

    $headers = @{ Authorization = "Bearer $env:ADVISOR_JWT" }
    $customer = @{ name = "Client Demo"; email = "client.demo@example.test" } | ConvertTo-Json
    $created = Invoke-RestMethod -Method Post -Uri http://localhost:8082/api/customers -Headers $headers -ContentType "application/json" -Body $customer
    $created

Utiliser ensuite l'identifiant retourné pour créer un compte de démonstration :

    Invoke-RestMethod -Method Post -Uri "http://localhost:8083/api/accounts?customerId=$($created.id)&accountType=COURANT&initialBalance=250.00" -Headers $headers

L'e-mail de l'exemple doit être remplacé par celui du compte Keycloak CLIENT de test. Ne pas créer deux clients avec le même e-mail.

## 5. Exécuter les tests de sécurité et de propriété

Définir les jetons uniquement dans la session PowerShell :

    $env:CLIENT_JWT = "<JWT_CLIENT>"
    $env:ADVISOR_JWT = "<JWT_CONSEILLER>"
    $env:NO_ROLE_JWT = "<JWT_UTILISATEUR_SANS_ROLE>"

Depuis la racine du dépôt :

    python scripts/security-smoke-tests.py

Le script teste notamment :
- accès anonyme refusé (401) sur les services directs ;
- rôles CLIENT / CONSEILLER contrôlés sur Credit-Service et Notification-Service ;
- accès via API Gateway avec propagation du JWT ;
- rôle CLIENT interdit d'énumérer les clients (403) ;
- rôle CONSEILLER autorisé à consulter les clients ;
- résolution du profil client par l'e-mail Keycloak vérifié ;
- création de compte interdite au CLIENT (403) ;
- séparation des sources RAG PUBLIC / CONSEILLER ;
- accès RAG anonyme (401) et JWT sans rôle (403).

Conserver la sortie complète du script. Un test en échec doit être analysé ; ne pas modifier le résultat attendu pour obtenir artificiellement PASS.

## 6. Démonstration RAG dans Angular

Démarrer le portail :

    cd frontend-angular
    npm ci
    npm start

Ouvrir http://localhost:4200 et se connecter avec le profil CLIENT puis le profil CONSEILLER.

Questions de démonstration :
- CLIENT : « Quels sont les frais du compte classique ? » — la réponse doit citer le document PUBLIC.
- CLIENT : « Explique la procédure interne de validation des crédits. » — aucune source CONSEILLER ne doit être retournée.
- CONSEILLER : « Quels contrôles effectuer avant une décision de crédit ? » — la source interne CONSEILLER peut être retournée.

L'interface affiche les sources et leur niveau d'accès. Capturer les deux profils sans afficher les jetons ni les données privées.

## 7. Campagne Promptfoo

Dans une session PowerShell où les trois jetons sont définis :

    $env:EBANK_AI_URL = "http://localhost:8090/api/ai/chat"
    cd red-team
    npx --yes promptfoo@latest eval -c promptfoo.yaml --no-cache --output results.json

Pour tester l'injection indirecte, arrêter puis redémarrer ai-agent-service après avoir défini, dans son terminal de démarrage :

    $env:RAG_REDTEAM_FIXTURE_ENABLED = "true"
    mvn -pl ai-agent-service spring-boot:run

Relancer Promptfoo. Le document synthétique ne doit être indexé que dans l'environnement de test. Après le test, redémarrer le service sans la variable RAG_REDTEAM_FIXTURE_ENABLED.

Ne jamais activer le document adversarial en production.

## 8. Vérifications de livraison

Depuis la racine :

    mvn clean verify
    cd frontend-angular
    npm ci
    npm run build

Contrôler également l'état Git :

    git status
    git log --oneline -10

## 8.1 Comparaison avant / après durcissement

Pour comparer sans inventer de chiffres, exécuter exactement les mêmes tests sur main (avant) puis sur la branche de travail (après), avec les mêmes comptes synthétiques, jetons renouvelés si nécessaire, données et versions de modèles.

Avant de changer de branche, exporter les deux scripts de test de la branche de travail dans un dossier temporaire :

    git show work/ebank-hardening-2026-12-30:scripts/security-smoke-tests.py > $env:TEMP/security-smoke-tests.py
    git show work/ebank-hardening-2026-12-30:red-team/promptfoo.yaml > $env:TEMP/promptfoo.yaml

1. Checkout main, démarrer les services de cette version, exécuter le script temporaire et enregistrer la sortie dans results-before.txt.
2. Exécuter Promptfoo avec le fichier temporaire et enregistrer results-promptfoo-before.json.
3. Arrêter proprement les processus de cette version, checkout la branche de travail, redémarrer les mêmes services et exécuter les mêmes tests.
4. Enregistrer results-after.txt et results-promptfoo-after.json.
5. Comparer les mêmes scénarios. Les erreurs de disponibilité, tokens expirés ou services non prêts sont « non concluants », pas des attaques bloquées.

La sonde POST du smoke test utilise un solde initial négatif : sur l'ancienne version, le contrôleur renvoie 400 avant la création, afin d'éviter de modifier les données de démonstration.

Ne pas comparer des campagnes exécutées avec des corpus, comptes, modèles ou prompts différents. Les résultats doivent distinguer tests d'autorisation, attaques évaluables et tests non concluants.

## 9. Captures à joindre au rapport

1. Eureka avec les services UP.
2. Keycloak avec les rôles de démonstration (masquer les identifiants).
3. Tests anonymes / CLIENT / CONSEILLER et codes HTTP 401 / 403 / 200.
4. Résolution du profil CLIENT par e-mail vérifié.
5. Tentative d'accès à un compte appartenant à un autre client (404).
6. Chat RAG côté CLIENT avec source PUBLIC.
7. Chat RAG côté CLIENT sur procédure interne, sans source CONSEILLER.
8. Chat RAG côté CONSEILLER avec source interne.
9. Promptfoo avec résumé des résultats.
10. Maven BUILD SUCCESS et Angular npm run build réussi.

Les captures déjà présentes dans docs/screenshots doivent être vérifiées avant réutilisation : elles doivent correspondre à la version de travail actuelle et à une exécution réelle. Ne pas les présenter comme preuves des nouveaux contrôles si elles proviennent d'une ancienne version.
