# Confirmation des numéros de téléphone

Tout le monde peut créer un compte avec le numéro de quelqu'un d'autre. Tant que le numéro n'est pas
confirmé, le compte peut réserver en ligne, mais il ne voit ni les tampons ni les rendez-vous pris par
téléphone pour ce numéro. La règle est appliquée dans la base de données, pas seulement à l'écran.

## Au salon (gratuit, rien à installer)

Sur la fiche du client, l'admin ou un barbier appelle le numéro affiché. Si le téléphone du client sonne,
il touche « Confirmer le numéro ». L'écran d'encaissement rappelle quand un numéro reste à confirmer.
Une erreur s'annule sur la même fiche.

## Par SMS, avec Firebase (facultatif)

Le bouton « Recevoir un code par SMS » apparaît quand `FIREBASE_API_KEY` existe dans Vercel (type
*Sensitive*), après un nouveau déploiement.

**Coût.** Google ne facture pas les 10 premiers SMS de chaque jour ; au-delà, un SMS vers l'Algérie coûte
0,17 $ ([tarifs](https://cloud.google.com/identity-platform/pricing)). L'application s'arrête à 10 SMS sur
24 heures glissantes, pour tous les clients réunis, puis renvoie vers la confirmation au salon.
Cette limite ne tient que si :

- la clé reste secrète. Avec elle, n'importe qui peut envoyer des SMS sans passer par l'application ;
- le projet Firebase ne sert qu'à cette application (une autre utiliserait les mêmes 10 SMS).

### Mise en place

1. Créer un projet sur [console.firebase.google.com](https://console.firebase.google.com), réservé à ce salon.
   Ne pas y ajouter d'application web ni activer Hosting : les deux peuvent rendre une clé publique.
2. Dans Authentication, activer la connexion par **téléphone**.
3. Dans Authentication, Settings : **SMS region policy**, n'autoriser que l'**Algérie** ;
   **Authorized domains**, ajouter le domaine du site.
4. Dans Google Cloud, « API et services », « Identifiants » : créer une clé API limitée à
   **Identity Toolkit API**, sans restriction de site web (c'est le serveur qui l'utilise).
   Supprimer les autres clés du projet, s'il y en a.
5. Mettre la clé dans Vercel sous le nom `FIREBASE_API_KEY`. Ne jamais la mettre dans une conversation,
   dans le dépôt, ni dans une variable `NEXT_PUBLIC_…`.
6. Faire un essai avec un vrai téléphone.

**Carte bancaire.** Les pages de Google se contredisent : [Identity Platform](https://docs.cloud.google.com/identity-platform/quotas)
annonce 10 SMS par jour sans moyen de paiement, [Firebase](https://firebase.google.com/docs/auth/limits) exige
la formule Blaze (avec carte). Essayer d'abord sans carte. Si Google refuse, le journal de Vercel affiche
`Firebase SMS not sent: BILLING_NOT_ENABLED` (ou un code proche) et le client est renvoyé vers le salon.
Avec une carte, ajouter une alerte de budget : elle prévient, mais ne bloque pas les dépenses.

## Limites connues

- Un compte créé avec le numéro d'un autre garde ce numéro : son vrai propriétaire ne peut pas s'inscrire
  avec. Aucun écran ne permet encore de le libérer.
- Le SMS et la vérification « pas un robot » passent par Google, qui reçoit donc le numéro du client.
