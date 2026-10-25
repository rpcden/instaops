import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listAccounts } from "@/lib/accounts/service";
import type { AccountListQuery } from "@/lib/accounts/list-query";
import { canCreateAccounts } from "@/lib/authz/permissions";
import { ACCOUNT_STATUSES, ADVERTISING_STATUSES } from "@/lib/domain/constants";
import {
  ACCOUNT_STATUS_LABELS,
  ADVERTISING_STATUS_LABELS,
  advertisingTone,
  statusTone,
} from "@/lib/domain/labels";

export const metadata = { title: "Accounts" };

function hrefFor(query: AccountListQuery, page: number) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.accountStatus !== "all") params.set("status", query.accountStatus);
  if (query.advertisingStatus !== "all") params.set("ads", query.advertisingStatus);
  if (query.assignment !== "all") params.set("assignment", query.assignment);
  if (query.employeeId) params.set("employee", query.employeeId);
  if (query.includeArchived) params.set("archived", "1");
  params.set("sort", query.sort);
  params.set("dir", query.direction);
  params.set("page", String(page));
  return `/accounts?${params.toString()}`;
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, query, accounts, total } = await listAccounts(params);
  const pages = Math.max(1, Math.ceil(total / query.pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Accounts</h1>
          <p className="text-sm text-muted-foreground">{total} records in your scope.</p>
        </div>
        {canCreateAccounts(actor) ? (
          <Link href="/accounts/new" className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
            New account
          </Link>
        ) : null}
      </div>

      <form className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-4" method="get">
        <label className="space-y-1 text-sm md:col-span-2">
          <span>Search ID or username</span>
          <Input name="q" defaultValue={query.q} placeholder="IO-000123 or username" />
        </label>
        <label className="space-y-1 text-sm">
          <span>Account status</span>
          <select name="status" defaultValue={query.accountStatus} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            <option value="all">All</option>
            {ACCOUNT_STATUSES.map((status) => (
              <option key={status} value={status}>{ACCOUNT_STATUS_LABELS[status]}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Advertising</span>
          <select name="ads" defaultValue={query.advertisingStatus} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            <option value="all">All</option>
            {ADVERTISING_STATUSES.map((status) => (
              <option key={status} value={status}>{ADVERTISING_STATUS_LABELS[status]}</option>
            ))}
          </select>
        </label>
        {actor.role !== "employee" ? (
          <label className="space-y-1 text-sm">
            <span>Assignment</span>
            <select name="assignment" defaultValue={query.assignment} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
              <option value="all">All authorized</option>
              <option value="mine">Assigned to me</option>
              {actor.role === "admin" || actor.manager?.scopeMode === "all_accounts" ? (
                <option value="unassigned">Unassigned</option>
              ) : null}
            </select>
          </label>
        ) : null}
        <label className="space-y-1 text-sm">
          <span>Sort</span>
          <select name="sort" defaultValue={query.sort} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            <option value="updated_at">Updated</option>
            <option value="username">Username</option>
            <option value="internal_account_id">Internal ID</option>
            <option value="account_status">Account status</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Direction</span>
          <select name="dir" defaultValue={query.direction} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </label>
        {actor.role !== "employee" ? (
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input name="archived" value="1" type="checkbox" defaultChecked={query.includeArchived} />
            Include archived
          </label>
        ) : null}
        <div className="md:col-span-4">
          <Button type="submit" variant="secondary">Apply filters</Button>
        </div>
      </form>

      {accounts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-4 py-10 text-center">
          <p className="font-medium">No accounts match these filters.</p>
          <p className="mt-1 text-sm text-muted-foreground">Try another username, status, or assignment.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {accounts.map((account) => (
            <li key={account.id}>
              <Link
                href={`/accounts/${account.id}`}
                className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 hover:border-primary"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sidebar font-mono text-xs text-sidebar-foreground">
                  {account.username.slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">@{account.username}</span>
                  <span className="block truncate font-mono text-xs text-muted-foreground">
                    {account.internal_account_id} · {account.assigneeName ?? "Unassigned"}
                    {account.archived_at ? " · Archived" : ""}
                  </span>
                </span>
                <span className="hidden flex-col items-end gap-1 sm:flex">
                  <Badge className={statusTone(account.account_status)}>
                    {ACCOUNT_STATUS_LABELS[account.account_status]}
                  </Badge>
                  <Badge className={advertisingTone(account.advertising_status)}>
                    Ads: {ADVERTISING_STATUS_LABELS[account.advertising_status]}
                  </Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between text-sm">
        <p>Page {query.page} of {pages}</p>
        <div className="flex gap-2">
          {query.page > 1 ? (
            <Link className="rounded-md border px-3 py-2" href={hrefFor(query, query.page - 1)}>Previous</Link>
          ) : null}
          {query.page < pages ? (
            <Link className="rounded-md border px-3 py-2" href={hrefFor(query, query.page + 1)}>Next</Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
