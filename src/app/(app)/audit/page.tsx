import { requireActor } from "@/lib/auth/session";
import { assertAllowed } from "@/lib/authz/permissions";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata = { title: "Audit" };

export default async function AuditPage() {
  const actor = await requireActor();
  const allowed = actor.role === "admin" || Boolean(actor.manager?.canViewActivity);
  if (!allowed) redirect("/dashboard");
  assertAllowed(allowed);
  const supabase = await createClient();
  const [activity, access] = await Promise.all([
    supabase
      .from("activity_log")
      .select("id, action, created_at, account_id")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("credential_access_log")
      .select("id, field_name, action, created_at, account_id")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Audit</h1>
        <p className="text-sm text-muted-foreground">Credential values are never written here. Only the field name and action are kept.</p>
      </div>
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-medium">Account activity</h2>
        <EntryList
          empty="No activity is visible."
          rows={(activity.data ?? []).map((row) => ({
            id: String(row.id),
            label: `${String(row.action)} · ${String(row.account_id)}`,
            when: String(row.created_at),
          }))}
        />
      </section>
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-medium">Credential access</h2>
        <EntryList
          empty="No credential access is visible."
          rows={(access.data ?? []).map((row) => ({
            id: String(row.id),
            label: `${String(row.action)} ${String(row.field_name)} · ${String(row.account_id)}`,
            when: String(row.created_at),
          }))}
        />
      </section>
    </div>
  );
}

function EntryList({ rows, empty }: { rows: { id: string; label: string; when: string }[]; empty: string }) {
  if (rows.length === 0) return <p className="mt-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="mt-3 space-y-2 text-sm">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-border py-2">
          <span className="font-mono text-xs">{row.label}</span>
          <span className="text-muted-foreground">{new Date(row.when).toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}
