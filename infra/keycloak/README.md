# Configuration Keycloak pour la démonstration

Le realm ebank déclare trois comptes de démonstration :
- client.demo : rôle CLIENT, e-mail client.demo@example.test ;
- conseiller.demo : rôle CONSEILLER, e-mail conseiller.demo@example.test ;
- no-role.demo : aucun rôle métier, utilisé pour vérifier le refus 403.

Les mots de passe ne sont volontairement pas stockés dans le dépôt. Après l'import du realm :
1. Ouvrir la console d'administration Keycloak sur http://localhost:8080.
2. Sélectionner le realm ebank puis Users.
3. Ouvrir chaque compte de démonstration et définir un mot de passe de test dans Credentials.
4. S'assurer que l'adresse e-mail du client est marquée Email verified.
5. Ne pas réutiliser de mot de passe personnel ni publier les identifiants de démonstration.

Le client CLIENT doit avoir un enregistrement Customer-Service dont l'e-mail est identique à son e-mail Keycloak vérifié. L'application associe l'identité au profil par cette adresse e-mail, pas par un customerId fourni par le navigateur.

## Démarrage du conteneur Keycloak

Le mot de passe du compte bootstrap est injecté depuis la session PowerShell :

    $env:KEYCLOAK_ADMIN_USER = "admin"
    $env:KEYCLOAK_ADMIN_PASSWORD = "<mot-de-passe-local-fort>"
    docker compose -f docker-compose.credit.yml up -d keycloak

Ne jamais committer le mot de passe ni l'ajouter à une capture. Ce Keycloak en mode start-dev est destiné à une démonstration locale, pas à un déploiement public.
