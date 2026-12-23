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

Le propriétaire les change lui-même dans **Gestion du salon > Photos** : accueil, services, galerie, page de connexion et portraits des barbiers. Un barbier sans portrait affiche son initiale. La mention « Photos d'illustration » disparaît quand les six photos de la galerie sont celles du salon.

- La photo est réduite à 2560 px et convertie en JPEG dans le navigateur, ce qui retire aussi le lieu de prise de vue.
- Le fichier va dans l'espace public `site-photos` de Supabase Storage, dans le dossier du salon. La table `site_photos` dit où il s'affiche.
- Seul le propriétaire peut écrire : la base et le stockage le vérifient (migration `20261223220000_site_photos.sql`).

Pour changer une image par défaut, remplacer le fichier dans [`src/assets/photos/`](../src/assets/photos) en gardant son nom.
