import { notFound } from "next/navigation";
import { BoundForm, FieldError } from "@/components/forms/bound-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateIdentityAction } from "@/app/(app)/accounts/actions";
import { getAccountForActor } from "@/lib/accounts/service";
import { accountRef } from "@/lib/accounts/model";
import { canEditAccount } from "@/lib/authz/permissions";

export const metadata = { title: "Edit account" };

export default async function EditAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let loaded: Awaited<ReturnType<typeof getAccountForActor>>;
  try {
    loaded = await getAccountForActor(id);
  } catch {
    notFound();
  }
  if (!canEditAccount(loaded.actor, accountRef(loaded.account))) notFound();
  const account = loaded.account;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold">Edit {account.internal_account_id}</h1>
      <BoundForm action={updateIdentityAction} submitLabel="Save account" className="space-y-4 rounded-xl border border-border bg-card p-4">
        <input name="accountId" type="hidden" value={account.id} />
        <div className="space-y-1">
          <Label htmlFor="username">Username</Label>
          <Input id="username" name="username" defaultValue={account.username} required />
          <FieldError name="username" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="profileUrl">Profile URL</Label>
          <Input id="profileUrl" name="profileUrl" defaultValue={account.profile_url ?? ""} />
          <FieldError name="profileUrl" />
        </div>
      </BoundForm>
    </div>
  );
}
