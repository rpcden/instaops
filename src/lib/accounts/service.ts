import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireActor } from "@/lib/auth/session";
import { AuthzError, ValidationError } from "@/lib/authz/errors";
import {
  assertAllowed,
  canAddNote,
  canArchiveAccount,
  canAssignToEmployee,
  canChangeAccountStatus,
  canChangeAdvertisingStatus,
  canCreateAccountWithAssignment,
  canEditAccount,
  canRestoreAccount,
  canSetInitialCredentials,
  canViewAccount,
  canViewActivity,
} from "@/lib/authz/permissions";
import type { Actor } from "@/lib/authz/types";
import { parseAccountListQuery, type AccountListQuery } from "@/lib/accounts/list-query";
import {
  ACCOUNT_COLUMNS,
  accountRef,
  logField,
  parseAccount,
  scopeUpdate,
  type AccountRecord,
} from "@/lib/accounts/model";
import {
  advertisingStatusSchema,
  accountStatusSchema,
  canonicalProfileUrl,
  noteSchema,
  parseField,
  profileUrlSchema,
  usernameSchema,
} from "@/lib/domain/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { writeInitialVault } from "@/lib/vault/service";

const SECRET_FIELDS = new Set(["password", "totp_secret", "totp_code", "recovery"]);

function textValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function optionalUuid(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trimmed)) {
    throw new ValidationError("Choose a valid person.", { assignedEmployeeId: "Choose a valid person." });
  }
  return trimmed;
}

async function userClient() {
  return createClient();
}

export async function getAccountForActor(id: string): Promise<{
  actor: Actor;
  account: AccountRecord;
}> {
  const actor = await requireActor();
  const supabase = await userClient();
  const result = await supabase
    .from("instagram_accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (result.error || !result.data) {
    throw new AuthzError("That account is not available.", 403);
  }
  const account = parseAccount(result.data);
  assertAllowed(canViewAccount(actor, accountRef(account)), "That account is not available.");
  return { actor, account };
}

export async function listAccounts(
  params: Record<string, string | string[] | undefined>,
): Promise<{ actor: Actor; query: AccountListQuery; accounts: AccountRecord[]; total: number }> {
  const actor = await requireActor();
  const query = parseAccountListQuery(params, actor);
  const supabase = await userClient();
  let request = supabase
    .from("instagram_accounts")
    .select(ACCOUNT_COLUMNS, { count: "exact" });

  if (!query.includeArchived) request = request.is("archived_at", null);
  if (query.accountStatus !== "all") request = request.eq("account_status", query.accountStatus);
  if (query.advertisingStatus !== "all") {
    request = request.eq("advertising_status", query.advertisingStatus);
  }
  if (query.assignment === "mine") request = request.eq("assigned_employee_id", actor.id);
  if (query.assignment === "unassigned") request = request.is("assigned_employee_id", null);
  if (query.employeeId) request = request.eq("assigned_employee_id", query.employeeId);
  if (query.q) {
    const term = query.q.replaceAll("%", "");
    request = request.or(
      `internal_account_id.ilike.%${term}%,username.ilike.%${term}%`,
    );
  }

  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;
  const result = await request
    .order(query.sort, { ascending: query.direction === "asc" })
    .range(from, to);

  if (result.error) throw new Error("The account inventory could not be loaded.");
  return {
    actor,
    query,
    accounts: (result.data ?? []).map((row) => parseAccount(row)),
    total: result.count ?? 0,
  };
}

async function writeActivity(
  admin: SupabaseClient,
  entry: {
    accountId: string;
    actorId: string;
    action: string;
    fieldName?: string | null;
    oldValue?: string | null;
    newValue?: string | null;
  },
) {
  if (entry.fieldName && SECRET_FIELDS.has(entry.fieldName)) {
    throw new Error("Refusing to write a secret to the activity log.");
  }
  const result = await admin.from("activity_log").insert({
    account_id: entry.accountId,
    actor_id: entry.actorId,
    action: entry.action,
    field_name: entry.fieldName ?? null,
    old_value: entry.oldValue ?? null,
    new_value: entry.newValue ?? null,
  });
  if (result.error) throw new Error("The activity record could not be saved.");
}

export async function createAccount(formData: FormData): Promise<string> {
  const actor = await requireActor();
  const username = parseField("username", usernameSchema, textValue(formData, "username"));
  const profileRaw = textValue(formData, "profileUrl").trim();
  const profileUrl = profileRaw
    ? parseField("profileUrl", profileUrlSchema, profileRaw)
    : canonicalProfileUrl(username);
  const accountStatus = parseField(
    "accountStatus",
    accountStatusSchema,
    textValue(formData, "accountStatus") || "working",
  );
  const advertisingStatus = parseField(
    "advertisingStatus",
    advertisingStatusSchema,
    textValue(formData, "advertisingStatus") || "not_running",
  );
  const assignedEmployeeId = optionalUuid(textValue(formData, "assignedEmployeeId"));
  assertAllowed(
    canCreateAccountWithAssignment(actor, assignedEmployeeId),
    "You cannot create an account with that assignment.",
  );
  const credentials = {
    password: textValue(formData, "password").trim(),
    totpSecret: textValue(formData, "totpSecret").trim(),
    totpCode: textValue(formData, "totpCode").trim(),
    recovery: textValue(formData, "recovery").trim(),
  };
  if (
    (credentials.password ||
      credentials.totpSecret ||
      credentials.totpCode ||
      credentials.recovery) &&
    !canSetInitialCredentials(actor)
  ) {
    throw new AuthzError("You cannot store credentials for a new account.");
  }

  const admin = createAdminClient();
  const inserted = await admin
    .from("instagram_accounts")
    .insert({
      username,
      profile_url: profileUrl,
      account_status: accountStatus,
      advertising_status: advertisingStatus,
      assigned_employee_id: assignedEmployeeId,
      created_by: actor.id,
      updated_by: actor.id,
    })
    .select("id")
    .single();

  if (inserted.error?.code === "23505") {
    throw new ValidationError("That username is already in the active inventory.", {
      username: "That username is already in the active inventory.",
    });
  }
  if (inserted.error || !inserted.data) {
    throw new Error("The account could not be created.");
  }

  const accountId = String(inserted.data.id);
  await writeActivity(admin, {
    accountId,
    actorId: actor.id,
    action: "account_created",
    newValue: username,
  });

  const note = textValue(formData, "note").trim();
  if (note) {
    const body = parseField("note", noteSchema, note);
    const noteResult = await admin.from("account_notes").insert({
      account_id: accountId,
      author_id: actor.id,
      body,
    });
    if (noteResult.error) throw new Error("The account was created, but the note was not saved.");
  }

  await writeInitialVault(actor, accountId, credentials);

  return accountId;
}

async function requireMutableAccount(id: string, actor: Actor) {
  const loaded = await getAccountForActor(id);
  if (loaded.actor.id !== actor.id) {
    throw new AuthzError("You do not have access to that account.");
  }
  return loaded.account;
}

export async function updateAccountIdentity(accountId: string, formData: FormData) {
  const actor = await requireActor();
  const current = await requireMutableAccount(accountId, actor);
  assertAllowed(canEditAccount(actor, accountRef(current)));
  const username = parseField("username", usernameSchema, textValue(formData, "username"));
  const profileUrl = parseField(
    "profileUrl",
    profileUrlSchema,
    textValue(formData, "profileUrl").trim() || canonicalProfileUrl(username),
  );
  const admin = createAdminClient();
  const updated = await scopeUpdate(
    actor,
    admin
      .from("instagram_accounts")
      .update({
        username,
        profile_url: profileUrl,
        updated_by: actor.id,
      })
      .eq("id", accountId),
  ).select("id");
  if (updated.error?.code === "23505") {
    throw new ValidationError("That username is already in the active inventory.", {
      username: "That username is already in the active inventory.",
    });
  }
  if (updated.error || !updated.data?.length) {
    throw new AuthzError("The account could not be updated.");
  }
  await writeActivity(admin, {
    accountId,
    actorId: actor.id,
    action: "identity_updated",
    fieldName: "username",
    oldValue: current.username,
    newValue: username,
  });
}

export async function updateAccountStatus(accountId: string, formData: FormData) {
  const actor = await requireActor();
  const current = await requireMutableAccount(accountId, actor);
  const nextAccountStatus = parseField(
    "accountStatus",
    accountStatusSchema,
    textValue(formData, "accountStatus"),
  );
  const nextAdvertisingStatus = parseField(
    "advertisingStatus",
    advertisingStatusSchema,
    textValue(formData, "advertisingStatus"),
  );
  const accountChanged = nextAccountStatus !== current.account_status;
  const advertisingChanged = nextAdvertisingStatus !== current.advertising_status;
  if (accountChanged) assertAllowed(canChangeAccountStatus(actor, accountRef(current)));
  if (advertisingChanged) assertAllowed(canChangeAdvertisingStatus(actor, accountRef(current)));
  if (!accountChanged && !advertisingChanged) return;

  const admin = createAdminClient();
  const patch: Record<string, string> = { updated_by: actor.id };
  if (accountChanged) patch.account_status = nextAccountStatus;
  if (advertisingChanged) patch.advertising_status = nextAdvertisingStatus;
  const updated = await scopeUpdate(
    actor,
    admin.from("instagram_accounts").update(patch).eq("id", accountId),
  ).select("id");
  if (updated.error || !updated.data?.length) {
    throw new AuthzError("The status could not be updated.");
  }
  if (accountChanged) {
    await writeActivity(admin, {
      accountId,
      actorId: actor.id,
      action: "status_changed",
      fieldName: "account_status",
      oldValue: current.account_status,
      newValue: nextAccountStatus,
    });
  }
  if (advertisingChanged) {
    await writeActivity(admin, {
      accountId,
      actorId: actor.id,
      action: "advertising_status_changed",
      fieldName: "advertising_status",
      oldValue: current.advertising_status,
      newValue: nextAdvertisingStatus,
    });
  }
}

export async function assignAccount(accountId: string, formData: FormData) {
  const actor = await requireActor();
  const current = await requireMutableAccount(accountId, actor);
  const assignedEmployeeId = optionalUuid(textValue(formData, "assignedEmployeeId"));
  assertAllowed(
    canAssignToEmployee(actor, assignedEmployeeId),
    "You cannot assign the account to that person.",
  );
  if (current.archived_at) throw new AuthzError("Restore the account before changing assignment.");
  const admin = createAdminClient();
  const updated = await scopeUpdate(
    actor,
    admin
      .from("instagram_accounts")
      .update({
        assigned_employee_id: assignedEmployeeId,
        updated_by: actor.id,
      })
      .eq("id", accountId),
  ).select("id");
  if (updated.error || !updated.data?.length) {
    throw new AuthzError("The assignment could not be changed.");
  }
  await writeActivity(admin, {
    accountId,
    actorId: actor.id,
    action: "assignment_changed",
    fieldName: "assigned_employee",
    oldValue: current.assigneeName ?? current.assigned_employee_id,
    newValue: assignedEmployeeId,
  });
}

export async function archiveAccount(accountId: string) {
  const actor = await requireActor();
  const current = await requireMutableAccount(accountId, actor);
  assertAllowed(canArchiveAccount(actor, accountRef(current)));
  const admin = createAdminClient();
  const updated = await scopeUpdate(
    actor,
    admin
      .from("instagram_accounts")
      .update({
        archived_at: new Date().toISOString(),
        updated_by: actor.id,
      })
      .eq("id", accountId),
  ).select("id");
  if (updated.error || !updated.data?.length) throw new AuthzError("The account could not be archived.");
  await writeActivity(admin, {
    accountId,
    actorId: actor.id,
    action: "account_archived",
  });
}

export async function restoreAccount(accountId: string) {
  const actor = await requireActor();
  const current = await requireMutableAccount(accountId, actor);
  assertAllowed(canRestoreAccount(actor, accountRef(current)));
  const admin = createAdminClient();
  const updated = await scopeUpdate(
    actor,
    admin
      .from("instagram_accounts")
      .update({ archived_at: null, updated_by: actor.id })
      .eq("id", accountId),
    { allowArchived: true },
  ).select("id");
  if (updated.error || !updated.data?.length) throw new AuthzError("The account could not be restored.");
  await writeActivity(admin, {
    accountId,
    actorId: actor.id,
    action: "account_restored",
  });
}

export async function addAccountNote(accountId: string, formData: FormData) {
  const actor = await requireActor();
  const current = await requireMutableAccount(accountId, actor);
  assertAllowed(canAddNote(actor, accountRef(current)));
  const body = parseField("body", noteSchema, textValue(formData, "body"));
  const admin = createAdminClient();
  const inserted = await admin.from("account_notes").insert({
    account_id: accountId,
    author_id: actor.id,
    body,
  });
  if (inserted.error) throw new Error("The note could not be saved.");
  await writeActivity(admin, {
    accountId,
    actorId: actor.id,
    action: "note_added",
    fieldName: "note",
    newValue: "Note added",
  });
}

export async function listNotes(accountId: string) {
  const { actor, account } = await getAccountForActor(accountId);
  assertAllowed(canViewAccount(actor, accountRef(account)));
  const supabase = await userClient();
  const result = await supabase
    .from("account_notes")
    .select("id, body, created_at, author:profiles!account_notes_author_id_fkey(full_name)")
    .eq("account_id", accountId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (result.error) throw new Error("Notes could not be loaded.");
  return (result.data ?? []).map((row) => {
    const author = Array.isArray(row.author) ? row.author[0] : row.author;
    return {
      id: String(row.id),
      body: String(row.body),
      createdAt: String(row.created_at),
      authorName:
        author && typeof author === "object" && "full_name" in author
          ? String(author.full_name)
          : "Unknown",
    };
  });
}

export async function listAccountActivity(accountId: string) {
  const { actor, account } = await getAccountForActor(accountId);
  assertAllowed(canViewActivity(actor, accountRef(account)));
  const supabase = await userClient();
  const result = await supabase
    .from("activity_log")
    .select("id, action, field_name, old_value, new_value, created_at, actor:profiles!activity_log_actor_id_fkey(full_name)")
    .eq("account_id", accountId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (result.error) throw new Error("History could not be loaded.");
  return (result.data ?? []).map((row) => {
    const person = Array.isArray(row.actor) ? row.actor[0] : row.actor;
    return {
      id: String(row.id),
      action: String(row.action),
      fieldName: row.field_name ? String(row.field_name) : null,
      oldValue: row.old_value ? String(row.old_value) : null,
      newValue: row.new_value ? String(row.new_value) : null,
      createdAt: String(row.created_at),
      actorName:
        person && typeof person === "object" && "full_name" in person
          ? String(person.full_name)
          : "Unknown",
    };
  });
}

export { logField };
