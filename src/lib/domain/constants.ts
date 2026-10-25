export const ROLES = ["admin", "manager", "employee"] as const;

export const ACCOUNT_STATUSES = [
  "perfect",
  "working",
  "disabled",
  "checkpoint",
  "message_restriction",
  "suspended",
  "verification_required",
  "error",
] as const;

export const ADVERTISING_STATUSES = [
  "active",
  "not_running",
  "ad_error",
  "restricted",
  "review",
] as const;

export const MANAGER_SCOPE_MODES = [
  "all_accounts",
  "assigned_accounts",
  "selected_employees",
] as const;

export const VAULT_FIELDS = [
  "password",
  "totp_secret",
  "totp_code",
  "recovery",
] as const;

export const ACCOUNT_SORTS = [
  "updated_at",
  "username",
  "internal_account_id",
  "account_status",
] as const;

export type Role = (typeof ROLES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type AdvertisingStatus = (typeof ADVERTISING_STATUSES)[number];
export type ManagerScopeMode = (typeof MANAGER_SCOPE_MODES)[number];
export type VaultField = (typeof VAULT_FIELDS)[number];
export type AccountSort = (typeof ACCOUNT_SORTS)[number];

export const PAGE_SIZE = 20;
