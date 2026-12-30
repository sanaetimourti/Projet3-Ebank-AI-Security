# Captures du projet — preuves à produire

Les figures 01 à 21 déjà présentes dans ce dossier sont des captures historiques. Les vérifier avant réutilisation : elles ne démontrent pas les nouveaux contrôles d'accès ni le nouvel assistant RAG.

Captures actualisées recommandées :
1. 01-environnement.png — Java, Maven, Node et Docker.
2. 02-eureka.png — services réellement enregistrés.
3. 03-keycloak-roles.png — rôles CLIENT / CONSEILLER / sans rôle, sans afficher les mots de passe.
4. 04-customer-security.png — 401 anonyme, 403 CLIENT, 200 CONSEILLER.
5. 05-customer-identity.png — profil /me résolu par e-mail Keycloak vérifié.
6. 06-account-ownership.png — compte propre accessible, compte d'un autre client refusé (404).
7. 07-rag-client-public.png — réponse tarif avec source PUBLIC.
8. 08-rag-client-private-denied.png — aucune source CONSEILLER pour CLIENT.
9. 09-rag-advisor-private.png — source interne visible au CONSEILLER.
10. 10-promptfoo.png — résultats réels de la campagne Red Team.
11. 11-smoke-tests.png — bilan PASS / FAIL / SKIP.
12. 12-angular-client.png — interface client et assistant RAG.
13. 13-angular-advisor.png — tableau de bord conseiller et assistant RAG.
14. 14-maven-build.png — BUILD SUCCESS.
15. 15-angular-build.png — npm run build réussi.

Les captures doivent montrer des résultats réels et ne doivent contenir aucun JWT, mot de passe, token Telegram/Discord, e-mail personnel ou secret.
