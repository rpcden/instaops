import Link from "next/link";
import { notFound } from "next/navigation";
import { CredentialPanel } from "@/components/accounts/credential-panel";
import { BoundForm, FieldError } from "@/components/forms/bound-form";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  archiveAccountAction,
  addNoteAction,
  assignAccountAction,
  restoreAccountAction,
  saveCredentialAction,
  clearCredentialAction,
  updateStatusAction,
} from "@/app/(app)/accounts/actions";
import {
  getAccountForActor,
  listAccountActivity,
  listNotes,
} from "@/lib/accounts/service";
import { accountRef } from "@/lib/accounts/model";
import {
  canAddNote,
  canArchiveAccount,
  canAssignAccounts,
  canChangeAccountStatus,
  canChangeAdvertisingStatus,
  canEditAccount,
  canRestoreAccount,
  canViewActivity,
  canViewCredentials,
  canWriteCredentials,
} from "@/lib/authz/permissions";
import { ACCOUNT_STATUSES, ADVERTISING_STATUSES, VAULT_FIELDS } from "@/lib/domain/constants";
import {
  ACCOUNT_STATUS_LABELS,
  ADVERTISING_STATUS_LABELS,
  advertisingTone,
  statusTone,
} from "@/lib/domain/labels";
import { listAssignmentTargets } from "@/lib/users/service";
import { getVaultPresence } from "@/lib/vault/service";

export const metadata = { title: "Account" };

const ACTION_LABELS: Record<string, string> = {
  account_created: "Account created",
  identity_updated: "Username updated",
  status_changed: "Account status changed",
  advertising_status_changed: "Advertising status changed",
  assignment_changed: "Assignment changed",
  account_archived: "Account archived",
  account_restored: "Account restored",
  note_added: "Note added",
  credentials_updated: "Credentials updated",
  credentials_cleared: "Credentials removed",
};

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let loaded: Awaited<ReturnType<typeof getAccountForActor>>;
  try {
    loaded = await getAccountForActor(id);
  } catch {
    notFound();
  }
  const { actor, account } = loaded;
  const ref = accountRef(account);
  const notes = await listNotes(id).catch(() => []);
  const activity = canViewActivity(actor, ref) ? await listAccountActivity(id).catch(() => []) : [];
  const presence = await getVaultPresence(id).catch(() => null);
  const targets = canAssignAccounts(actor) ? await listAssignmentTargets(actor) : [];
  const canChangeStatus = canChangeAccountStatus(actor, ref) || canChangeAdvertisingStatus(actor, ref);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-muted-foreground">{account.internal_account_id}</p>
          <h1 className="text-2xl font-semibold">@{account.username}</h1>
          <p className="text-sm text-muted-foreground">
            {account.assigneeName ?? "Unassigned"}
            {account.profile_url ? ` · ${account.profile_url}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge className={statusTone(account.account_status)}>{ACCOUNT_STATUS_LABELS[account.account_status]}</Badge>
          <Badge className={advertisingTone(account.advertising_status)}>
            Ads: {ADVERTISING_STATUS_LABELS[account.advertising_status]}
          </Badge>
          {canEditAccount(actor, ref) ? (
            <Link className="rounded-md border px-3 py-1.5 text-sm" href={`/accounts/${account.id}/edit`}>Edit</Link>
          ) : null}
        </div>
      </div>

      {account.archived_at ? (
        <p className="rounded-md border border-border bg-secondary px-3 py-2 text-sm">
          Archived {new Date(account.archived_at).toLocaleString()}.
        </p>
      ) : null}

      {canChangeStatus ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-medium">Status</h2>
          <BoundForm action={updateStatusAction} submitLabel="Update status" className="mt-3 grid gap-3 sm:grid-cols-2">
            <input name="accountId" type="hidden" value={account.id} />
            <label className="space-y-1 text-sm">
              <span>Account status</span>
              <select name="accountStatus" defaultValue={account.account_status} className="h-10 w-full rounded-md border bg-card px-3 text-sm" disabled={!canChangeAccountStatus(actor, ref)}>
                {ACCOUNT_STATUSES.map((status) => (
                  <option key={status} value={status}>{ACCOUNT_STATUS_LABELS[status]}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span>Advertising status</span>
              <select name="advertisingStatus" defaultValue={account.advertising_status} className="h-10 w-full rounded-md border bg-card px-3 text-sm" disabled={!canChangeAdvertisingStatus(actor, ref)}>
                {ADVERTISING_STATUSES.map((status) => (
                  <option key={status} value={status}>{ADVERTISING_STATUS_LABELS[status]}</option>
                ))}
              </select>
            </label>
          </BoundForm>
        </section>
      ) : null}

      {canAssignAccounts(actor) && !account.archived_at ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-medium">Assignment</h2>
          <BoundForm action={assignAccountAction} submitLabel="Save assignment" className="mt-3 space-y-3">
            <input name="accountId" type="hidden" value={account.id} />
            <label className="block space-y-1 text-sm">
              <span>Assigned person</span>
              <select name="assignedEmployeeId" defaultValue={account.assigned_employee_id ?? ""} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
                <option value="">Unassigned</option>
                {targets.map((person) => (
                  <option key={person.id} value={person.id}>{person.fullName}</option>
                ))}
              </select>
            </label>
            <FieldError name="assignedEmployeeId" />
          </BoundForm>
        </section>
      ) : null}

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-medium">Operational notes</h2>
        {notes.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No notes yet.</p> : (
          <ul className="mt-3 space-y-3">
            {notes.map((note) => (
              <li key={note.id} className="rounded-lg bg-secondary px-3 py-2">
                <p className="text-sm">{note.body}</p>
                <p className="mt-1 text-xs text-muted-foreground">{note.authorName} · {new Date(note.createdAt).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        )}
        {canAddNote(actor, ref) ? (
          <BoundForm action={addNoteAction} submitLabel="Add note" className="mt-4 space-y-3">
            <input name="accountId" type="hidden" value={account.id} />
            <Label htmlFor="body">New note</Label>
            <Textarea id="body" name="body" maxLength={2000} required />
            <FieldError name="body" />
          </BoundForm>
        ) : null}
      </section>

      {canViewActivity(actor, ref) ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-medium">History</h2>
          {activity.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No history yet.</p> : (
            <ul className="mt-3 space-y-2 text-sm">
              {activity.map((entry) => (
                <li key={entry.id} className="flex flex-wrap justify-between gap-2 border-b border-border py-2">
                  <span>{ACTION_LABELS[entry.action] ?? entry.action}{entry.newValue ? ` · ${entry.newValue}` : ""}</span>
                  <span className="text-muted-foreground">{entry.actorName} · {new Date(entry.createdAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {presence && canViewCredentials(actor, ref) ? <CredentialPanel accountId={account.id} presence={presence} /> : (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-medium">Credential vault</h2>
          <p className="mt-1 text-sm text-muted-foreground">You do not have permission to view passwords or 2FA information for this account.</p>
        </section>
      )}

      {canWriteCredentials(actor, ref) ? (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-medium">Store a credential</h2>
          <p className="mt-1 text-sm text-muted-foreground">Saved values are encrypted before they reach the database. This form does not display the current secret.</p>
          <BoundForm action={saveCredentialAction} submitLabel="Encrypt and save" className="mt-3 space-y-3">
            <input name="accountId" type="hidden" value={account.id} />
            <label className="block space-y-1 text-sm">
              <span>Field</span>
              <select name="field" className="h-10 w-full rounded-md border bg-card px-3 text-sm">
                {VAULT_FIELDS.map((field) => (
                  <option key={field} value={field}>{field.replaceAll("_", " ")}</option>
                ))}
              </select>
            </label>
            <Label htmlFor="value">Value</Label>
            <Input id="value" name="value" type="password" autoComplete="off" />
            <FieldError name="value" />
          </BoundForm>
          <form action={clearCredentialAction} className="mt-4 flex flex-wrap items-end gap-2">
            <input name="accountId" type="hidden" value={account.id} />
            <label className="space-y-1 text-sm">
              <span>Remove stored field</span>
              <select name="field" className="h-10 rounded-md border bg-card px-3 text-sm">
                {VAULT_FIELDS.map((field) => (
                  <option key={field} value={field}>{field.replaceAll("_", " ")}</option>
                ))}
              </select>
            </label>
            <button className="h-10 rounded-md border border-destructive px-3 text-sm text-destructive" type="submit">Remove</button>
          </form>
        </section>
      ) : null}

      {canArchiveAccount(actor, ref) ? (
        <form action={archiveAccountAction}>
          <input name="accountId" type="hidden" value={account.id} />
          <button className="text-sm text-destructive" type="submit">Archive account</button>
        </form>
      ) : null}
      {canRestoreAccount(actor, ref) ? (
        <form action={restoreAccountAction}>
          <input name="accountId" type="hidden" value={account.id} />
          <button className="text-sm text-primary" type="submit">Restore account</button>
        </form>
      ) : null}
    </div>
  );
}
