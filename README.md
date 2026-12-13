# Barber Shop — gestion du salon

Application web de gestion de salon de coiffure : réservation en ligne, plannings des barbiers, file d'attente, encaissements, stock et rapports. Interface en français, arabe et anglais.

- Spécification : [SPEC.md](SPEC.md)
- Plan d'implémentation : [docs/PLAN.md](docs/PLAN.md)

## Stack

Next.js (App Router, TypeScript strict) · Tailwind CSS · Supabase (Postgres, Auth, RLS) · Vercel · Vitest · Playwright

## Commandes

```bash
npm install          # dépendances (Node 22+)
npm run dev          # serveur local http://localhost:3000
npm run lint         # ESLint
npm run typecheck    # types des routes + tsc --noEmit
npm test             # tests unitaires et d'intégration (Vitest)
npm run test:e2e     # tests de bout en bout (Playwright, compile l'appli)
npm run build        # build de production
```

Avant le premier `npm run test:e2e` en local : `npx playwright install chromium`.

## Intégration continue

Chaque pull request lance lint, typecheck, tests unitaires, build puis les tests Playwright (`.github/workflows/ci.yml`).

## Base de données locale

Nécessite Docker.

```bash
npm run db:start          # démarre Supabase en local (migrations + données de test)
npm run env:local         # écrit .env.local avec les clés locales
npm run test:integration  # tests des règles de sécurité (RLS) et de la connexion
npm run db:reset          # réapplique migrations + seed
```

Comptes de test (mot de passe `Password123!`) : `owner@salon.test` (propriétaire), `karim@salon.test` et `yacine@salon.test` (barbiers), téléphone `0550000004` (client sans e-mail).

## Connexion

Par e-mail **ou** numéro de téléphone + mot de passe, sans SMS. Un compte créé avec un téléphone seul reçoit une adresse interne `<numéro>@phone.invalid` (jamais affichée, aucun e-mail envoyé). La recherche du compte par téléphone se fait côté serveur avec la clé secrète, jamais depuis le navigateur. Tant qu'il n'y a pas de fournisseur SMS, le propriétaire réinitialise les mots de passe oubliés.
