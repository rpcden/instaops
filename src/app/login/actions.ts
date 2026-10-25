"use server";

import { redirect } from "next/navigation";
import { AuthzError } from "@/lib/authz/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { emailSchema, loginPasswordSchema, parseField } from "@/lib/domain/validation";
import { rethrowNavigation, toActionError, type ActionState } from "@/lib/forms";

export async function signIn(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    if (!isSupabaseConfigured()) {
      return { error: "Supabase is not configured for this environment." };
    }
    const email = parseField("email", emailSchema, formData.get("email"));
    const password = parseField("password", loginPasswordSchema, formData.get("password"));
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: "Those credentials were not accepted." };
  } catch (error) {
    rethrowNavigation(error);
    return toActionError(error);
  }
  redirect("/dashboard");
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function rejectSignedOut(): Promise<never> {
  throw new AuthzError("Sign in is required.", 401);
}
