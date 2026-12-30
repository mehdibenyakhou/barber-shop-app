# Confirmation des numéros de téléphone

Tout le monde peut créer un compte avec le numéro de quelqu'un d'autre. Tant que le numéro n'est pas
confirmé, le compte peut réserver en ligne, mais il ne voit ni les tampons ni les rendez-vous pris par
téléphone pour ce numéro. La règle est appliquée dans la base de données, pas seulement à l'écran.

## Au salon (gratuit, rien à installer)

Sur la fiche du client, l'admin ou un barbier appelle le numéro affiché. Si le téléphone du client sonne,
il touche « Confirmer le numéro ». L'écran d'encaissement rappelle quand un numéro reste à confirmer.
Une erreur s'annule sur la même fiche.

## Par SMS, avec le téléphone Android du salon (facultatif)

Le code part d'un téléphone Android du salon, avec sa carte SIM, grâce à l'application gratuite
[SMS Gateway for Android](https://sms-gate.app/). Pas de carte bancaire : chaque SMS est décompté du
forfait de cette SIM. Le bouton « Recevoir un code par SMS » apparaît quand `SMS_GATEWAY_USERNAME` et
`SMS_GATEWAY_PASSWORD` existent dans Vercel, après un nouveau déploiement.

### Mise en place

1. Prendre un téléphone Android (version 5 ou plus) avec une SIM algérienne et un forfait qui comprend des
   SMS vers tous les réseaux. Il reste au salon, branché, allumé et connecté à Internet.
2. Y installer l'application depuis sa [page officielle](https://github.com/capcom6/android-sms-gateway/releases)
   (fichier APK) et accepter l'autorisation d'envoyer des SMS. Refuser celle de lire les SMS : elle ne sert pas ici.
3. Dans l'application, activer **Cloud Server**, puis toucher **Start Service**. Un nom d'utilisateur et un
   mot de passe s'affichent dans la partie *Cloud Server*
   ([mode d'emploi](https://github.com/capcom6/android-sms-gateway#cloud-server)).
4. Dans les réglages d'Android, exclure l'application de l'économie de batterie, sinon Android peut l'arrêter.
5. Dans Vercel, ajouter `SMS_GATEWAY_USERNAME` et `SMS_GATEWAY_PASSWORD` (type *Sensitive*), puis redéployer.
   Ne jamais les mettre dans une conversation ni dans le dépôt : ils permettent d'envoyer des SMS avec cette SIM.
6. Créer un compte client avec un vrai numéro et demander un code.

### Limites appliquées par l'application

- 20 SMS par 24 heures pour tout le salon, pour protéger le forfait et la SIM ; 3 par compte ; 1 par minute.
- Un code est valable 10 minutes et 5 essais. La base de données n'en garde qu'une empreinte.
- Sur Vercel, BotID refuse les robots avant l'envoi.

### Si le SMS n'arrive pas

- Téléphone hors ligne depuis plus de 2 heures : l'envoi est refusé et le client est renvoyé vers le salon.
  Le journal de Vercel affiche `SMS not sent:` avec la raison.
- Hors ligne depuis moins longtemps, ou forfait épuisé : l'écran annonce l'envoi, mais rien n'arrive.
  Vérifier le téléphone ; la confirmation au salon marche toujours.

## Limites connues

- Un compte créé avec le numéro d'un autre garde ce numéro : son vrai propriétaire ne peut pas s'inscrire
  avec. Aucun écran ne permet encore de le libérer.
- Le numéro du client et le texte du SMS passent par le serveur de SMS Gateway. La page Confidentialité le dit.
