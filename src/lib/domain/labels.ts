import type {
  AccountStatus,
  AdvertisingStatus,
  ManagerScopeMode,
  Role,
} from "@/lib/domain/constants";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  manager: "Manager",
  employee: "Employee",
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  perfect: "Perfect",
  working: "Working",
  disabled: "Disabled",
  checkpoint: "Checkpoint",
  message_restriction: "Message Restriction",
  suspended: "Suspended",
  verification_required: "Verification Required",
  error: "Error",
};

export const ADVERTISING_STATUS_LABELS: Record<AdvertisingStatus, string> = {
  active: "Active",
  not_running: "Not Running",
  ad_error: "Ad Error",
  restricted: "Restricted",
  review: "Review",
};

export const SCOPE_LABELS: Record<ManagerScopeMode, string> = {
  all_accounts: "All accounts",
  assigned_accounts: "Accounts assigned to this manager",
  selected_employees: "Accounts assigned to selected employees",
};

export function statusTone(status: AccountStatus): string {
  switch (status) {
    case "perfect":
      return "bg-emerald-100 text-emerald-950";
    case "working":
      return "bg-teal-100 text-teal-950";
    case "disabled":
      return "bg-stone-200 text-stone-800";
    case "checkpoint":
      return "bg-amber-100 text-amber-950";
    case "message_restriction":
      return "bg-orange-100 text-orange-950";
    case "suspended":
      return "bg-red-100 text-red-950";
    case "verification_required":
      return "bg-sky-100 text-sky-950";
    case "error":
      return "bg-rose-100 text-rose-950";
  }
}

export function advertisingTone(status: AdvertisingStatus): string {
  switch (status) {
    case "active":
      return "bg-emerald-100 text-emerald-950";
    case "not_running":
      return "bg-stone-200 text-stone-800";
    case "ad_error":
      return "bg-rose-100 text-rose-950";
    case "restricted":
      return "bg-orange-100 text-orange-950";
    case "review":
      return "bg-amber-100 text-amber-950";
  }
}
