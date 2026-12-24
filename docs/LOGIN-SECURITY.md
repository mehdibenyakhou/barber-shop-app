# Login limits and robots

- **Wrong passwords**: 8 per account and 30 in total for one visitor in 15 minutes. **New accounts**: 10 per visitor in one hour. The numbers are in `src/features/auth/attempts.ts`. A good login is not counted. The database keeps keyed hashes for about a day, never an address, an e-mail or a phone number (`private.auth_attempts`).
- **Human check at sign-up**: Vercel BotID, free level, invisible, no key. It is on in every build made by Vercel and absent elsewhere. If Vercel does not answer, the sign-up goes on: the limit per visitor still applies.
- **Forgotten password**: the owner opens the client's file (Staff > Clients) and chooses a new password. Barbers do not see this.

## One switch in Supabase, after the deploy

The site now creates accounts from its server. Close the public door, so scripts cannot create accounts by calling Supabase directly:

1. Supabase dashboard > the project > **Authentication** > **Sign In / Providers**.
2. Turn off **Allow new users to sign up**, then **Save**.

Only do this once this version is live: the older version needs the switch on. Before going back to an older version, turn it on again. Login, sign-up on the site and Google keep working with the switch off. The local configuration already has it off.
