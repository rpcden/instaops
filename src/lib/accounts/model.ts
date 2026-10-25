import "server-only";
import { z } from "zod";
import type { Actor } from "@/lib/authz/types";
import { AuthzError } from "@/lib/authz/errors";
import {
  ACCOUNT_STATUSES,
  ADVERTISING_STATUSES,
  type AccountStatus,
  type AdvertisingStatus,
} from "@/lib/domain/constants";

export const accountSchema = z.object({
  id: z.string().uuid(),
  internal_account_id: z.string(),
  username: z.string(),
  profile_url: z.string().nullable(),
  assigned_employee_id: z.string().uuid().nullable(),
  account_status: z.enum(ACCOUNT_STATUSES),
  advertising_status: z.enum(ADVERTISING_STATUSES),
  archived_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  created_by: z.string().uuid().nullable(),
  updated_by: z.string().uuid().nullable(),
});

export type AccountRecord = z.infer<typeof accountSchema> & {
  assigneeName: string | null;
};

const ACCOUNT_COLUMNS =
  "id, internal_account_id, username, profile_url, assigned_employee_id, account_status, advertising_status, archived_at, created_at, updated_at, created_by, updated_by, assignee:profiles!instagram_accounts_assignee_fkey(id, full_name)";

export function parseAccount(row: unknown): AccountRecord {
  const source = (row ?? {}) as Record<string, unknown>;
  const assignee = source.assignee;
  const assigneeObject = Array.isArray(assignee) ? assignee[0] : assignee;
  const parsed = accountSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error("The account record could not be read.");
  }
  const name =
    assigneeObject &&
    typeof assigneeObject === "object" &&
    "full_name" in assigneeObject &&
    typeof assigneeObject.full_name === "string"
      ? assigneeObject.full_name
      : null;
  return { ...parsed.data, assigneeName: name };
}

export function accountRef(account: AccountRecord) {
  return {
    id: account.id,
    assignedEmployeeId: account.assigned_employee_id,
    archivedAt: account.archived_at,
  };
}

type ScopedQuery = {
  eq: (column: string, value: string) => ScopedQuery;
  in: (column: string, values: string[]) => ScopedQuery;
  is: (column: string, value: null) => ScopedQuery;
  select: (columns: string) => PromiseLike<{
    data: { id: string }[] | null;
    error: { code?: string } | null;
  }>;
};

export function scopeUpdate(
  actor: Actor,
  query: ScopedQuery,
  options: { allowArchived?: boolean } = {},
): ScopedQuery {
  let scoped = query;
  if (!options.allowArchived) {
    scoped = scoped.is("archived_at", null);
  }
  if (actor.role === "admin") return scoped;
  if (actor.role === "employee") {
    return scoped.eq("assigned_employee_id", actor.id);
  }
  if (!actor.manager) {
    throw new AuthzError("You do not have access to that account.");
  }
  if (actor.manager.scopeMode === "all_accounts") return scoped;
  if (actor.manager.scopeMode === "assigned_accounts") {
    return scoped.eq("assigned_employee_id", actor.id);
  }
  if (actor.manager.employeeIds.length === 0) {
    throw new AuthzError("You do not have access to that account.");
  }
  return scoped.in("assigned_employee_id", [...actor.manager.employeeIds]);
}

export function logField(value: AccountStatus | AdvertisingStatus | string | null): string {
  return value ?? "Unassigned";
}

export { ACCOUNT_COLUMNS };
