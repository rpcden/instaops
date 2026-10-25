# Credential vault

Sensitive values are encrypted with AES-256-GCM from Node.js `node:crypto`. The app does not implement its own cipher, mode, or MAC. Authenticator codes are produced by the `otpauth` package, which implements RFC 6238.

## What is encrypted

- Instagram password
- Authenticator secret
- Manually entered six-digit code, when no secret is available to generate one
- Optional recovery information

These values are not written to `instagram_accounts`, the activity log, application logs, or form-action return values. A reveal response is sent once, with `Cache-Control: no-store`, and the screen clears it after 30 seconds.

## Payload

Each stored value is base64 with this layout:

- 1 byte version, currently `1`
- 2 byte key version
- 12 byte random nonce
- 16 byte GCM authentication tag
- ciphertext

The additional authenticated data is `v1|{accountId}|{field}|{keyVersion}`. A payload copied onto another account or another field fails authentication. The database check only requires the payload to be long enough to hold a header. It cannot see the plaintext.

## Keys

`CREDENTIAL_VAULT_KEY` is a base64-encoded 32-byte key. `CREDENTIAL_VAULT_KEY_VERSION` is an integer from 1 to 65535. Older keys live in `CREDENTIAL_VAULT_PREVIOUS_KEYS` as a JSON object of version to base64 key.

The key is not stored in Postgres, in source control, or in a `NEXT_PUBLIC` variable. Losing the current key and every previous key makes the ciphertext unrecoverable. That is intentional. There is no escrow column.

Keep at least one copy of each key version in a password manager or a key-management service, separate from the database backup. A database backup without the key is not a credential backup.

## Rotation

1. Generate a new 32-byte key.
2. Move the current key into `CREDENTIAL_VAULT_PREVIOUS_KEYS` under its current version.
3. Set `CREDENTIAL_VAULT_KEY` to the new key and increase `CREDENTIAL_VAULT_KEY_VERSION`.
4. Deploy those environment variables.
5. Back up the database.
6. Run `ROTATE_CONFIRM=yes npm exec tsx --env-file=.env.local scripts/rotate-vault-key.ts`.

The script decrypts each remaining older payload with the previous key and writes a new payload under the current key. Each payload carries its own version, so a crash can be resumed. Do not remove a previous key until every row's `key_version` equals the current version.

## Access control

View and copy require an explicit grant. Employees do not receive it by default. Managers need `can_view_credentials` and the account must be inside their scope. Writes require an admin, or a manager with both edit and credential grants. Reveals are limited to 20 view or copy events per person per minute and are recorded in `credential_access_log`.

Database triggers reject a user changing their own role or permission rows. The signup trigger always creates an employee and never trusts a role sent by the client.

## Threat notes

- The service-role key bypasses RLS. It stays on the server, and vault calls check permissions before using it.
- Browser access to the vault table is revoked. RLS is enabled and no signed-in policy exists.
- Exports are CSV of inventory fields only. Cells that start with `=`, `+`, `-`, or `@` are prefixed so a spreadsheet does not treat them as formulas.
- Search text is limited to letters, numbers, spaces, periods, underscores, and hyphens before it is placed in a filter.
