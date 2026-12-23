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

- Un compte est ouvert par l'identifiant permanent Google (`sub`), jamais par une ressemblance d'e-mail.
  Les e-mails ne sont pas vérifiés à l'inscription : quelqu'un peut avoir créé un compte avec l'adresse d'un autre.
- Première fois, sans compte : le client donne son numéro de téléphone. Google ne crée que des comptes *client*.
- Première fois, avec un compte (client, barbier ou admin) : son mot de passe est demandé une fois, puis Google suffit.
- Si l'adresse Gmail sert déjà au compte d'un inconnu, la personne peut créer son propre compte avec son numéro.
- Quand l'admin change le mot de passe de quelqu'un, son lien Google est retiré. Le nouveau mot de passe est
  demandé à la connexion Google suivante.

## Limites connues

- Un compte créé avec Google n'a pas de mot de passe. L'admin peut lui en donner un depuis l'app s'il s'agit d'un barbier.
- Un client qui a oublié son mot de passe ne peut pas relier Google à son ancien compte : aucun écran ne permet
  encore de changer le mot de passe d'un client.
- Aucun écran ne permet encore de retirer soi-même le lien Google.
- Google refuse les navigateurs intégrés (Instagram, Facebook…) : le bouton y est remplacé par une explication.
- Si le journal de Vercel affiche `token request refused: 401 invalid_client`, le code secret est faux ;
  l'erreur Google `redirect_uri_mismatch` veut dire que l'adresse de l'étape 4 est différente.
