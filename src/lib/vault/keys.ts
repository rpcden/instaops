import "server-only";
import { parseKeyRing, type KeyRing } from "@/lib/vault/crypto";

export function loadKeyRing(): KeyRing {
  if (
    process.env.NEXT_PUBLIC_CREDENTIAL_VAULT_KEY ||
    process.env.NEXT_PUBLIC_CREDENTIAL_VAULT_PREVIOUS_KEYS ||
    process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY
  ) {
    throw new Error("Server secrets must not use NEXT_PUBLIC variables.");
  }

  return parseKeyRing({
    currentKey: process.env.CREDENTIAL_VAULT_KEY,
    currentVersion: process.env.CREDENTIAL_VAULT_KEY_VERSION,
    previous: process.env.CREDENTIAL_VAULT_PREVIOUS_KEYS,
  });
}

export function vaultConfigured(): boolean {
  try {
    loadKeyRing();
    return true;
  } catch {
    return false;
  }
}
