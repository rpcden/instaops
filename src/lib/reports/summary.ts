import "server-only";
import { z } from "zod";
import { requireActor } from "@/lib/auth/session";
import { assertAllowed, canExport, canViewReports } from "@/lib/authz/permissions";
import type { Actor } from "@/lib/authz/types";
import { ACCOUNT_COLUMNS, parseAccount } from "@/lib/accounts/model";
import {
  ACCOUNT_STATUSES,
  ADVERTISING_STATUSES,
} from "@/lib/domain/constants";
import {
  ACCOUNT_STATUS_LABELS,
  ADVERTISING_STATUS_LABELS,
} from "@/lib/domain/labels";
import { csvCell } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";

const summarySchema = z.object({
  accounts: z.coerce.number(),
  unassigned: z.coerce.number(),
  byAccountStatus: z.record(z.string(), z.coerce.number()).default({}),
  byAdvertisingStatus: z.record(z.string(), z.coerce.number()).default({}),
});

export type AccountSummary = z.infer<typeof summarySchema>;

export async function getVisibleSummary(): Promise<{
  actor: Actor;
  summary: AccountSummary | null;
}> {
  const actor = await requireActor();
  const supabase = await createClient();
  const result = await supabase.rpc("report_account_counts");
  if (result.error) return { actor, summary: null };
  const parsed = summarySchema.safeParse(result.data);
  return { actor, summary: parsed.success ? parsed.data : null };
}

export async function requireReportActor() {
  const actor = await requireActor();
  assertAllowed(canViewReports(actor), "You do not have access to reports.");
  return actor;
}

export async function buildAccountCsv(): Promise<string> {
  const actor = await requireActor();
  assertAllowed(canExport(actor), "You do not have permission to export.");
  const supabase = await createClient();
  const result = await supabase
    .from("instagram_accounts")
    .select(ACCOUNT_COLUMNS)
    .order("internal_account_id", { ascending: true })
    .limit(5000);
  if (result.error) throw new Error("The export could not be prepared.");

  const header = [
    "Internal ID",
    "Username",
    "Profile URL",
    "Assigned person",
    "Account status",
    "Advertising status",
    "Archived",
    "Updated",
  ];
  const lines = [header.join(",")];
  for (const row of result.data ?? []) {
    const account = parseAccount(row);
    const accountStatus = ACCOUNT_STATUSES.find((status) => status === account.account_status);
    const advertisingStatus = ADVERTISING_STATUSES.find(
      (status) => status === account.advertising_status,
    );
    lines.push(
      [
        account.internal_account_id,
        account.username,
        account.profile_url ?? "",
        account.assigneeName ?? "",
        accountStatus ? ACCOUNT_STATUS_LABELS[accountStatus] : account.account_status,
        advertisingStatus
          ? ADVERTISING_STATUS_LABELS[advertisingStatus]
          : account.advertising_status,
        account.archived_at ? "yes" : "no",
        account.updated_at,
      ]
        .map((value) => csvCell(value))
        .join(","),
    );
  }
  return lines.join("\r\n");
}
