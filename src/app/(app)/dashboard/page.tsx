import Link from "next/link";
import {
  ACCOUNT_STATUSES,
  ADVERTISING_STATUSES,
} from "@/lib/domain/constants";
import {
  ACCOUNT_STATUS_LABELS,
  ADVERTISING_STATUS_LABELS,
} from "@/lib/domain/labels";
import { getVisibleSummary } from "@/lib/reports/summary";
import { canCreateAccounts } from "@/lib/authz/permissions";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { actor, summary } = await getVisibleSummary();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Counts include only accounts you are allowed to see.</p>
        </div>
        {canCreateAccounts(actor) ? (
          <Link href="/accounts/new" className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
            New account
          </Link>
        ) : null}
      </div>
      {summary ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <article className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm text-muted-foreground">Active records</p>
              <p className="mt-2 font-mono text-3xl">{summary.accounts}</p>
            </article>
            <article className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm text-muted-foreground">Unassigned</p>
              <p className="mt-2 font-mono text-3xl">{summary.unassigned}</p>
            </article>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <StatusList
              title="Account status"
              rows={ACCOUNT_STATUSES.map((status) => ({
                label: ACCOUNT_STATUS_LABELS[status],
                total: summary.byAccountStatus[status] ?? 0,
              }))}
            />
            <StatusList
              title="Advertising status"
              rows={ADVERTISING_STATUSES.map((status) => ({
                label: ADVERTISING_STATUS_LABELS[status],
                total: summary.byAdvertisingStatus[status] ?? 0,
              }))}
            />
          </div>
        </>
      ) : (
        <p className="rounded-xl border border-border bg-card p-4 text-sm">
          Summary counts are unavailable until the database migration has been applied.
        </p>
      )}
    </div>
  );
}

function StatusList({ rows, title }: { title: string; rows: { label: string; total: number }[] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-medium">{title}</h2>
      <ul className="mt-3 space-y-2">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between text-sm">
            <span>{row.label}</span>
            <span className="font-mono">{row.total}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
