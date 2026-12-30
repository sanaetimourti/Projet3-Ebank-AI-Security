# État de la version de travail — 30 décembre 2026

## Modifications proposées sur la branche de travail

- Validation JWT Keycloak dans Customer-Service et E-Bank-Service, y compris en accès direct.
- Mapping des rôles realm_access.roles vers ROLE_CLIENT / ROLE_CONSEILLER.
- Customer-Service : endpoint /api/customers/me limité au CLIENT et basé sur l'e-mail Keycloak vérifié ; opérations d'administration réservées au CONSEILLER ; e-mail unique et non modifiable par l'endpoint standard.
- E-Bank-Service : propagation du JWT via OpenFeign, contrôle de propriété des comptes par customerId résolu côté serveur ; création / suppression réservées au CONSEILLER.
- API RAG réservée aux rôles CLIENT et CONSEILLER, filtrage PGVector côté serveur, retour des sources documentaires et journalisation sans prompt complet.
- Détection et rejet de motifs d'injection directe ; document synthétique d'injection indirecte activable uniquement en test local.
- Interface Angular avec thème bleu ciel / blanc, portail client / conseiller et assistant RAG affichant les sources autorisées.
- Configuration Promptfoo connectée à l'endpoint HTTP réel avec JWT provenant de variables d'environnement.
- Tests MockMvc ajoutés pour les contrôles de rôles, l'accès aux comptes et l'API RAG / notifications.
- Script de smoke tests local pour les ports directs et la séparation des sources RAG.
- Nettoyage des logs et sauvegardes locales versionnés ; ajout de règles .gitignore.
- Suppression des mots de passe Keycloak de démonstration du fichier realm importé ; les mots de passe doivent être définis localement dans la console Keycloak.

## Vérifications à exécuter avant validation finale

- Workflow GitHub Actions Maven et Angular sur le dernier commit de la branche.
- Compilation Maven complète : mvn clean verify.
- Build Angular : npm ci puis npm run build.
- Tests locaux avec trois JWT réels : CLIENT, CONSEILLER et utilisateur sans rôle.
- Vérification de l'e-mail Keycloak vérifié correspondant à l'enregistrement Customer-Service.
- Tests d'accès directs Customer-Service / E-Bank-Service, et tests via API Gateway.
- Campagne Promptfoo avec Ollama et PGVector disponibles.
- Test indirect avec le fixture RAG activé uniquement en local.
- Captures d'écran nouvelles, datées et masquant les données sensibles.

## Éléments non revendiqués comme validés

- Aucun résultat Maven / Angular / Promptfoo n'est déclaré réussi tant qu'il n'est pas observé sur le commit courant.
- Aucun taux ASR, taux de fuite ou résultat de test d'intrusion n'est inventé.
- Les captures historiques de docs/screenshots ne prouvent pas les nouveaux parcours Angular ni les contrôles d'accès ajoutés.
- Le starter MCP est présent, mais aucun outil métier MCP n'est revendiqué dans cette version.
- Kafka, notifications externes, Telegram et Discord doivent faire l'objet de tests de bout en bout sur l'environnement local.

## Important

Cette version reste un projet académique de démonstration, pas une application bancaire de production. Utiliser exclusivement des comptes et données fictifs, garder les secrets hors du dépôt et ne pas exposer les ports de développement sur un réseau public.


## Résultats CI observés — 30 décembre 2026

Sur le commit `01b65347b056b23aa90ee808932a98c63e643926`, le workflow GitHub Actions `E-Bank full validation` est terminé avec succès : Maven `clean verify` (31 tests, 0 échec, 0 erreur), build Angular réussi, syntaxe Python validée, configuration Docker Compose valide et configuration Promptfoo valide. Ces vérifications CI ne démarrent pas les services locaux et n'exécutent pas la campagne Promptfoo contre Ollama/PGVector. Les tests locaux de bout en bout restent à exécuter.
