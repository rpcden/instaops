import { describe, expect, it } from "vitest";
import {
  accountInScope,
  canChangeRole,
  canCreateAccountWithAssignment,
  canEditPermissions,
  canViewAccount,
  canViewCredentials,
  canWriteCredentials,
} from "@/lib/authz/permissions";
import {
  deniedEmployeePermissions,
  deniedManagerPermissions,
  type Actor,
} from "@/lib/authz/types";

const account = {
  id: "account-1",
  assignedEmployeeId: "employee-1",
  archivedAt: null,
};

function actor(partial: Partial<Actor> & Pick<Actor, "role" | "id">): Actor {
  return {
    email: `${partial.id}@example.com`,
    fullName: partial.id,
    isActive: true,
    manager: null,
    employee: null,
    ...partial,
  };
}

describe("account access", () => {
  it("lets an admin view every account", () => {
    const admin = actor({ id: "admin-1", role: "admin" });
    expect(canViewAccount(admin, { ...account, assignedEmployeeId: null })).toBe(true);
  });

  it("denies an inactive admin", () => {
    const admin = actor({ id: "admin-1", role: "admin", isActive: false });
    expect(canViewAccount(admin, account)).toBe(false);
    expect(canChangeRole(admin, "employee-1")).toBe(false);
  });

  it("limits an employee to assigned, active accounts", () => {
    const employee = actor({
      id: "employee-1",
      role: "employee",
      employee: { ...deniedEmployeePermissions },
    });
    expect(canViewAccount(employee, account)).toBe(true);
    expect(canViewAccount(employee, { ...account, assignedEmployeeId: "employee-2" })).toBe(false);
    expect(canViewAccount(employee, { ...account, archivedAt: "2026-01-01" })).toBe(false);
    expect(canViewCredentials(employee, account)).toBe(false);
  });

  it("allows employee credentials only after an explicit grant", () => {
    const employee = actor({
      id: "employee-1",
      role: "employee",
      employee: { ...deniedEmployeePermissions, canViewCredentials: true },
    });
    expect(canViewCredentials(employee, account)).toBe(true);
    expect(canWriteCredentials(employee, account)).toBe(false);
    expect(canViewCredentials(employee, { ...account, assignedEmployeeId: "employee-2" })).toBe(false);
  });

  it("requires both the manager flag and the configured scope", () => {
    const manager = actor({
      id: "manager-1",
      role: "manager",
      manager: {
        ...deniedManagerPermissions,
        canViewAccounts: true,
        canViewCredentials: true,
        scopeMode: "selected_employees",
        employeeIds: ["employee-1"],
      },
    });
    expect(accountInScope(manager, account)).toBe(true);
    expect(canViewAccount(manager, account)).toBe(true);
    expect(canViewAccount(manager, { ...account, assignedEmployeeId: "employee-2" })).toBe(false);
    expect(canViewCredentials(manager, account)).toBe(true);
    expect(canViewAccount(manager, { ...account, assignedEmployeeId: null })).toBe(false);
  });

  it("does not let a manager without view permission read in-scope accounts", () => {
    const manager = actor({
      id: "manager-1",
      role: "manager",
      manager: {
        ...deniedManagerPermissions,
        scopeMode: "all_accounts",
        canViewCredentials: true,
      },
    });
    expect(canViewAccount(manager, account)).toBe(false);
    expect(canViewCredentials(manager, account)).toBe(true);
  });

  it("keeps unassigned accounts inside all-accounts scope only", () => {
    const manager = actor({
      id: "manager-1",
      role: "manager",
      manager: {
        ...deniedManagerPermissions,
        canCreateAccounts: true,
        canAssignAccounts: true,
        canViewCredentials: true,
        scopeMode: "all_accounts",
      },
    });
    expect(canCreateAccountWithAssignment(manager, null)).toBe(true);
    expect(canCreateAccountWithAssignment(manager, "employee-9")).toBe(true);
  });

  it("blocks self role and permission changes, including for admins", () => {
    const admin = actor({ id: "admin-1", role: "admin" });
    const manager = actor({ id: "manager-1", role: "manager", manager: { ...deniedManagerPermissions } });
    expect(canChangeRole(admin, "admin-1")).toBe(false);
    expect(canChangeRole(admin, "manager-1")).toBe(true);
    expect(canChangeRole(manager, "employee-1")).toBe(false);
    expect(canEditPermissions(manager, "manager-1")).toBe(false);
    expect(canEditPermissions(admin, "admin-1")).toBe(false);
    expect(canEditPermissions(admin, "manager-1")).toBe(true);
  });
});
