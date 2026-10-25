"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { rethrowNavigation, toActionError, type ActionState } from "@/lib/forms";
import {
  invitePerson,
  setPersonActive,
  updateEmployeeAccess,
  updateManagerAccess,
  updatePersonRole,
} from "@/lib/users/service";

async function run(personId: string, work: () => Promise<void>): Promise<ActionState> {
  try {
    await work();
    revalidatePath("/users");
    revalidatePath(`/users/${personId}`);
    return { ok: true };
  } catch (error) {
    rethrowNavigation(error);
    return toActionError(error);
  }
}

export async function invitePersonAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const id = await invitePerson(formData);
    redirect(`/users/${id}`);
  } catch (error) {
    rethrowNavigation(error);
    return toActionError(error);
  }
}

export async function updateRoleAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const personId = String(formData.get("personId") ?? "");
  return run(personId, () => updatePersonRole(personId, formData));
}

export async function setActiveAction(formData: FormData) {
  const personId = String(formData.get("personId") ?? "");
  await setPersonActive(personId, formData.get("active") === "true");
  redirect(`/users/${personId}`);
}

export async function updateManagerAccessAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const personId = String(formData.get("personId") ?? "");
  return run(personId, () => updateManagerAccess(personId, formData));
}

export async function updateEmployeeAccessAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const personId = String(formData.get("personId") ?? "");
  return run(personId, () => updateEmployeeAccess(personId, formData));
}
