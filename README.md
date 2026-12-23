<div align="center">

<img src="docs/images/home.jpg" alt="Page d'accueil : grande photo de rasage au coupe-chou, titre blanc et bouton doré" width="800" />

# Barber Shop · gestion du salon

**Réservation en ligne, plannings, file d'attente, caisse, stock et notifications.**
Interface noire et dorée, en français, arabe (de droite à gauche) et anglais.

[**Voir le site en ligne →**](https://barber-shop-app-plum.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![Playwright](https://img.shields.io/badge/tests-Vitest%20%2B%20Playwright-2ead33?logo=playwright&logoColor=white)

</div>

---

## Le design

Un salon de nuit : fond noir (`#090909`), titres en Bodoni Moda, filets bronze et photographies. L'or (`#D6A64F`) est réservé à ce qu'on peut choisir ou réserver. L'accueil s'ouvre d'un trait de rasoir en diagonale, puis les sections apparaissent au défilement ; tout s'arrête si l'appareil demande moins d'animations. Les couleurs, les tailles et les composants sont dans [`globals.css`](src/app/globals.css). Les photos sont des images d'illustration, à remplacer par celles du salon : voir [docs/PHOTOS.md](docs/PHOTOS.md).

<div align="center">
<img src="docs/images/book.jpg" alt="Réservation : choix du jour et de l'heure, avec le récapitulatif" width="720" />
<br/><sub>Réservation en 5 étapes : service, barbier, jour, heure, confirmation</sub>
</div>

<table>
  <tr>
    <td width="50%"><img src="docs/images/planning.jpg" alt="Planning des barbiers" /><br/><sub><b>Planning</b> : tous les barbiers côte à côte, vue jour ou semaine</sub></td>
    <td width="50%"><img src="docs/images/caisse.jpg" alt="Encaissement" /><br/><sub><b>Caisse</b> : prestation, produits, pourboire, total en direct</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/file-attente.jpg" alt="File d'attente" /><br/><sub><b>File d'attente</b> : clients sans rendez-vous et attente estimée</sub></td>
    <td><img src="docs/images/produits-stock.jpg" alt="Produits et stock" /><br/><sub><b>Stock</b> : mouvements, seuils d'alerte, jamais sous zéro</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/notifications-barbier.jpg" alt="Notifications" /><br/><sub><b>Notifications en direct</b> : la cloche s'allume dès qu'un client réserve</sub></td>
    <td><img src="docs/images/reglages.jpg" alt="Réglages du salon" /><br/><sub><b>Réglages</b> : devise, fuseau, langue, annulation, rappels</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/home-ar.jpg" alt="Accueil en arabe" /><br/><sub><b>Arabe</b> : toute l'interface de droite à gauche</sub></td>
    <td align="center"><img src="docs/images/home-mobile.jpg" alt="Accueil sur mobile" width="220" /><br/><sub><b>Mobile d'abord</b></sub></td>
  </tr>
</table>

## Fonctionnalités

| Pour qui | Ce qu'on peut faire |
| --- | --- |
| **Clients** | Réserver en 5 étapes (service, barbier, jour, heure, confirmation), voir, déplacer ou annuler ses rendez-vous, recevoir un rappel la veille et le jour même |
| **Barbiers** | Planning du jour ou de la semaine, rendez-vous par téléphone, file d'attente, encaissement, fiches clients et notes |
| **Propriétaire** | Services et prix (y compris par barbier), horaires et congés, produits et stock, textes de l'accueil, réglages du salon, alertes de stock bas |

Connexion par e-mail **ou** numéro de téléphone avec un mot de passe, sans SMS. Les montants sont stockés en centimes entiers, et la devise se choisit dans les réglages (DZD, EUR, MAD, TND, USD…).

## Sécurité

- Chaque table est protégée par des règles **RLS** : un client ne voit que ses rendez-vous, un barbier que son planning.
- Les actions sensibles (réserver, encaisser, ajuster le stock) passent par des fonctions SQL qui vérifient le rôle et refusent les doubles réservations.
- Aucune donnée de carte bancaire n'est saisie ni stockée. Un test le vérifie.
- La CI bloque la fusion si les conseillers de sécurité Supabase signalent un avertissement.

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript strict · Tailwind CSS 4 · next-intl · Supabase (Postgres, Auth, Realtime, pg_cron) · Vercel · Vitest · Playwright

- Spécification : [SPEC.md](SPEC.md)
- Plan d'implémentation : [docs/PLAN.md](docs/PLAN.md)
- Carte de fidélité dans Google Wallet et Apple Wallet : [docs/WALLET.md](docs/WALLET.md)
- Connexion avec Google : [docs/GOOGLE-LOGIN.md](docs/GOOGLE-LOGIN.md)

## Démarrer en local

```bash
npm install               # dépendances (Node 22+)
npm run db:start          # Supabase local avec Docker (migrations + données de démo)
npm run env:local         # écrit .env.local avec les clés locales
npm run dev               # http://localhost:3000
```

Les comptes de démo (propriétaire, barbiers Karim et Yacine, client) sont créés par [`supabase/seed.sql`](supabase/seed.sql).

## Commandes

```bash
npm run lint              # ESLint
npm run typecheck         # types des routes + tsc --noEmit
npm test                  # tests unitaires (Vitest)
npm run test:integration  # règles RLS, réservations, caisse… sur la base locale
npm run test:e2e          # parcours complets dans le navigateur (Playwright), en FR et AR
npm run db:reset          # réapplique migrations + seed
npm run build             # build de production
```

Avant le premier `npm run test:e2e` : `npx playwright install chromium`.

## Intégration continue

Chaque pull request lance le lint, les types, les tests unitaires et le build. Elle démarre aussi un Supabase local pour les conseillers de sécurité, les tests d'intégration et les tests Playwright ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Chaque fusion dans `main` est déployée en production sur Vercel.
