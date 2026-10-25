import "server-only";
import { cache } from "react";
import { z } from "zod";
import {
  deniedEmployeePermissions,
  deniedManagerPermissions,
  type Actor,
  type EmployeePermissions,
  type ManagerPermissions,
} from "@/lib/authz/types";
import {
  MANAGER_SCOPE_MODES,
  ROLES,
} from "@/lib/domain/constants";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const profileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  full_name: z.string().min(1),
  role: z.enum(ROLES),
  is_active: z.boolean(),
});

const managerSchema = z.object({
  can_view_accounts: z.boolean(),
  can_create_accounts: z.boolean(),
  can_edit_accounts: z.boolean(),
  can_change_status: z.boolean(),
  can_assign_accounts: z.boolean(),
  can_view_employees: z.boolean(),
  can_view_activity: z.boolean(),
  can_view_reports: z.boolean(),
  can_export: z.boolean(),
  can_view_credentials: z.boolean(),
  scope_mode: z.enum(MANAGER_SCOPE_MODES),
});

const employeeSchema = z.object({
  can_update_account_status: z.boolean(),
  can_update_advertising_status: z.boolean(),
  can_add_notes: z.boolean(),
  can_view_credentials: z.boolean(),
});

export type SessionState =
  | { status: "unconfigured" }
  | { status: "anonymous" }
  | { status: "inactive" }
  | { status: "active"; actor: Actor };

function mapManager(
  row: z.infer<typeof managerSchema>,
  employeeIds: string[],
): ManagerPermissions {
  return {
    canViewAccounts: row.can_view_accounts,
    canCreateAccounts: row.can_create_accounts,
    canEditAccounts: row.can_edit_accounts,
    canChangeStatus: row.can_change_status,
    canAssignAccounts: row.can_assign_accounts,
    canViewEmployees: row.can_view_employees,
    canViewActivity: row.can_view_activity,
    canViewReports: row.can_view_reports,
    canExport: row.can_export,
    canViewCredentials: row.can_view_credentials,
    scopeMode: row.scope_mode,
    employeeIds,
  };
}

function mapEmployee(row: z.infer<typeof employeeSchema>): EmployeePermissions {
  return {
    canUpdateAccountStatus: row.can_update_account_status,
    canUpdateAdvertisingStatus: row.can_update_advertising_status,
    canAddNotes: row.can_add_notes,
    canViewCredentials: row.can_view_credentials,
  };
}

export const getSessionState = cache(async (): Promise<SessionState> => {
  if (!isSupabaseConfigured()) return { status: "unconfigured" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "anonymous" };

  const profileResult = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileResult.error || !profileResult.data) return { status: "anonymous" };
  const profile = profileSchema.safeParse(profileResult.data);
  if (!profile.success || !profile.data.is_active) return { status: "inactive" };

  let manager: ManagerPermissions | null = null;
  let employee: EmployeePermissions | null = null;

  if (profile.data.role === "manager") {
    const [permissionResult, scopeResult] = await Promise.all([
      supabase
        .from("manager_permissions")
        .select(
          "can_view_accounts, can_create_accounts, can_edit_accounts, can_change_status, can_assign_accounts, can_view_employees, can_view_activity, can_view_reports, can_export, can_view_credentials, scope_mode",
        )
        .eq("user_id", profile.data.id)
        .maybeSingle(),
      supabase
        .from("manager_scope_employees")
        .select("employee_id")
        .eq("manager_id", profile.data.id),
    ]);
    const parsed = managerSchema.safeParse(permissionResult.data);
    const employeeIds = (scopeResult.data ?? [])
      .map((row) => z.string().uuid().safeParse(row.employee_id))
      .flatMap((item) => (item.success ? [item.data] : []));
    manager = parsed.success
      ? mapManager(parsed.data, employeeIds)
      : { ...deniedManagerPermissions, employeeIds };
  }

  if (profile.data.role === "employee") {
    const permissionResult = await supabase
      .from("employee_permissions")
      .select(
        "can_update_account_status, can_update_advertising_status, can_add_notes, can_view_credentials",
      )
      .eq("user_id", profile.data.id)
      .maybeSingle();
    const parsed = employeeSchema.safeParse(permissionResult.data);
    employee = parsed.success ? mapEmployee(parsed.data) : { ...deniedEmployeePermissions };
  }

  return {
    status: "active",
    actor: {
      id: profile.data.id,
      email: profile.data.email,
      fullName: profile.data.full_name,
      role: profile.data.role,
      isActive: true,
      manager,
      employee,
    },
  };
});

export async function requireActor(): Promise<Actor> {
  const session = await getSessionState();
  if (session.status !== "active") {
    throw new Error("Sign in is required.");
  }
  return session.actor;
}
