import type { Actor } from "@/lib/authz/types";
import { canViewEmployeeDirectory } from "@/lib/authz/permissions";
import {
  ACCOUNT_SORTS,
  ACCOUNT_STATUSES,
  ADVERTISING_STATUSES,
  PAGE_SIZE,
  type AccountSort,
  type AccountStatus,
  type AdvertisingStatus,
} from "@/lib/domain/constants";
import { sanitizeSearch } from "@/lib/domain/validation";

export type AccountListQuery = {
  q: string;
  accountStatus: AccountStatus | "all";
  advertisingStatus: AdvertisingStatus | "all";
  assignment: "all" | "unassigned" | "mine";
  employeeId?: string;
  includeArchived: boolean;
  sort: AccountSort;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
};

function one(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const value = params[key];
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export function parseAccountListQuery(
  params: Record<string, string | string[] | undefined>,
  actor: Actor,
): AccountListQuery {
  const accountStatusRaw = one(params, "status");
  const advertisingRaw = one(params, "ads");
  const sortRaw = one(params, "sort");
  const directionRaw = one(params, "dir");
  const pageRaw = Number(one(params, "page") || "1");
  const employeeId = one(params, "employee").trim();
  let assignment = one(params, "assignment");
  let includeArchived = one(params, "archived") === "1";

  if (actor.role === "employee") {
    assignment = "mine";
    includeArchived = false;
  } else if (!["all", "unassigned", "mine"].includes(assignment)) {
    assignment = "all";
  }

  if (actor.role === "manager" && actor.manager?.scopeMode !== "all_accounts") {
    if (assignment === "unassigned") assignment = "all";
    includeArchived = includeArchived && Boolean(actor.manager?.canViewAccounts);
  }

  let scopedEmployeeId: string | undefined;
  if (
    employeeId &&
    actor.role === "admin"
  ) {
    scopedEmployeeId = employeeId;
  } else if (employeeId && actor.role === "manager" && actor.manager) {
    const allowed =
      actor.manager.scopeMode === "all_accounts" ||
      (actor.manager.scopeMode === "selected_employees" &&
        actor.manager.employeeIds.includes(employeeId));
    if (allowed && canViewEmployeeDirectory(actor)) scopedEmployeeId = employeeId;
  }

  const accountStatus = ACCOUNT_STATUSES.find((status) => status === accountStatusRaw);
  const advertisingStatus = ADVERTISING_STATUSES.find(
    (status) => status === advertisingRaw,
  );
  const sort = ACCOUNT_SORTS.find((item) => item === sortRaw) ?? "updated_at";

  return {
    q: sanitizeSearch(one(params, "q")),
    accountStatus: accountStatus ?? "all",
    advertisingStatus: advertisingStatus ?? "all",
    assignment: assignment as AccountListQuery["assignment"],
    employeeId: scopedEmployeeId,
    includeArchived: actor.role === "admin" ? includeArchived : includeArchived && actor.role === "manager",
    sort,
    direction: directionRaw === "asc" ? "asc" : "desc",
    page: Number.isInteger(pageRaw) && pageRaw > 0 ? Math.min(pageRaw, 10_000) : 1,
    pageSize: PAGE_SIZE,
  };
}
