# Carte de fidélité dans Google Wallet et Apple Wallet

Chaque bouton apparaît sur « Ma carte de fidélité » dès que ses variables sont définies dans Vercel
(Settings, Environment Variables, type *Sensitive*), puis après un nouveau déploiement.
Ne mettez jamais ces clés dans le dépôt ni dans une conversation.

## Google Wallet

| Variable | Valeur |
| --- | --- |
| `GOOGLE_WALLET_ISSUER_ID` | L'Issuer ID de la console Google Pay & Wallet (pas le Merchant ID) |
| `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON` | Tout le contenu du fichier JSON de la clé du compte de service |

1. Dans Google Cloud, sur le projet où l'API Google Wallet est activée : créer un compte de service, puis une clé JSON.
2. Dans la console Google Pay & Wallet, inviter l'adresse e-mail du compte de service comme utilisateur « Développeur ».
3. Tant que l'accès en publication n'est pas accordé, seuls les comptes de test peuvent ajouter la carte.

Après chaque paiement ou récompense, la carte enregistrée chez Google est mise à jour automatiquement.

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
