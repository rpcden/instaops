# InstaOps Manager

Internal operations app for Instagram account inventory, employee assignments, status tracking, and an encrypted credential vault. It records information your team enters. It does not connect to Instagram.

## Stack

- Next.js App Router and TypeScript
- Tailwind CSS and a shadcn-style component set in `src/components/ui`
- Supabase Auth and PostgreSQL, with Row Level Security
- Server-side permission checks before every sensitive write
- AES-256-GCM through Node.js `crypto` for the credential vault
- Vercel for the web app

Capacitor is the packaging candidate for Android and iOS, and it is not installed yet. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). A static mobile bundle cannot host the server actions or the vault key.

## Setup

1. Create a Supabase project and disable public sign-ups.
2. Apply `supabase/migrations/20261024120000_init.sql`.
3. Copy `.env.example` to `.env.local`.
4. Generate a vault key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

5. Put that value in `CREDENTIAL_VAULT_KEY`. Do not commit `.env.local`.
6. Install and create the first admin:

```bash
npm install
npm run bootstrap-admin -- admin@example.com "a-long-password" "Ada Admin"
npm run dev
```

7. On Vercel, set the same environment variables. `SUPABASE_SERVICE_ROLE_KEY` and `CREDENTIAL_VAULT_KEY` must remain server-only.

## Scripts

- `npm test` runs the permission, encryption, and validation tests.
- `npm run typecheck` runs the TypeScript compiler.
- `npm run bootstrap-admin` creates the first admin and refuses to run again after one exists.
- `ROTATE_CONFIRM=yes npm exec tsx --env-file=.env.local scripts/rotate-vault-key.ts` re-encrypts vault rows. Read [docs/SECURITY.md](docs/SECURITY.md) first.

## Roles

Admin, Manager, and Employee. Manager and Employee capabilities start denied and are granted per person. Nobody can change their own role or permissions.
