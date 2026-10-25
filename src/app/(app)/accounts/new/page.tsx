import { BoundForm, FieldError } from "@/components/forms/bound-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createAccountAction } from "@/app/(app)/accounts/actions";
import { requireActor } from "@/lib/auth/session";
import { canCreateAccounts, canSetInitialCredentials } from "@/lib/authz/permissions";
import { ACCOUNT_STATUSES, ADVERTISING_STATUSES } from "@/lib/domain/constants";
import { ACCOUNT_STATUS_LABELS, ADVERTISING_STATUS_LABELS } from "@/lib/domain/labels";
import { listAssignmentTargets } from "@/lib/users/service";
import { redirect } from "next/navigation";

export const metadata = { title: "New account" };

export default async function NewAccountPage() {
  const actor = await requireActor();
  if (!canCreateAccounts(actor)) redirect("/accounts");
  const targets = await listAssignmentTargets(actor);
  const allowSecrets = canSetInitialCredentials(actor);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold">New account</h1>
      <p className="text-sm text-muted-foreground">
        The profile URL is a public address only. InstaOps does not contact Instagram.
      </p>
      <BoundForm action={createAccountAction} submitLabel="Create account" className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="space-y-1">
          <Label htmlFor="username">Username</Label>
          <Input id="username" name="username" required autoComplete="off" />
          <FieldError name="username" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="profileUrl">Profile URL</Label>
          <Input id="profileUrl" name="profileUrl" placeholder="https://www.instagram.com/username" />
          <FieldError name="profileUrl" />
        </div>
        <label className="block space-y-1 text-sm">
          <span>Account status</span>
          <select name="accountStatus" defaultValue="working" className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            {ACCOUNT_STATUSES.map((status) => <option key={status} value={status}>{ACCOUNT_STATUS_LABELS[status]}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Advertising status</span>
          <select name="advertisingStatus" defaultValue="not_running" className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            {ADVERTISING_STATUSES.map((status) => <option key={status} value={status}>{ADVERTISING_STATUS_LABELS[status]}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Assigned person</span>
          <select name="assignedEmployeeId" className="h-10 w-full rounded-md border bg-card px-3 text-sm" defaultValue="">
            <option value="">Unassigned</option>
            {targets.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
          </select>
          <FieldError name="assignedEmployeeId" />
        </label>
        <div className="space-y-1">
          <Label htmlFor="note">Opening note</Label>
          <Textarea id="note" name="note" />
          <FieldError name="note" />
        </div>
        {allowSecrets ? (
          <fieldset className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-medium">Optional credentials</legend>
            <Input name="password" type="password" autoComplete="new-password" placeholder="Password" />
            <Input name="totpSecret" autoComplete="off" placeholder="Authenticator secret" />
            <Input name="totpCode" inputMode="numeric" autoComplete="off" placeholder="Manual six-digit code" />
            <Textarea name="recovery" placeholder="Recovery information, only if required" />
          </fieldset>
        ) : (
          <p className="text-sm text-muted-foreground">An admin must grant credential access before secrets can be stored.</p>
        )}
      </BoundForm>
    </div>
  );
}
