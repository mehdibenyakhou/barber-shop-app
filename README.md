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
