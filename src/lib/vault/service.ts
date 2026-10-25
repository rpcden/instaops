import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireActor } from "@/lib/auth/session";
import { AuthzError, RateLimitError, ValidationError } from "@/lib/authz/errors";
import {
  assertAllowed,
  canSetInitialCredentials,
  canViewCredentials,
  canWriteCredentials,
} from "@/lib/authz/permissions";
import type { Actor } from "@/lib/authz/types";
import { accountRef, parseAccount, ACCOUNT_COLUMNS } from "@/lib/accounts/model";
import type { VaultField } from "@/lib/domain/constants";
import {
  credentialPasswordSchema,
  manualTotpSchema,
  recoverySchema,
} from "@/lib/domain/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  decryptField,
  encryptField,
  readPayloadVersion,
} from "@/lib/vault/crypto";
import { loadKeyRing } from "@/lib/vault/keys";
import { assertTotpSecret, generateTotp } from "@/lib/vault/totp";
import type { VaultPresence } from "@/lib/vault/types";

const COLUMNS = {
  password: "password_ciphertext",
  totp_secret: "totp_secret_ciphertext",
  totp_code: "totp_code_ciphertext",
  recovery: "recovery_ciphertext",
} as const;

type VaultRow = Partial<Record<(typeof COLUMNS)[VaultField], string | null>> & {
  key_version?: number;
};

const REVEAL_LIMIT = 20;

async function authorizedAccount(accountId: string, actor: Actor) {
  const supabase = await createClient();
  const result = await supabase
    .from("instagram_accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("id", accountId)
    .maybeSingle();
  if (result.error || !result.data) {
    throw new AuthzError("That account is not available.");
  }
  return parseAccount(result.data);
}

function validatePlaintext(field: VaultField, value: string): string {
  if (field === "password") return credentialPasswordSchema.parse(value);
  if (field === "totp_secret") return assertTotpSecret(value);
  if (field === "totp_code") return manualTotpSchema.parse(value);
  return recoverySchema.parse(value);
}

async function audit(
  admin: SupabaseClient,
  entry: { accountId: string; actorId: string; field: VaultField; action: "view" | "copy" | "update" | "clear" },
) {
  const result = await admin.from("credential_access_log").insert({
    account_id: entry.accountId,
    actor_id: entry.actorId,
    field_name: entry.field,
    action: entry.action,
  });
  if (result.error) throw new Error("The credential audit record could not be saved.");
  if (entry.action !== "update" && entry.action !== "clear") return;

  const activity = await admin.from("activity_log").insert({
    account_id: entry.accountId,
    actor_id: entry.actorId,
    action: entry.action === "clear" ? "credentials_cleared" : "credentials_updated",
    new_value: "Credential vault changed",
  });
  if (activity.error) throw new Error("The activity record could not be saved.");
}

function minKeyVersion(row: VaultRow, fallback: number): number {
  const versions = Object.values(COLUMNS)
    .map((column) => row[column])
    .filter((value): value is string => Boolean(value))
    .map((value) => readPayloadVersion(value));
  return versions.length > 0 ? Math.min(...versions) : fallback;
}

async function persistFields(
  actor: Actor,
  accountId: string,
  values: Partial<Record<VaultField, string>>,
) {
  const entries = Object.entries(values).filter((entry): entry is [VaultField, string] => {
    const [, value] = entry;
    return Boolean(value);
  });
  if (entries.length === 0) return;

  const ring = loadKeyRing();
  const admin = createAdminClient();
  const existingResult = await admin
    .from("credential_vault")
    .select(Object.values(COLUMNS).join(", "))
    .eq("account_id", accountId)
    .maybeSingle();
  if (existingResult.error) throw new Error("The credential vault could not be opened.");

  const row: VaultRow = { ...((existingResult.data ?? {}) as VaultRow) };
  for (const [field, value] of entries) {
    const plaintext = validatePlaintext(field, value);
    row[COLUMNS[field]] = encryptField({
      key: ring.current.key,
      keyVersion: ring.current.version,
      accountId,
      field,
      plaintext,
    });
  }

  const saved = await admin.from("credential_vault").upsert({
    account_id: accountId,
    ...row,
    key_version: minKeyVersion(row, ring.current.version),
    updated_by: actor.id,
  });
  if (saved.error) throw new Error("The credential vault could not be saved.");

  for (const [field] of entries) {
    await audit(admin, { accountId, actorId: actor.id, field, action: "update" });
  }
}

export async function writeInitialVault(
  actor: Actor,
  accountId: string,
  values: { password: string; totpSecret: string; totpCode: string; recovery: string },
) {
  if (!values.password && !values.totpSecret && !values.totpCode && !values.recovery) return;
  assertAllowed(canSetInitialCredentials(actor), "You cannot store credentials.");
  await persistFields(actor, accountId, {
    password: values.password,
    totp_secret: values.totpSecret,
    totp_code: values.totpCode,
    recovery: values.recovery,
  });
}

export async function writeVaultField(accountId: string, field: VaultField, plaintext: string) {
  const actor = await requireActor();
  const account = await authorizedAccount(accountId, actor);
  assertAllowed(canWriteCredentials(actor, accountRef(account)), "You cannot store credentials.");
  await persistFields(actor, accountId, { [field]: plaintext });
}

export async function clearVaultField(accountId: string, field: VaultField) {
  const actor = await requireActor();
  const account = await authorizedAccount(accountId, actor);
  assertAllowed(canWriteCredentials(actor, accountRef(account)), "You cannot remove credentials.");
  const admin = createAdminClient();
  const cleared = await admin
    .from("credential_vault")
    .update({ [COLUMNS[field]]: null, updated_by: actor.id })
    .eq("account_id", accountId);
  if (cleared.error) throw new Error("The credential could not be removed.");
  await audit(admin, { accountId, actorId: actor.id, field, action: "clear" });
}

export async function getVaultPresence(accountId: string): Promise<VaultPresence | null> {
  const actor = await requireActor();
  const account = await authorizedAccount(accountId, actor);
  const allowed =
    canViewCredentials(actor, accountRef(account)) ||
    canWriteCredentials(actor, accountRef(account));
  if (!allowed) return null;

  const admin = createAdminClient();
  const result = await admin
    .from("credential_vault")
    .select(Object.values(COLUMNS).join(", "))
    .eq("account_id", accountId)
    .maybeSingle();
  if (result.error) throw new Error("The credential vault could not be opened.");
  const row = (result.data ?? {}) as VaultRow;
  return {
    password: Boolean(row.password_ciphertext),
    totp_secret: Boolean(row.totp_secret_ciphertext),
    totp_code: Boolean(row.totp_code_ciphertext),
    recovery: Boolean(row.recovery_ciphertext),
  };
}

async function enforceRevealLimit(admin: SupabaseClient, actorId: string) {
  const since = new Date(Date.now() - 60_000).toISOString();
  const result = await admin
    .from("credential_access_log")
    .select("id", { count: "exact", head: true })
    .eq("actor_id", actorId)
    .in("action", ["view", "copy"])
    .gte("created_at", since);
  if (result.error) throw new Error("The credential request could not be checked.");
  if ((result.count ?? 0) >= REVEAL_LIMIT) throw new RateLimitError();
}

export async function revealCredential(
  accountId: string,
  field: VaultField,
  action: "view" | "copy",
): Promise<{ value: string; expiresIn?: number; generated: boolean }> {
  const actor = await requireActor();
  const account = await authorizedAccount(accountId, actor);
  assertAllowed(
    canViewCredentials(actor, accountRef(account)),
    "You do not have permission to open credentials.",
  );

  const admin = createAdminClient();
  await enforceRevealLimit(admin, actor.id);
  const result = await admin
    .from("credential_vault")
    .select(Object.values(COLUMNS).join(", "))
    .eq("account_id", accountId)
    .maybeSingle();
  if (result.error) throw new Error("The credential vault could not be opened.");
  const row = (result.data ?? {}) as VaultRow;
  const ring = loadKeyRing();

  if (field === "totp_code" && row.totp_secret_ciphertext) {
    const secret = decryptField(row.totp_secret_ciphertext, ring, accountId, "totp_secret");
    const generated = generateTotp(secret);
    await audit(admin, { accountId, actorId: actor.id, field, action });
    return { value: generated.code, expiresIn: generated.expiresIn, generated: true };
  }

  const payload = row[COLUMNS[field]];
  if (!payload) throw new ValidationError("Nothing is stored for that field.");
  const value = decryptField(payload, ring, accountId, field);
  await audit(admin, { accountId, actorId: actor.id, field, action });
  return { value, generated: false };
}
