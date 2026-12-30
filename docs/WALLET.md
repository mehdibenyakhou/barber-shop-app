# Carte de fidélité dans Google Wallet et Apple Wallet

Chaque bouton apparaît sur « Ma carte de fidélité » dès que ses variables sont définies dans Vercel
(Settings, Environment Variables, type *Sensitive*), puis après un nouveau déploiement.
Ne mettez jamais ces clés dans le dépôt ni dans une conversation.

## Google Wallet

Aucune clé secrète : Google bloque la création de clés de compte de service sur le projet. À la place,
Vercel prouve son identité à Google à chaque demande (*Workload Identity Federation*). Le bouton ne marche
donc que sur le déploiement de production.

| Variable (Production) | Valeur |
| --- | --- |
| `GOOGLE_WALLET_ISSUER_ID` | L'Issuer ID de la console Google Pay & Wallet (pas le Merchant ID) |
| `GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL` | L'adresse du compte de service |
| `GOOGLE_WALLET_IDENTITY_PROVIDER` | `projects/NUMERO/locations/global/workloadIdentityPools/vercel/providers/vercel` |

`NUMERO` est le numéro du projet Google Cloud (pas son ID).

1. Dans Google Cloud, sur le projet où l'API Google Wallet est activée : activer aussi « IAM Service Account
   Credentials API » et « Security Token Service API », puis créer un compte de service sans rôle ni clé.
2. « IAM et administration », « Fédération d'identité de charge de travail » : créer un pool `vercel`, avec un
   fournisseur OpenID Connect `vercel` :
   - émetteur : `https://oidc.vercel.com/EQUIPE` (le nom de l'équipe dans l'adresse Vercel) ;
   - audience autorisée : `https://vercel.com/EQUIPE` ;
   - mappage : `google.subject` = `assertion.sub`.
3. Sur le compte de service, onglet des autorisations, donner le rôle « Créateur de jetons du compte de service »
   (`roles/iam.serviceAccountTokenCreator`) à ce seul principal, donc au seul site en production :
   `principal://iam.googleapis.com/projects/NUMERO/locations/global/workloadIdentityPools/vercel/subject/owner:EQUIPE:project:barber-shop-app:environment:production`
4. Dans la console Google Pay & Wallet, inviter l'adresse du compte de service comme utilisateur « Développeur ».
5. Tant que l'accès en publication n'est pas accordé, seuls les comptes de test peuvent ajouter la carte.

Après chaque paiement ou récompense, la carte enregistrée chez Google est mise à jour automatiquement.

Les tampons dessinés sont une image faite par le site (`/api/wallet/stamps/3-10.png` pour 3 sur 10), que Google
télécharge : elle doit rester publique. Google garde chaque adresse en mémoire, donc un nouveau dessin demande une
nouvelle adresse.

## Apple Wallet

Il faut un compte Apple Developer (payant), un *Pass Type ID* et son certificat.

| Variable | Valeur |
| --- | --- |
| `APPLE_WALLET_PASS_TYPE_ID` | L'identifiant, par exemple `pass.com.exemple.fidelite` |
| `APPLE_WALLET_TEAM_ID` | Le Team ID (10 caractères) |
| `APPLE_WALLET_CERT` | Le certificat du Pass Type ID, au format PEM |
| `APPLE_WALLET_KEY` | Sa clé privée, au format PEM |
| `APPLE_WALLET_KEY_PASSPHRASE` | Le mot de passe de la clé, s'il y en a un |
| `APPLE_WALLET_WWDR_CERT` | Le certificat intermédiaire WWDR d'Apple, au format PEM |

Limite actuelle : la carte Apple ne se met pas à jour toute seule. Le client l'ajoute de nouveau pour voir
ses derniers tampons (elle remplace l'ancienne). La mise à jour automatique demande un service de
notifications Apple, à ajouter quand un compte existera pour le tester.

## Avant l'ouverture au public

Google et Apple imposent leurs propres images de bouton (« Add to Google Wallet », « Add to Apple Wallet »).
Les boutons actuels sont des boutons texte : les remplacer par les images officielles.
