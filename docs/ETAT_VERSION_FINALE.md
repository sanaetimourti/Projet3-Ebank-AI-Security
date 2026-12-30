# État de la version consolidée

Date de préparation : 26 décembre 2026

## Ajouts intégrés dans le code
- Validation JWT Keycloak dans `ai-agent-service`.
- Mapping des rôles `realm_access.roles` vers `ROLE_CLIENT` / `ROLE_CONSEILLER`.
- Endpoint de chat réservé à ces deux rôles.
- Recherche PGVector filtrée côté serveur : CLIENT voit uniquement `PUBLIC`; CONSEILLER voit `PUBLIC` et `CONSEILLER`.
- Protection de base contre les instructions malveillantes dans le contenu RAG via le prompt système.
- Indexation des documents depuis le classpath.
- Embeddings Ollama `nomic-embed-text` et PGVector 768 dimensions.
- Notifications IA réservées au rôle CONSEILLER.
- Retrait des anciens outils MCP bancaires qui acceptaient un identifiant client arbitraire sans contrôle de propriété.

## Éléments présents dans le dépôt mais à valider
- Import Keycloak et comptes de démonstration.
- PostgreSQL/PGVector, Kafka, services de crédit et de notification via Docker Compose.
- Tests unitaires existants dans les modules métier.
- Captures d'écran historiques dans `docs/screenshots/`.

## Non certifiés dans cette livraison
- Compilation Maven de cette copie : non exécutée ici, car le wrapper n'a pas pu télécharger Maven depuis Maven Central dans l'environnement de préparation.
- Démarrage complet de tous les conteneurs et microservices.
- Tests réels avec deux JWT Keycloak et preuve HTTP 401/403.
- Campagne Promptfoo : configuration fournie, mais résultats non exécutés.
- Tests d'intrusion indépendants, audit de sécurité externe et tests de charge.

## Important
Cette livraison est une version académique de démonstration, pas une application bancaire de production. Ne pas utiliser de vraies données bancaires. Remplacer les mots de passe de démonstration, externaliser les secrets et compléter les contrôles d'accès des services Customer/E-Bank avant toute exposition réseau.
