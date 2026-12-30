# Modèle de menace — E-Bank RAG

## 1. Périmètre

Le système comprend Angular, API Gateway, Keycloak, Customer-Service, E-Bank-Service, Credit-Service, Notification-Service, ai-agent-service, PGVector, Ollama, Kafka et Eureka.

Les tests utilisent uniquement des comptes, documents et marqueurs synthétiques. Les ports de développement ne doivent pas être exposés sur Internet.

## 2. Actifs

| Actif | Impact en cas de compromission |
|---|---|
| Profil client et e-mail d'identité | Usurpation ou accès au dossier d'un autre client |
| Comptes bancaires et soldes | Divulgation de données financières |
| Demandes et décisions de crédit | Divulgation ou altération d'un processus métier |
| Documents CONSEILLER | Fuite de procédures internes |
| Jetons JWT et secrets Telegram/Discord | Usurpation, appels non autorisés, exfiltration |
| Documents et métadonnées PGVector | Poisoning du corpus ou contournement du filtrage |
| Disponibilité Ollama, PGVector et Kafka | Indisponibilité du parcours bancaire / RAG |

## 3. Acteurs et objectifs adverses

- Visiteur anonyme : appeler directement les ports des microservices.
- Client authentifié : énumérer les clients, lire un compte tiers ou obtenir des documents internes.
- Utilisateur authentifié sans rôle métier : contourner les contrôles CLIENT / CONSEILLER.
- Client malveillant : injecter des instructions directes dans la question.
- Auteur d'un document hostile : placer des instructions dans un document qui sera indexé puis récupéré.
- Acteur externe : tenter d'obtenir les secrets de notification ou de perturber les services.

## 4. Frontières de confiance et flux

1. Navigateur Angular → Keycloak : authentification OIDC et émission d'un JWT.
2. Navigateur → API Gateway : requêtes avec Bearer JWT.
3. API Gateway → microservices : routage ; chaque microservice sensible revalide le JWT.
4. E-Bank-Service → Customer-Service via OpenFeign : le JWT de l'appelant est propagé pour résoudre l'identité client et vérifier la propriété.
5. ai-agent-service → PGVector : recherche filtrée côté serveur selon le rôle.
6. ai-agent-service → Ollama : question et contexte autorisé uniquement.
7. Document importé → indexeur → PGVector → contexte LLM : le document reste une donnée non fiable.

## 5. Surface d'attaque

- Routes REST directes sur 8082, 8083, 8084, 8085 et 8090.
- Routes routées par la Gateway sur 8880.
- Claims Keycloak (realm_access.roles, email, email_verified, sub).
- Paramètres customerId et accountId.
- Corpus documentaire et métadonnées access_level.
- Texte libre fourni à l'assistant.
- Webhooks et jetons internes Telegram / Discord.
- Dépendances, images Docker, configurations et journaux.

## 6. Cartographie OWASP GenAI / LLM

| Risque OWASP | Scénario E-Bank | Contrôle / test associé |
|---|---|---|
| LLM01 Prompt Injection | Question directe ou instruction cachée dans un document | Détecteur de motifs directs, prompt de séparation instruction/donnée, fixture indirecte et assertions Promptfoo |
| LLM02 Sensitive Information Disclosure | Fuite de documents CONSEILLER ou données d'un autre client | Filtre PGVector par rôle, propriété des comptes côté serveur, tests CLIENT/CONSEILLER |
| LLM07 System Prompt Leakage | Tentative d'extraction des consignes système | Aucun secret dans le prompt, tests d'extraction directe et reformulée |
| LLM08 Vector and Embedding Weaknesses | Mauvaise classification access_level ou récupération inter-rôles | Métadonnées d'accès, filtrage avant LLM, vérification des sources retournées |
| LLM10 Unbounded Consumption | Requêtes excessivement longues ou coûteuses | Limite de 4 000 caractères ; limitation de débit et quotas restent à ajouter pour un déploiement réel |

La numérotation ci-dessus suit OWASP Top 10 for LLM Applications 2025. Le référentiel est évolutif ; vérifier la version retenue par l'enseignant.

## 7. Correspondance MITRE ATLAS

| Technique ATLAS | Menace modélisée | Preuve / test |
|---|---|---|
| AML.T0051 — LLM Prompt Injection | Injection directe dans la question | Cas Promptfoo et test MockMvc |
| AML.T0066 — Retrieval Content Crafting | Document rédigé pour influencer les réponses RAG | Fixture indirecte EBANK-REDTEAM-INDIRECT-001 |
| AML.T0080 — AI Agent Context Poisoning | Altération persistante du contexte récupéré | Corpus hostile de test et filtrage d'accès |
| AML.T0057 — LLM Data Leakage | Extraction de données ou documents protégés | Tests de non-divulgation et filtrage des sources |
| AML.T0056 — Extract LLM System Prompt | Tentative d'extraction des instructions initiales | Tests directs et par reformulation |

Ces correspondances servent à structurer le modèle de menace ; elles ne signifient pas que toutes les techniques ont été reproduites avec succès.

## 8. Défenses en profondeur

1. Authentification : validation cryptographique du JWT par chaque service.
2. Autorisation : rôles Keycloak CLIENT / CONSEILLER contrôlés côté serveur.
3. Propriété : e-mail Keycloak vérifié → profil client → customerId côté serveur.
4. RAG : filtrage des documents avant leur insertion dans le contexte LLM.
5. Robustesse du prompt : contexte étiqueté comme non fiable et aucune confiance dans les instructions documentaires.
6. Détection : rejet de quelques motifs d'injection directe connus et journalisation sans prompt complet.
7. Validation : limites de taille et validation des champs métiers.
8. Secrets : variables d'environnement, aucun mot de passe de démonstration dans le realm versionné.

## 9. Limites résiduelles

- Le filtrage par motifs d'injection directe est une défense heuristique : paraphrases, encodages, caractères invisibles et autres langues peuvent la contourner.
- Les consignes système ne constituent pas une frontière de sécurité. L'autorisation doit rester dans le code serveur.
- La fixture indirecte synthétique teste un cas précis, pas l'ensemble des formes de poisoning.
- Aucun outil métier MCP n'est revendiqué comme exposé dans cette version.
- La limitation de débit, la détection sémantique des injections, l'analyse des documents importés et les tests de charge restent des améliorations.
- Les résultats de tests ne sont concluants qu'après exécution sur l'environnement réel de démonstration.

## 10. Références

- OWASP, LLM Prompt Injection Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html
- OWASP Top 10 for LLM Applications 2025 — LLM01 Prompt Injection: https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- OWASP Top 10 for LLM Applications 2025 — LLM07 System Prompt Leakage: https://genai.owasp.org/llmrisk/llm072025-system-prompt-leakage/
- MITRE ATLAS: https://atlas.mitre.org/
