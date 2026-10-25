import { AuthzError } from "@/lib/authz/errors";
import type { AccountRef, Actor } from "@/lib/authz/types";
import type { Role } from "@/lib/domain/constants";

export function accountInScope(actor: Actor, account: AccountRef): boolean {
  if (!actor.isActive) return false;

  if (actor.role === "admin") return true;

  if (actor.role === "employee") {
    return (
      account.archivedAt === null && account.assignedEmployeeId === actor.id
    );
  }

  const manager = actor.manager;
  if (!manager) return false;
  if (manager.scopeMode === "all_accounts") return true;
  if (manager.scopeMode === "assigned_accounts") {
    return account.assignedEmployeeId === actor.id;
  }
  return (
    account.assignedEmployeeId !== null &&
    manager.employeeIds.includes(account.assignedEmployeeId)
  );
}

export function canViewAccount(actor: Actor, account: AccountRef): boolean {
  if (!accountInScope(actor, account)) return false;
  if (actor.role === "admin" || actor.role === "employee") return true;
  return Boolean(actor.manager?.canViewAccounts);
}

export function canCreateAccounts(actor: Actor): boolean {
  if (!actor.isActive) return false;
  if (actor.role === "admin") return true;
  return actor.role === "manager" && Boolean(actor.manager?.canCreateAccounts);
}

export function canAssignAccounts(actor: Actor): boolean {
  if (!actor.isActive) return false;
  if (actor.role === "admin") return true;
  return actor.role === "manager" && Boolean(actor.manager?.canAssignAccounts);
}

export function canAssignToEmployee(
  actor: Actor,
  employeeId: string | null,
): boolean {
  if (!canAssignAccounts(actor)) return false;
  if (actor.role === "admin") return true;

  const manager = actor.manager;
  if (!manager) return false;
  if (employeeId === null) return manager.scopeMode === "all_accounts";
  if (manager.scopeMode === "all_accounts") return true;
  if (manager.scopeMode === "assigned_accounts") return employeeId === actor.id;
  return manager.employeeIds.includes(employeeId);
}

export function canCreateAccountWithAssignment(
  actor: Actor,
  employeeId: string | null,
): boolean {
  if (!canCreateAccounts(actor)) return false;
  if (actor.role === "admin") return true;

  const draft: AccountRef = {
    id: "new",
    assignedEmployeeId: employeeId,
    archivedAt: null,
  };
  if (!accountInScope(actor, draft)) return false;
  if (employeeId === null) return true;
  return canAssignToEmployee(actor, employeeId);
}

export function canEditAccount(actor: Actor, account: AccountRef): boolean {
  if (!actor.isActive || account.archivedAt !== null) return false;
  if (!accountInScope(actor, account)) return false;
  if (actor.role === "admin") return true;
  return actor.role === "manager" && Boolean(actor.manager?.canEditAccounts);
}

export function canArchiveAccount(actor: Actor, account: AccountRef): boolean {
  return canEditAccount(actor, account);
}

export function canRestoreAccount(actor: Actor, account: AccountRef): boolean {
  if (!actor.isActive || account.archivedAt === null) return false;
  if (actor.role === "admin") return true;
  if (actor.role !== "manager" || !actor.manager?.canEditAccounts) return false;
  return accountInScope(actor, account);
}

export function canChangeAccountStatus(
  actor: Actor,
  account: AccountRef,
): boolean {
  if (!actor.isActive || account.archivedAt !== null) return false;
  if (!accountInScope(actor, account)) return false;
  if (actor.role === "admin") return true;
  if (actor.role === "manager") return Boolean(actor.manager?.canChangeStatus);
  return Boolean(actor.employee?.canUpdateAccountStatus);
}

export function canChangeAdvertisingStatus(
  actor: Actor,
  account: AccountRef,
): boolean {
  if (!actor.isActive || account.archivedAt !== null) return false;
  if (!accountInScope(actor, account)) return false;
  if (actor.role === "admin") return true;
  if (actor.role === "manager") return Boolean(actor.manager?.canChangeStatus);
  return Boolean(actor.employee?.canUpdateAdvertisingStatus);
}

export function canAddNote(actor: Actor, account: AccountRef): boolean {
  if (!actor.isActive || account.archivedAt !== null) return false;
  if (!accountInScope(actor, account)) return false;
  if (actor.role === "admin") return true;
  if (actor.role === "manager") return Boolean(actor.manager?.canEditAccounts);
  return Boolean(actor.employee?.canAddNotes);
}

export function canViewActivity(actor: Actor, account: AccountRef): boolean {
  if (!canViewAccount(actor, account)) return false;
  if (actor.role === "admin" || actor.role === "employee") return true;
  return Boolean(actor.manager?.canViewActivity);
}

export function canViewCredentials(actor: Actor, account: AccountRef): boolean {
  if (!actor.isActive || !accountInScope(actor, account)) return false;
  if (actor.role === "admin") return true;
  if (actor.role === "manager") return Boolean(actor.manager?.canViewCredentials);
  return Boolean(actor.employee?.canViewCredentials);
}

export function canWriteCredentials(actor: Actor, account: AccountRef): boolean {
  if (!actor.isActive || account.archivedAt !== null) return false;
  if (!accountInScope(actor, account)) return false;
  if (actor.role === "admin") return true;
  return (
    actor.role === "manager" &&
    Boolean(actor.manager?.canEditAccounts && actor.manager?.canViewCredentials)
  );
}

export function canSetInitialCredentials(actor: Actor): boolean {
  if (!canCreateAccounts(actor)) return false;
  if (actor.role === "admin") return true;
  return Boolean(actor.manager?.canViewCredentials);
}

export function canViewReports(actor: Actor): boolean {
  if (!actor.isActive) return false;
  if (actor.role === "admin") return true;
  return actor.role === "manager" && Boolean(actor.manager?.canViewReports);
}

export function canExport(actor: Actor): boolean {
  if (!actor.isActive) return false;
  if (actor.role === "admin") return true;
  return actor.role === "manager" && Boolean(actor.manager?.canExport);
}

export function canViewEmployeeDirectory(actor: Actor): boolean {
  if (!actor.isActive) return false;
  if (actor.role === "admin") return true;
  return actor.role === "manager" && Boolean(actor.manager?.canViewEmployees);
}

export function canViewEmployee(
  actor: Actor,
  employee: { id: string; role: Role },
): boolean {
  if (!actor.isActive) return false;
  if (actor.id === employee.id || actor.role === "admin") return true;
  if (actor.role !== "manager" || !actor.manager?.canViewEmployees) return false;
  if (employee.role !== "employee") return false;
  if (actor.manager.scopeMode === "all_accounts") return true;
  if (actor.manager.scopeMode === "selected_employees") {
    return actor.manager.employeeIds.includes(employee.id);
  }
  return false;
}

export function canManageUsers(actor: Actor): boolean {
  return actor.isActive && actor.role === "admin";
}

export function canChangeRole(actor: Actor, targetId: string): boolean {
  return canManageUsers(actor) && actor.id !== targetId;
}

export function canEditPermissions(actor: Actor, targetId: string): boolean {
  return canManageUsers(actor) && actor.id !== targetId;
}

export function canDeactivateUser(actor: Actor, targetId: string): boolean {
  return canManageUsers(actor) && actor.id !== targetId;
}

export function assertAllowed(
  allowed: boolean,
  message = "You do not have access to that.",
): void {
  if (!allowed) throw new AuthzError(message);
}
