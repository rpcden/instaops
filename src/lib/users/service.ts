import "server-only";
import { requireActor } from "@/lib/auth/session";
import { AuthzError, ValidationError } from "@/lib/authz/errors";
import {
  assertAllowed,
  canAssignAccounts,
  canChangeRole,
  canDeactivateUser,
  canEditPermissions,
  canManageUsers,
  canViewEmployeeDirectory,
} from "@/lib/authz/permissions";
import type { Actor } from "@/lib/authz/types";
import { MANAGER_SCOPE_MODES, ROLES, type ManagerScopeMode, type Role } from "@/lib/domain/constants";
import {
  emailSchema,
  parseField,
  personNameSchema,
  roleSchema,
} from "@/lib/domain/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PersonRecord = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
};

const MANAGER_FLAGS = [
  "can_view_accounts",
  "can_create_accounts",
  "can_edit_accounts",
  "can_change_status",
  "can_assign_accounts",
  "can_view_employees",
  "can_view_activity",
  "can_view_reports",
  "can_export",
  "can_view_credentials",
] as const;

const EMPLOYEE_FLAGS = [
  "can_update_account_status",
  "can_update_advertising_status",
  "can_add_notes",
  "can_view_credentials",
] as const;

function textValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function mapPerson(row: {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
}): PersonRecord {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
  };
}

export async function listPeople(): Promise<{ actor: Actor; people: PersonRecord[] }> {
  const actor = await requireActor();
  assertAllowed(canViewEmployeeDirectory(actor), "You cannot view people.");
  const supabase = await createClient();
  const result = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .order("full_name", { ascending: true });
  if (result.error) throw new Error("People could not be loaded.");
  return {
    actor,
    people: (result.data ?? []).flatMap((row) => {
      if (!ROLES.includes(row.role)) return [];
      return [mapPerson(row as PersonRecord & { full_name: string; is_active: boolean })];
    }),
  };
}

export async function listAssignmentTargets(actor: Actor): Promise<PersonRecord[]> {
  if (actor.role === "employee") return [];
  if (actor.role === "manager" && actor.manager?.scopeMode === "assigned_accounts") {
    if (!canAssignAccounts(actor)) return [];
    return [
      {
        id: actor.id,
        email: actor.email,
        fullName: actor.fullName,
        role: actor.role,
        isActive: true,
      },
    ];
  }

  const supabase = await createClient();
  let request = supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("role", "employee")
    .eq("is_active", true)
    .order("full_name", { ascending: true });

  if (actor.role === "manager" && actor.manager?.scopeMode === "selected_employees") {
    if (actor.manager.employeeIds.length === 0) return [];
    request = request.in("id", [...actor.manager.employeeIds]);
  }

  const result = await request;
  if (result.error) return [];
  return (result.data ?? []).map((row) =>
    mapPerson(row as { id: string; email: string; full_name: string; role: Role; is_active: boolean }),
  );
}

export async function getPerson(id: string) {
  const actor = await requireActor();
  assertAllowed(canManageUsers(actor));
  const supabase = await createClient();
  const profileResult = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("id", id)
    .maybeSingle();
  if (profileResult.error || !profileResult.data || !ROLES.includes(profileResult.data.role)) {
    throw new AuthzError("That person is not available.");
  }
  const person = mapPerson(
    profileResult.data as {
      id: string;
      email: string;
      full_name: string;
      role: Role;
      is_active: boolean;
    },
  );
  const managerResult = await supabase
    .from("manager_permissions")
    .select(MANAGER_FLAGS.join(", ") + ", scope_mode")
    .eq("user_id", id)
    .maybeSingle();
  const employeeResult = await supabase
    .from("employee_permissions")
    .select(EMPLOYEE_FLAGS.join(", "))
    .eq("user_id", id)
    .maybeSingle();
  const scopeResult = await supabase
    .from("manager_scope_employees")
    .select("employee_id")
    .eq("manager_id", id);
  return {
    actor,
    person,
    managerPermissions: managerResult.data,
    employeePermissions: employeeResult.data,
    scopeEmployeeIds: (scopeResult.data ?? []).map((row) => String(row.employee_id)),
    employees: actor.role === "admin" ? await listAssignmentTargets(actor) : [],
  };
}

export async function invitePerson(formData: FormData) {
  const actor = await requireActor();
  assertAllowed(canManageUsers(actor), "Only an active admin can invite people.");
  const email = parseField("email", emailSchema, textValue(formData, "email"));
  const fullName = parseField("fullName", personNameSchema, textValue(formData, "fullName"));
  const role = parseField("role", roleSchema, textValue(formData, "role"));
  const admin = createAdminClient();
  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/login`;
  const invited = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo,
  });
  if (invited.error || !invited.data.user) {
    throw new ValidationError("That person could not be invited. They may already have access.", {
      email: "That person could not be invited.",
    });
  }

  const userId = invited.data.user.id;
  const updated = await admin
    .from("profiles")
    .update({
      role,
      is_active: true,
      full_name: fullName,
      email,
      created_by: actor.id,
    })
    .eq("id", userId);
  if (updated.error) throw new Error("The profile could not be updated after the invite.");

  if (role === "manager") {
    const permissions = await admin
      .from("manager_permissions")
      .upsert({ user_id: userId, updated_by: actor.id });
    if (permissions.error) throw new Error("Manager permissions could not be initialized.");
  }
  return userId;
}

export async function updatePersonRole(personId: string, formData: FormData) {
  const actor = await requireActor();
  assertAllowed(canChangeRole(actor, personId), "You cannot change that role.");
  const role = parseField("role", roleSchema, textValue(formData, "role"));
  const admin = createAdminClient();
  const updated = await admin.from("profiles").update({ role }).eq("id", personId).neq("id", actor.id);
  if (updated.error) throw new Error("The role could not be changed.");
  if (role === "manager") {
    await admin.from("manager_permissions").upsert({ user_id: personId, updated_by: actor.id });
  }
  if (role === "employee") {
    await admin.from("employee_permissions").upsert({ user_id: personId, updated_by: actor.id });
  }
}

export async function setPersonActive(personId: string, active: boolean) {
  const actor = await requireActor();
  assertAllowed(canDeactivateUser(actor, personId), "You cannot change that person's access.");
  const admin = createAdminClient();
  const updated = await admin
    .from("profiles")
    .update({
      is_active: active,
      deactivated_at: active ? null : new Date().toISOString(),
    })
    .eq("id", personId)
    .neq("id", actor.id);
  if (updated.error) throw new Error("The person's access could not be changed.");
  const banned = await admin.auth.admin.updateUserById(personId, {
    ban_duration: active ? "none" : "876000h",
  });
  if (banned.error) {
    throw new Error(
      active
        ? "The profile was activated, but the sign-in ban could not be removed."
        : "The profile was deactivated, but the sign-in ban could not be applied.",
    );
  }
}

export async function updateManagerAccess(personId: string, formData: FormData) {
  const actor = await requireActor();
  assertAllowed(canEditPermissions(actor, personId), "You cannot change those permissions.");
  const supabase = await createClient();
  const profile = await supabase.from("profiles").select("id, role").eq("id", personId).maybeSingle();
  if (profile.error || profile.data?.role !== "manager") {
    throw new ValidationError("Permissions can only be edited for a manager.");
  }

  const scopeMode = textValue(formData, "scopeMode");
  if (!MANAGER_SCOPE_MODES.includes(scopeMode as ManagerScopeMode)) {
    throw new ValidationError("Choose a valid data scope.", { scopeMode: "Choose a valid data scope." });
  }

  const requestedIds = formData
    .getAll("employeeIds")
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  const admin = createAdminClient();
  if (requestedIds.length > 0) {
    const employees = await admin
      .from("profiles")
      .select("id, role")
      .in("id", requestedIds);
    const rows = employees.data ?? [];
    if (employees.error || rows.length !== requestedIds.length || rows.some((row) => row.role !== "employee")) {
      throw new ValidationError("Scope can only include employee profiles.");
    }
  }

  const flags = Object.fromEntries(MANAGER_FLAGS.map((flag) => [flag, formData.get(flag) === "on"]));
  const saved = await admin.from("manager_permissions").upsert({
    user_id: personId,
    ...flags,
    scope_mode: scopeMode,
    updated_by: actor.id,
  });
  if (saved.error) throw new Error("Manager permissions could not be saved.");

  const removed = await admin.from("manager_scope_employees").delete().eq("manager_id", personId);
  if (removed.error) throw new Error("The previous employee scope could not be replaced.");
  if (scopeMode === "selected_employees" && requestedIds.length > 0) {
    const inserted = await admin.from("manager_scope_employees").insert(
      requestedIds.map((employeeId) => ({ manager_id: personId, employee_id: employeeId })),
    );
    if (inserted.error) throw new Error("The employee scope could not be saved.");
  }
}

export async function updateEmployeeAccess(personId: string, formData: FormData) {
  const actor = await requireActor();
  assertAllowed(canEditPermissions(actor, personId), "You cannot change those permissions.");
  const supabase = await createClient();
  const profile = await supabase.from("profiles").select("role").eq("id", personId).maybeSingle();
  if (profile.error || profile.data?.role !== "employee") {
    throw new ValidationError("Those permissions apply to employees.");
  }
  const flags = Object.fromEntries(EMPLOYEE_FLAGS.map((flag) => [flag, formData.get(flag) === "on"]));
  const admin = createAdminClient();
  const saved = await admin.from("employee_permissions").upsert({
    user_id: personId,
    ...flags,
    updated_by: actor.id,
  });
  if (saved.error) throw new Error("Employee permissions could not be saved.");
}
