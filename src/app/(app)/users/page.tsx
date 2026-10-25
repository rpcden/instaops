import Link from "next/link";
import { BoundForm, FieldError } from "@/components/forms/bound-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { invitePersonAction } from "@/app/(app)/users/actions";
import { canManageUsers } from "@/lib/authz/permissions";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { listPeople } from "@/lib/users/service";

export const metadata = { title: "People" };

export default async function PeoplePage() {
  const { actor, people } = await listPeople();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">People</h1>
        <p className="text-sm text-muted-foreground">Roles and permissions are granted by an admin. Nobody can change their own role.</p>
      </div>
      {canManageUsers(actor) ? (
        <BoundForm action={invitePersonAction} submitLabel="Send invite" className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-4">
          <div className="space-y-1 md:col-span-1">
            <Label htmlFor="fullName">Name</Label>
            <Input id="fullName" name="fullName" required />
            <FieldError name="fullName" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required />
            <FieldError name="email" />
          </div>
          <label className="space-y-1 text-sm">
            <span>Role</span>
            <select name="role" defaultValue="employee" className="h-10 w-full rounded-md border bg-card px-3 text-sm">
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
          </label>
        </BoundForm>
      ) : null}
      {people.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-6 text-sm">No people are visible in your scope.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {people.map((person) => (
            <li key={person.id}>
              <Link href={`/users/${person.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-secondary">
                <span>
                  <span className="block font-medium">{person.fullName}</span>
                  <span className="block text-sm text-muted-foreground">{person.email}</span>
                </span>
                <span className="text-right text-sm">
                  <span className="block">{ROLE_LABELS[person.role]}</span>
                  <span className="text-muted-foreground">{person.isActive ? "Active" : "Deactivated"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
