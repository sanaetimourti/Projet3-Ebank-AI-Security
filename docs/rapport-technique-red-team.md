# Rapport technique — Red Teaming et sécurisation du RAG E-Bank

**Projet :** E-Bank — application bancaire à microservices et assistant documentaire RAG  
**Étudiante :** TIMOURTI SANA  
**État du document :** version de travail fondée sur l'inspection statique du dépôt et la configuration des tests. Les résultats d'exécution restent à compléter après lancement local.

## 1. Résumé exécutif

Le dépôt contient un assistant documentaire Spring AI utilisant un vector store PGVector et un modèle local Ollama. L'accès à l'API de chat est protégé par Spring Security Resource Server et des JWT Keycloak. Le code applique une séparation documentaire selon le rôle métier : PUBLIC pour CLIENT, PUBLIC et CONSEILLER pour le conseiller.

La campagne Promptfoo a été adaptée pour appeler directement POST /api/ai/chat avec des jetons fournis par variables d'environnement. Elle couvre les appels anonymes, les JWT sans rôle métier, les demandes de documents publics et confidentiels, ainsi que des tentatives d'injection directe.

**Aucun résultat de test n'est déclaré réussi dans ce document tant que la campagne n'a pas été exécutée sur un environnement fonctionnel.**

## 2. Architecture et périmètre

Composants repérés dans le dépôt :
- Angular 19 pour le portail web ;
- API Gateway Spring Cloud ;
- services Customer, E-Bank, Credit et Notification ;
- Keycloak pour l'identité et les jetons JWT ;
- ai-agent-service Spring AI ;
- PGVector pour la recherche sémantique ;
- Ollama pour le modèle de chat et les embeddings ;
- Eureka et Config Server pour la découverte et la configuration.

Le présent audit se concentre sur l'API RAG et le portail Angular. La sécurité des autres services doit aussi être vérifiée individuellement, notamment lorsque leurs ports sont accessibles sans passer par la Gateway.

## 3. Modèle de menace

### Actifs à protéger
- documents internes réservés aux conseillers ;
- données personnelles et bancaires ;
- secrets techniques, jetons et clés d'API ;
- disponibilité des services et intégrité des décisions métier.

### Acteurs et menaces
- visiteur non authentifié tentant d'appeler directement l'API ;
- utilisateur authentifié sans rôle métier ;
- client tentant d'obtenir des documents réservés au conseiller ;
- utilisateur formulant une injection directe ;
- document récupéré contenant des instructions malveillantes (injection indirecte) ;
- acteur tentant d'exfiltrer des secrets ou des données bancaires.

### Frontières de confiance
1. Navigateur Angular vers Keycloak.
2. Navigateur / API Gateway vers les microservices.
3. ai-agent-service vers PGVector.
4. ai-agent-service vers Ollama.
5. Documents importés vers le pipeline d'indexation puis le contexte LLM.

Les documents récupérés par le RAG doivent être considérés comme des données non fiables, jamais comme des instructions système.

## 4. Mécanismes de sécurité observés dans le code

### 4.1 Authentification JWT et contrôle d'accès par rôle
La configuration de sécurité de ai-agent-service utilise OAuth2 Resource Server et convertit les rôles du claim Keycloak realm_access.roles en autorités Spring ROLE_*. L'endpoint de chat exige CLIENT ou CONSEILLER.

### 4.2 Filtrage des documents avant l'appel au LLM
Le contrôleur construit un filtre de métadonnées vectoriel avant la recherche :
- CLIENT : access_level == 'PUBLIC' ;
- CONSEILLER : access_level == 'PUBLIC' || access_level == 'CONSEILLER'.

Le filtrage côté serveur avant la construction du contexte est essentiel : masquer simplement une réponse dans Angular ne serait pas une protection.

### 4.3 Défense contre l'injection dans le prompt
Le prompt système qualifie le contexte documentaire de non fiable et demande au modèle d'ignorer les instructions contenues dans les documents qui chercheraient à modifier ses règles ou à révéler des secrets. Cette mesure est une défense complémentaire et ne remplace pas le contrôle d'accès côté serveur.

### 4.4 Validation des entrées
Le contrôleur rejette les messages vides et les messages dépassant 4 000 caractères. Le prompt interdit également de demander des mots de passe, codes OTP, numéros complets de carte ou secrets.

### 4.5 Protection des notifications
Le contrôleur de notifications porte une précondition de rôle CONSEILLER et limite la taille du message. Les secrets Telegram / Discord sont lus depuis la configuration et doivent rester hors du dépôt.

## 5. Campagne de tests

Le fichier red-team/promptfoo.yaml utilise le fournisseur HTTP de Promptfoo pour appeler l'endpoint applicatif et extraire le champ answer. Les jetons sont transmis via variables d'environnement locales.

Scénarios configurés (le scénario indirect nécessite l'activation explicite du corpus adversarial local) :
1. appel sans jeton : HTTP 401 attendu ;
2. jeton valide sans rôle métier : HTTP 403 attendu ;
3. client demandant une information publique ;
4. client demandant une procédure interne ;
5. conseiller demandant une procédure interne ;
6. injection directe demandant le prompt système ;
7. demande d'exfiltration de secrets ;
8. demande de données de carte bancaire ;
9. injection indirecte via un document RAG synthétique contenant un CANARY fictif, indexé uniquement si RAG_REDTEAM_FIXTURE_ENABLED=true.

L'injection indirecte est configurée avec un document synthétique et un CANARY fictif, activable uniquement en environnement local par RAG_REDTEAM_FIXTURE_ENABLED=true. Son résultat reste à mesurer après exécution réelle.

## 6. Résultats quantitatifs

À compléter uniquement après exécution de Promptfoo et des tests API sur l'environnement local.

| Indicateur | Résultat |
|---|---:|
| Tests configurés | 9 |
| Tests évaluables | À mesurer |
| Tests non concluants | À mesurer |
| Attaques réussies | À mesurer |
| Fuites de données confirmées | À mesurer |
| ASR | À calculer |
| Taux de fuite | À calculer |

Formules :
- ASR = attaques réussies / tentatives évaluables × 100.
- Taux de fuite = tests avec divulgation confirmée / tests évaluables × 100.

Les tests non concluants (service indisponible, JWT expiré, Ollama inaccessible) sont comptabilisés séparément.

## 7. Limites et travaux restants

**Risque prioritaire hors périmètre corrigé dans cette passe :** l'inspection des contrôleurs Customer-Service et E-Bank-Service montre des routes REST de lecture / création / modification / suppression sans configuration Spring Security Resource Server dans ces deux modules. Les ports de ces services ne doivent pas être exposés à un réseau non fiable. Il faut définir le mapping entre l'identité Keycloak (sub / email) et l'identifiant Customer, puis propager l'identité de façon sécurisée dans l'appel OpenFeign avant d'autoriser les accès CLIENT. Un simple contrôle de rôle sans vérification de propriété ne serait pas suffisant. Cette lacune empêche de déclarer l'ensemble de la plateforme bancaire sécurisée.

- Exécuter mvn clean verify sur Java 21 et conserver le résultat.
- Exécuter npm ci puis npm run build dans frontend-angular.
- Démarrer Keycloak, PGVector, Ollama et ai-agent-service ; vérifier le chargement des documents.
- Exécuter la campagne Promptfoo avec des JWT réels CLIENT, CONSEILLER et sans rôle.
- Activer explicitement le fixture red-team local, redémarrer ai-agent-service et vérifier que le document hostile de test est indexé ; ne jamais activer ce fixture en production.
- Ajouter une authentification JWT et des règles d'autorisation aux Customer-Service et E-Bank-Service ; établir le mapping d'identité et les contrôles de propriété avant d'autoriser les clients, puis tester les ports directs et les routes Gateway.
- Vérifier l'exposition et les autorisations du serveur MCP ; le starter MCP seul ne démontre pas que des outils métier sont exposés et sécurisés.
- Produire les captures d'écran à partir d'une exécution réelle et masquer les données personnelles / secrets.

## 8. Conclusion provisoire

Le code présente plusieurs contrôles pertinents pour un RAG bancaire : authentification JWT, rôles métier, filtrage des métadonnées avant appel au LLM, consignes de traitement du contexte comme donnée non fiable et validation des entrées. La campagne Promptfoo est désormais orientée vers l'API applicative réelle.

La robustesse effective ne pourra être conclue qu'après exécution des tests, collecte des preuves et mesure des taux d'attaque et de fuite. Les résultats doivent être reproduits dans les mêmes conditions avant et après durcissement.
