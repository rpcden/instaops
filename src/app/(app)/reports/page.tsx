import { requireReportActor, getVisibleSummary } from "@/lib/reports/summary";
import { canExport } from "@/lib/authz/permissions";
import {
  ACCOUNT_STATUSES,
  ADVERTISING_STATUSES,
} from "@/lib/domain/constants";
import { ACCOUNT_STATUS_LABELS, ADVERTISING_STATUS_LABELS } from "@/lib/domain/labels";

export const metadata = { title: "Reports" };

export default async function ReportsPage() {
  const actor = await requireReportActor();
  const { summary } = await getVisibleSummary();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Reports</h1>
          <p className="text-sm text-muted-foreground">Exports omit notes and every credential field.</p>
        </div>
        {canExport(actor) ? (
          <form action="/api/reports/export" method="post">
            <button className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" type="submit">
              Export CSV
            </button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">Export is not enabled for this profile.</p>
        )}
      </div>
      {summary ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <CountCard title="Account status" rows={ACCOUNT_STATUSES.map((status) => [ACCOUNT_STATUS_LABELS[status], summary.byAccountStatus[status] ?? 0])} />
          <CountCard title="Advertising status" rows={ADVERTISING_STATUSES.map((status) => [ADVERTISING_STATUS_LABELS[status], summary.byAdvertisingStatus[status] ?? 0])} />
        </div>
      ) : (
        <p className="rounded-xl border border-border bg-card p-4 text-sm">Reports are unavailable until the database migration is applied.</p>
      )}
    </div>
  );
}

function CountCard({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-medium">{title}</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {rows.map(([label, total]) => (
          <li key={label} className="flex justify-between"><span>{label}</span><span className="font-mono">{total}</span></li>
        ))}
      </ul>
    </section>
  );
}
