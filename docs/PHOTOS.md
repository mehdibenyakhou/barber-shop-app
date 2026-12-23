# Photographies

Les photos du site sont des **images d'illustration** : elles ne montrent ni le salon ni ses barbiers. Elles servent en attendant les vraies.

Elles viennent d'Unsplash, sous [licence Unsplash](https://unsplash.com/license) : usage commercial gratuit, sans autorisation ni mention obligatoire. La licence couvre la photo, pas les personnes qu'on y voit : ne jamais les présenter comme des clients ou des employés du salon.

| Fichier | Où elle apparaît | Auteur | Source |
| --- | --- | --- | --- |
| `hero.jpg` | Accueil, en grand | [Mitchell Orr](https://unsplash.com/@mitchorr) | [Unsplash](https://unsplash.com/photos/a-man-getting-his-hair-cut-by-a-barber-iDbTDUzQTxY) |
| `cut.jpg` | Coupe, ambiance | [Jonathan Cooper](https://unsplash.com/@theshuttervision) | [Unsplash](https://unsplash.com/photos/person-holding-white-and-gold-hair-comb-sS3qRFsKZlg) |
| `fade.jpg` | Dégradé, ambiance | [Hai Phung](https://unsplash.com/@itspminhai) | [Unsplash](https://unsplash.com/photos/person-using-white-hair-clipper-m4Pd_e-4zKs) |
| `beard.jpg` | Barbe, ambiance | [César Badilla Miranda](https://unsplash.com/@xbmpro) | [Unsplash](https://unsplash.com/photos/a-man-getting-his-hair-cut-at-a-barber-shop-t34TLxxmwws) |
| `shave.jpg` | Rasage, ambiance, connexion | [Allef Vinicius](https://unsplash.com/@seteph) | [Unsplash](https://unsplash.com/photos/man-sitting-on-barbers-chair-IvQeAVeJULw) |
| `kids.jpg` | Coupe enfant | [Agustin Fernandez](https://unsplash.com/@agustinfernandez) | [Unsplash](https://unsplash.com/photos/man-in-black-and-white-shirt-Sb5TuW7Nr1o) |
| `care.jpg` | Soin, « Pourquoi nous choisir » | [Redd Francisco](https://unsplash.com/@reddfrancisco) | [Unsplash](https://unsplash.com/photos/a-man-laying-down-with-steam-coming-out-of-his-face-e356aUPBLsM) |
| `interior.jpg` | Ambiance | [Nathon Oski](https://unsplash.com/@onatecan) | [Unsplash](https://unsplash.com/photos/black-leather-barber-chair-near-brown-brick-wall-EW_rqoSdDes) |
| `tools.jpg` | Ambiance, bandeau du bas de l'accueil | [dwi rina](https://unsplash.com/@dwireena) | [Unsplash](https://unsplash.com/photos/black-framed-eyeglasses-beside-black-pen-sjjvyTFsnW8) |
| `chair.jpg` | Coupe + barbe | [Chris Knight](https://unsplash.com/@chrisknight) | [Unsplash](https://unsplash.com/photos/brown-barbers-chair-_H1XXY96pqw) |

`hero.jpg` a été recadrée, élargie vers la gauche avec du noir, et le logo d'un autre salon a été effacé du tee-shirt.

## Mettre les photos du salon

1. Préparer une photo en largeur (3:2), au moins 1600 px de large, 2600 px pour `hero.jpg`. Le sujet de `hero.jpg` se place à droite : le texte est à gauche.
2. Remplacer le fichier dans [`src/assets/photos/`](../src/assets/photos) en gardant son nom. Next.js crée seul les tailles et les formats légers.
3. Quand toutes les photos de la section « Ambiance » sont celles du salon, retirer la mention « Photos d'illustration » (`photoNote` dans les trois fichiers de textes).

## Portraits des barbiers

Un barbier sans portrait affiche son initiale. Pour en ajouter un, déposer la photo (format 4:5) dans `src/assets/photos/`, l'importer dans [`src/features/home/photos.ts`](../src/features/home/photos.ts) et l'associer à l'identifiant du barbier dans `barberPortraits`.
