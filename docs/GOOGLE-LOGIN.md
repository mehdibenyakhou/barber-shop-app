# Connexion avec Google

Le bouton « Continuer avec Google » apparaît sur Connexion et Créer un compte dès que les deux variables
existent dans Vercel (environnement *Production*), après un nouveau déploiement.
Il reste caché sur les aperçus : Google ne revient qu'à l'adresse enregistrée.

| Variable | Valeur |
| --- | --- |
| `GOOGLE_AUTH_CLIENT_ID` | L'ID client, qui finit par `.apps.googleusercontent.com` |
| `GOOGLE_AUTH_CLIENT_SECRET` | Le code secret (type *Sensitive*). Jamais dans le dépôt ni dans une conversation |

## Mise en place

1. Créer un projet Google Cloud réservé au salon.
2. [Branding](https://console.cloud.google.com/auth/branding) : nom du salon, e-mail d'assistance, type « Externe ».
   Page d'accueil `https://barber-shop-app-plum.vercel.app`, règles de confidentialité
   `https://barber-shop-app-plum.vercel.app/fr/privacy`.
3. [Audience](https://console.cloud.google.com/auth/audience) : « En production ». En mode test, seuls 100 testeurs déclarés peuvent entrer.
4. [Clients](https://console.cloud.google.com/auth/clients/create) : « Application Web », avec cet URI de redirection exact :
   `https://barber-shop-app-plum.vercel.app/api/auth/google/callback`
5. Coller les deux variables dans Vercel.
6. Appliquer la migration `20261223200000_google_accounts.sql` à la base **avant** de déployer.

Il n'y a rien à activer dans Supabase, et il ne faut pas y activer le fournisseur Google : Supabase
relierait alors tout seul les comptes de même e-mail.

## Règles

- Un clic suffit : Google donne le nom et l'e-mail, aucun numéro de téléphone n'est demandé. Google ne crée que des comptes *client*.
- Un compte déjà relié est ouvert par l'identifiant permanent Google (`sub`), même si l'e-mail change ensuite.
- Première fois, quand un compte utilise déjà cette adresse Gmail (ou Google Workspace) : il s'ouvre sans question.
  - Compte client : son ancien mot de passe est désactivé et ses sessions sont fermées, car les e-mails ne sont
    pas vérifiés à l'inscription et un inconnu a pu créer ce compte. La personne peut choisir un nouveau mot de passe.
  - Compte barbier ou admin : le mot de passe reste, car seul l'admin crée ces comptes.
- Première fois avec une adresse que Google n'héberge pas (Yahoo, Outlook…) et déjà utilisée ici : le mot de passe
  du compte est demandé une fois. Google a vérifié cette adresse un jour, mais ne garantit pas à qui elle est aujourd'hui.
- Quand l'admin change le mot de passe de quelqu'un, son lien Google est retiré.

## Limites connues

- Un compte créé avec Google n'a ni mot de passe ni numéro de téléphone. Le salon peut noter le numéro dans la fiche client.
- Après la désactivation d'un ancien mot de passe, un accès déjà ouvert ailleurs peut encore lire des données par
  l'API pendant une heure au plus, le temps que son jeton expire.
- Un client qui a oublié son mot de passe et dont l'adresse n'est pas chez Google reste bloqué : aucun écran ne permet
  encore de changer le mot de passe d'un client.
- Aucun écran ne permet encore de retirer soi-même le lien Google.
- Google refuse les navigateurs intégrés (Instagram, Facebook…) : le bouton y est remplacé par une explication.
- Si le journal de Vercel affiche `token request refused: 401 invalid_client`, le code secret est faux ;
  l'erreur Google `redirect_uri_mismatch` veut dire que l'adresse de l'étape 4 est différente.
