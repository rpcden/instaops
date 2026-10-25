import type {
  ManagerScopeMode,
  Role,
} from "@/lib/domain/constants";

export type ManagerPermissions = {
  canViewAccounts: boolean;
  canCreateAccounts: boolean;
  canEditAccounts: boolean;
  canChangeStatus: boolean;
  canAssignAccounts: boolean;
  canViewEmployees: boolean;
  canViewActivity: boolean;
  canViewReports: boolean;
  canExport: boolean;
  canViewCredentials: boolean;
  scopeMode: ManagerScopeMode;
  employeeIds: readonly string[];
};

export type EmployeePermissions = {
  canUpdateAccountStatus: boolean;
  canUpdateAdvertisingStatus: boolean;
  canAddNotes: boolean;
  canViewCredentials: boolean;
};

export type Actor = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  manager: ManagerPermissions | null;
  employee: EmployeePermissions | null;
};

export type AccountRef = {
  id: string;
  assignedEmployeeId: string | null;
  archivedAt: string | null;
};

export const deniedManagerPermissions = {
  canViewAccounts: false,
  canCreateAccounts: false,
  canEditAccounts: false,
  canChangeStatus: false,
  canAssignAccounts: false,
  canViewEmployees: false,
  canViewActivity: false,
  canViewReports: false,
  canExport: false,
  canViewCredentials: false,
  scopeMode: "assigned_accounts",
  employeeIds: [],
} as const satisfies ManagerPermissions;

export const deniedEmployeePermissions = {
  canUpdateAccountStatus: false,
  canUpdateAdvertisingStatus: false,
  canAddNotes: false,
  canViewCredentials: false,
} as const satisfies EmployeePermissions;
