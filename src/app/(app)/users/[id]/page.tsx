import { notFound } from "next/navigation";
import { BoundForm, FieldError } from "@/components/forms/bound-form";
import {
  setActiveAction,
  updateEmployeeAccessAction,
  updateManagerAccessAction,
  updateRoleAction,
} from "@/app/(app)/users/actions";
import { canManageUsers } from "@/lib/authz/permissions";
import { MANAGER_SCOPE_MODES } from "@/lib/domain/constants";
import { ROLE_LABELS, SCOPE_LABELS } from "@/lib/domain/labels";
import { getPerson } from "@/lib/users/service";

export const metadata = { title: "Person" };

const MANAGER_FIELDS = [
  ["can_view_accounts", "View accounts"],
  ["can_create_accounts", "Create accounts"],
  ["can_edit_accounts", "Edit account information"],
  ["can_change_status", "Change account and advertising statuses"],
  ["can_assign_accounts", "Assign or reassign accounts"],
  ["can_view_employees", "View employee information"],
  ["can_view_activity", "View activity history"],
  ["can_view_reports", "View dashboards and reports"],
  ["can_export", "Export permitted data"],
  ["can_view_credentials", "View or copy stored credentials"],
] as const;

const EMPLOYEE_FIELDS = [
  ["can_update_account_status", "Update account status"],
  ["can_update_advertising_status", "Update advertising status"],
  ["can_add_notes", "Add operational notes"],
  ["can_view_credentials", "View passwords and 2FA"],
] as const;

function enabled(source: unknown, key: string) {
  return Boolean(
    source &&
      typeof source === "object" &&
      key in source &&
      (source as Record<string, unknown>)[key] === true,
  );
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let detail: Awaited<ReturnType<typeof getPerson>>;
  try {
    detail = await getPerson(id);
  } catch {
    notFound();
  }
  if (!canManageUsers(detail.actor)) notFound();
  const { person } = detail;
  const self = person.id === detail.actor.id;
  const managerPermissions = detail.managerPermissions as { scope_mode?: string } | null;
  const scopeMode =
    managerPermissions && typeof managerPermissions.scope_mode === "string"
      ? managerPermissions.scope_mode
      : "assigned_accounts";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{person.fullName}</h1>
        <p className="text-sm text-muted-foreground">{person.email} · {ROLE_LABELS[person.role]} · {person.isActive ? "Active" : "Deactivated"}</p>
      </div>
      {self ? (
        <p className="rounded-md border border-border bg-secondary px-3 py-2 text-sm">You cannot change your own role, permissions, or access.</p>
      ) : (
        <>
          <BoundForm action={updateRoleAction} submitLabel="Save role" className="space-y-3 rounded-xl border border-border bg-card p-4">
            <input name="personId" type="hidden" value={person.id} />
            <label className="block space-y-1 text-sm">
              <span>Role</span>
              <select name="role" defaultValue={person.role} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
                <option value="admin">Admin</option>
                <option value="manager">Manager</option>
                <option value="employee">Employee</option>
              </select>
            </label>
            <FieldError name="role" />
          </BoundForm>
          <form action={setActiveAction}>
            <input name="personId" type="hidden" value={person.id} />
            <input name="active" type="hidden" value={person.isActive ? "false" : "true"} />
            <button className="text-sm text-destructive" type="submit">
              {person.isActive ? "Deactivate and block sign-in" : "Restore access"}
            </button>
          </form>
        </>
      )}

      {person.role === "manager" && !self ? (
        <BoundForm action={updateManagerAccessAction} submitLabel="Save manager permissions" className="space-y-3 rounded-xl border border-border bg-card p-4">
          <input name="personId" type="hidden" value={person.id} />
          <h2 className="font-medium">Manager permissions</h2>
          {MANAGER_FIELDS.map(([name, label]) => (
            <label key={name} className="flex items-center gap-2 text-sm">
              <input name={name} type="checkbox" value="on" defaultChecked={enabled(detail.managerPermissions, name)} />
              {label}
            </label>
          ))}
          <label className="block space-y-1 text-sm">
            <span>Data scope</span>
            <select name="scopeMode" defaultValue={scopeMode} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
              {MANAGER_SCOPE_MODES.map((mode) => (
                <option key={mode} value={mode}>{SCOPE_LABELS[mode]}</option>
              ))}
            </select>
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Selected employees</legend>
            {detail.employees.length === 0 ? <p className="text-sm text-muted-foreground">No active employees yet.</p> : detail.employees.map((employee) => (
              <label key={employee.id} className="flex items-center gap-2 text-sm">
                <input
                  name="employeeIds"
                  type="checkbox"
                  value={employee.id}
                  defaultChecked={detail.scopeEmployeeIds.includes(employee.id)}
                />
                {employee.fullName}
              </label>
            ))}
          </fieldset>
        </BoundForm>
      ) : null}

      {person.role === "employee" && !self ? (
        <BoundForm action={updateEmployeeAccessAction} submitLabel="Save employee permissions" className="space-y-3 rounded-xl border border-border bg-card p-4">
          <input name="personId" type="hidden" value={person.id} />
          <h2 className="font-medium">Employee permissions</h2>
          <p className="text-sm text-muted-foreground">Assigned accounts are visible by default. Everything below stays off until you grant it.</p>
          {EMPLOYEE_FIELDS.map(([name, label]) => (
            <label key={name} className="flex items-center gap-2 text-sm">
              <input name={name} type="checkbox" value="on" defaultChecked={enabled(detail.employeePermissions, name)} />
              {label}
            </label>
          ))}
        </BoundForm>
      ) : null}
    </div>
  );
}
