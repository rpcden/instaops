import { createClient } from "@supabase/supabase-js";
import { parseKeyRing, readPayloadVersion, reencryptField } from "../src/lib/vault/crypto";

if (process.env.ROTATE_CONFIRM !== "yes") {
  console.error("Set ROTATE_CONFIRM=yes after backing up the current key and the database.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Supabase admin environment variables are required.");
  process.exit(1);
}

const ring = parseKeyRing({
  currentKey: process.env.CREDENTIAL_VAULT_KEY,
  currentVersion: process.env.CREDENTIAL_VAULT_KEY_VERSION,
  previous: process.env.CREDENTIAL_VAULT_PREVIOUS_KEYS,
});

const fields = [
  ["password", "password_ciphertext"],
  ["totp_secret", "totp_secret_ciphertext"],
  ["totp_code", "totp_code_ciphertext"],
  ["recovery", "recovery_ciphertext"],
] as const;

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const rows = await admin
  .from("credential_vault")
  .select("account_id, password_ciphertext, totp_secret_ciphertext, totp_code_ciphertext, recovery_ciphertext");

if (rows.error) {
  console.error("The vault could not be read.");
  process.exit(1);
}

let rotated = 0;
for (const row of rows.data ?? []) {
  const accountId = String(row.account_id);
  const patch: Record<string, string | number> = {};
  for (const [field, column] of fields) {
    const payload = row[column];
    if (typeof payload !== "string" || payload.length === 0) continue;
    if (readPayloadVersion(payload) === ring.current.version) continue;
    patch[column] = reencryptField(payload, ring, accountId, field);
  }
  if (Object.keys(patch).length === 0) continue;
  patch.key_version = ring.current.version;
  const saved = await admin.from("credential_vault").update(patch).eq("account_id", accountId);
  if (saved.error) {
    console.error(`Stopped while rotating account ${accountId}. Earlier accounts were updated.`);
    process.exit(1);
  }
  rotated += 1;
  console.log(`Rotated ${accountId}`);
}

console.log(`Finished. Rows updated: ${rotated}.`);
