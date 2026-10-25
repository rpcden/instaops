# Architecture

InstaOps Manager is a server-rendered internal app. The browser talks to Next.js. Next.js talks to Supabase with the signed-in user's cookies for reads, and with the service role only after an explicit permission check for writes and for the credential vault.

## Request path

1. `src/proxy.ts` refreshes the Supabase session and sends anonymous users to `/login`.
2. The authenticated layout loads the profile, role, and permission rows through the user-scoped Supabase client.
3. Row Level Security restricts which accounts, notes, and people that client can read.
4. Mutations go through server actions. Those actions call pure permission functions in `src/lib/authz/permissions.ts`, then use the service-role client.
5. Credential reads and writes never use the user-scoped client. `credential_vault` has no policies for signed-in users. The service-role client reads ciphertext only after `canViewCredentials` or `canWriteCredentials` passes, then decrypts it in the Node process.

## Modules

- `src/lib/authz` decides who can do what. It has no database access and is covered by unit tests.
- `src/lib/accounts` validates inventory changes and writes the activity log. Secret field names are rejected by that log.
- `src/lib/vault` encrypts and decrypts. The UI receives plaintext only from `POST /api/credentials/[accountId]`, one field at a time, with `Cache-Control: no-store`.
- `src/lib/users` invites people and edits roles. Database triggers block a user from changing their own role or permission rows.
- `supabase/migrations` is the schema source. Change it by adding a new migration, not by editing a migration that has already been applied.

## Why reads and writes use different keys

The publishable Supabase key is visible in the browser. RLS is the backstop for inventory reads. The service-role key and the vault key are read only on the server. Giving the browser either key would bypass the permission model.

The service-role client is created in `src/lib/supabase/admin.ts` and imported only from server modules. A startup check rejects a `NEXT_PUBLIC` name for the service role or the vault key.

## Data model

- `profiles`, `manager_permissions`, `employee_permissions`, and `manager_scope_employees` hold access.
- `instagram_accounts` holds inventory. Archive sets `archived_at` instead of deleting the row.
- `account_notes` and `activity_log` are append-only history. The activity log cannot store password, authenticator, code, or recovery fields.
- `credential_vault` stores base64 AES-256-GCM payloads.
- `credential_access_log` records who revealed, copied, updated, or cleared a field. It does not record the value.

New auth users become inactive employees unless they were invited. The signup trigger ignores any role supplied by the client. The bootstrap script is the only path that creates the first admin, and it stops once an admin exists.

## Manager scope

- `all_accounts`: every account, including unassigned accounts.
- `assigned_accounts`: accounts whose assignee is the manager.
- `selected_employees`: accounts assigned to the employees an admin selected.

An employee sees only accounts assigned to them that are not archived. Credential, status, and note permissions for an employee default to off.

## Deployment

Deploy the Next.js app to Vercel. Do not enable static export. Server Actions, the session proxy, and the vault all require the Node server. Set `Cache-Control: no-store` behavior by keeping authenticated pages dynamic. `cacheComponents` is off so a missed cache boundary cannot reuse one operator's data for another.

## Capacitor

Capacitor can wrap this app later, and the native projects are intentionally absent.

The current product needs a live Next.js server. Capacitor's packaged `webDir` is a static WebView. `output: 'export'` would remove Server Actions, route handlers, and the process that holds the vault key. The Capacitor security guidance also says secrets must not be compiled into the mobile binary.

The viable later setup is a Capacitor shell whose `server.url` points at the Vercel HTTPS origin, with cleartext disabled. The WebView then loads the same authenticated site. Session cookies stay on that origin. The vault key stays on the server.

No current feature needs a native API. There is no camera, push, or device keystore requirement, and there is no Instagram SDK. If a mobile sign-in redirect is added later, use universal links or app links with PKCE. Do not put session tokens in a custom URL scheme. A biometric lock, if added, can gate the app locally. It must not become the storage location for the vault key.

## What this app does not do

It does not sign in to Instagram, read Instagram data automatically, or change advertising settings. Profile URLs are addresses stored for operators.
