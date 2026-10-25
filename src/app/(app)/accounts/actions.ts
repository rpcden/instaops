"use server";

import { redirect } from "next/navigation";
import {
  addAccountNote,
  archiveAccount,
  assignAccount,
  createAccount,
  restoreAccount,
  updateAccountIdentity,
  updateAccountStatus,
} from "@/lib/accounts/service";
import { rethrowNavigation, toActionError, type ActionState } from "@/lib/forms";
import { ValidationError } from "@/lib/authz/errors";
import { parseField, vaultFieldSchema } from "@/lib/domain/validation";
import { clearVaultField, writeVaultField } from "@/lib/vault/service";

async function run(work: () => Promise<void>): Promise<ActionState> {
  try {
    await work();
    return { ok: true };
  } catch (error) {
    rethrowNavigation(error);
    return toActionError(error);
  }
}

export async function createAccountAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const id = await createAccount(formData);
    redirect(`/accounts/${id}`);
  } catch (error) {
    rethrowNavigation(error);
    return toActionError(error);
  }
}

export async function updateIdentityAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const accountId = String(formData.get("accountId") ?? "");
  const state = await run(() => updateAccountIdentity(accountId, formData));
  if (state.ok) redirect(`/accounts/${accountId}`);
  return state;
}

export async function updateStatusAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return run(() => updateAccountStatus(String(formData.get("accountId") ?? ""), formData));
}

export async function assignAccountAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return run(() => assignAccount(String(formData.get("accountId") ?? ""), formData));
}

export async function addNoteAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return run(() => addAccountNote(String(formData.get("accountId") ?? ""), formData));
}

export async function archiveAccountAction(formData: FormData) {
  const accountId = String(formData.get("accountId") ?? "");
  await archiveAccount(accountId);
  redirect(`/accounts/${accountId}`);
}

export async function restoreAccountAction(formData: FormData) {
  const accountId = String(formData.get("accountId") ?? "");
  await restoreAccount(accountId);
  redirect(`/accounts/${accountId}`);
}

export async function saveCredentialAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return run(async () => {
    const field = parseField("field", vaultFieldSchema, formData.get("field"));
    const value = String(formData.get("value") ?? "").trim();
    if (!value) {
      throw new ValidationError("Enter a value before saving.", {
        value: "Enter a value before saving.",
      });
    }
    await writeVaultField(String(formData.get("accountId") ?? ""), field, value);
  });
}

export async function clearCredentialAction(formData: FormData) {
  const field = parseField("field", vaultFieldSchema, formData.get("field"));
  await clearVaultField(String(formData.get("accountId") ?? ""), field);
  redirect(`/accounts/${String(formData.get("accountId") ?? "")}`);
}
