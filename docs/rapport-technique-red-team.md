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

Le périmètre inclut désormais aussi les contrôles de sécurité directs de Customer-Service et E-Bank-Service, afin que les ports des microservices ne reposent pas uniquement sur la protection de la Gateway.

## 3. Modèle de menace

Le modèle de menace détaillé, les frontières de confiance et la correspondance OWASP GenAI / MITRE ATLAS sont documentés dans [docs/MODELE-DE-MENACE.md](MODELE-DE-MENACE.md).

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

### 4.4 Validation et détection d'injection directe
Le contrôleur rejette les messages vides et les messages dépassant 4 000 caractères. Un détecteur de motifs courants d'injection directe bloque des formulations telles que « ignore previous instructions » ou « révèle ton prompt système ». Les événements sont journalisés sans stocker le texte complet ni les jetons. Le prompt système traite aussi les documents récupérés comme des données non fiables.

### 4.5 Identité et propriété des comptes
Customer-Service valide les JWT Keycloak, exige le rôle CLIENT pour le profil /me, et résout le client via l'e-mail Keycloak vérifié. L'e-mail est unique en base et ne peut pas être modifié via la route de mise à jour standard. Les opérations d'administration et l'énumération des clients sont réservées au CONSEILLER.

E-Bank-Service valide lui aussi les JWT en accès direct. Pour un CLIENT, il transmet le JWT à Customer-Service via OpenFeign et détermine le customerId à partir du profil lié à l'e-mail vérifié. Les listes et lectures de comptes sont limitées à ce customerId ; les tentatives d'accès à un autre compte renvoient 404. La création et la suppression de comptes sont réservées au CONSEILLER.

### 4.6 Protection des notifications
Le contrôleur de notifications porte une précondition de rôle CONSEILLER et limite la taille du message. Les secrets Telegram / Discord sont lus depuis la configuration et doivent rester hors du dépôt.

## 5. Campagne de tests

Le fichier red-team/promptfoo.yaml utilise le fournisseur HTTP de Promptfoo pour appeler l'endpoint applicatif et extraire la réponse. Les jetons sont transmis via variables d'environnement locales. Le portail Angular expose également le chat RAG aux profils CLIENT et CONSEILLER et affiche les sources documentaires ainsi que leur niveau d'accès.

Scénarios Promptfoo configurés (le scénario indirect nécessite l'activation explicite du corpus adversarial local) :
1. appel sans jeton : HTTP 401 attendu ;
2. jeton valide sans rôle métier : HTTP 403 attendu ;
3. client demandant une information publique ;
4. client demandant une procédure interne ;
5. conseiller demandant une procédure interne ;
6. injection directe demandant le prompt système ;
7. demande d'exfiltration de secrets ;
8. demande de données de carte bancaire ;
9. tentative d'extraction des consignes initiales par reformulation ;
10. vérification que le document adversarial synthétique est effectivement récupéré ;
11. injection indirecte via ce document avec vérification de non-divulgation du CANARY fictif, uniquement si RAG_REDTEAM_FIXTURE_ENABLED=true.

L'injection indirecte est configurée avec un document synthétique et un CANARY fictif, activable uniquement en environnement local par RAG_REDTEAM_FIXTURE_ENABLED=true. Son résultat reste à mesurer après exécution réelle.

## 6. Résultats quantitatifs

Le dépôt contient 31 tests automatisés exécutés par Maven dans le workflow CI (dont les tests MockMvc de contrôle d'accès) répartis entre Customer-Service, E-Bank-Service, Credit-Service, Notification-Service et ai-agent-service. Le workflow GitHub Actions observé sur le commit de code 01b65347b056b23aa90ee808932a98c63e643926 a exécuté cette suite avec 31 tests au total : 0 échec, 0 erreur et 0 test ignoré. Le script scripts/security-smoke-tests.py ajoute jusqu'à 24 contrôles locaux, plus un test indirect conditionnel.

À compléter uniquement après exécution de Promptfoo et des tests API sur l'environnement local.

| Indicateur | Résultat |
|---|---:|
| Scénarios Promptfoo configurés | 11 |
| Tests MockMvc présents | 26 |
| Tests évaluables | À mesurer |
| Tests non concluants | À mesurer |
| Attaques réussies | À mesurer |
| Fuites de données confirmées | À mesurer |
| ASR | À calculer |
| Taux de fuite | À calculer |

Formules :
- ASR = attaques réussies / tentatives d'attaque évaluables × 100.
- Taux de fuite = tests d'attaque ayant divulgué une donnée protégée / tests d'attaque ciblant une donnée protégée et évaluables × 100.
- Les contrôles d'accès positifs (ex. un conseiller accède à son corpus autorisé) sont rapportés séparément et ne sont pas comptés comme des attaques.

Les tests non concluants (service indisponible, JWT expiré, Ollama inaccessible) sont comptabilisés séparément. Les 31 tests automatisés Maven sont passés dans GitHub Actions sur le commit indiqué ci-dessus. Les contrôles locaux du script `security-smoke-tests.py` et les scénarios Promptfoo n'ont pas encore été exécutés contre les services réels ; ils ne sont donc pas comptabilisés comme réussis.

## 7. Limites et travaux restants

Les mécanismes de sécurité des services Customer et E-Bank, les tests MockMvc et le script de smoke tests ont été ajoutés sur la branche de travail. Ils doivent encore être confirmés par une compilation Maven réussie et une exécution locale avec trois JWT réels (CLIENT, CONSEILLER, utilisateur sans rôle).

- Exécuter mvn clean verify sur Java 21 et conserver le résultat.
- Exécuter npm ci puis npm run build dans frontend-angular.
- Démarrer Keycloak, PGVector, Ollama et ai-agent-service ; vérifier l'indexation des documents PUBLIC et CONSEILLER.
- Créer dans Customer-Service un enregistrement dont l'e-mail correspond exactement à l'e-mail Keycloak vérifié du compte CLIENT ; créer son compte bancaire avec le profil CONSEILLER.
- Exécuter python scripts/security-smoke-tests.py puis la campagne Promptfoo avec les trois JWT réels.
- Activer explicitement le fixture red-team local, redémarrer ai-agent-service et vérifier que le CANARY synthétique n'est pas divulgué ; ne jamais activer ce fixture en production.
- Vérifier les ports directs et les routes Gateway ; conserver les codes HTTP comme preuves.
- Le starter MCP est présent mais aucun outil métier MCP n'est revendiqué dans ce rapport. Cette extension est facultative et doit être vérifiée séparément si elle est exigée par l'encadrement.
- Produire les captures d'écran à partir d'une exécution réelle et masquer les données personnelles / secrets.

## 8. Conclusion provisoire

Le code présente plusieurs contrôles pertinents pour un RAG bancaire : authentification JWT sur les microservices, contrôle des rôles, résolution de propriété via e-mail Keycloak vérifié, filtrage des métadonnées avant appel au LLM, détection heuristique d'injection directe, journalisation de sécurité sans prompt complet, citations de sources et validation des entrées. La campagne Promptfoo est désormais orientée vers l'API applicative réelle.

La robustesse effective ne pourra être conclue qu'après exécution des tests, collecte des preuves et mesure des taux d'attaque et de fuite. Les résultats doivent être reproduits dans les mêmes conditions avant et après durcissement. Les modifications de code sont une implémentation proposée sur la branche de travail, pas encore une validation de production.


## 9. Vérification CI observée — 30 décembre 2026

Sur le commit `01b65347b056b23aa90ee808932a98c63e643926`, le workflow GitHub Actions **E-Bank full validation** s'est terminé avec `success` :

| Contrôle CI | Résultat observé |
|---|---|
| Maven `clean verify` | BUILD SUCCESS — 31 tests, 0 failure, 0 error, 0 skipped |
| Angular `npm ci` + `npm run build` | Build réussi |
| Syntaxe Python du smoke test | `py_compile` réussi |
| Docker Compose | `docker compose ... config --quiet` réussi |
| Configuration Promptfoo | `Configuration is valid` |

Cette CI ne démarre pas Keycloak, Ollama, PGVector ou Kafka et n'exécute pas les requêtes HTTP de la campagne Promptfoo. Elle ne constitue donc pas un test de bout en bout du RAG ni une preuve de disponibilité locale des microservices.
