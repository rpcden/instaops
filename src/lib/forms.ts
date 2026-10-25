import { ZodError } from "zod";
import { AuthzError, RateLimitError, ValidationError } from "@/lib/authz/errors";

export type ActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  ok?: boolean;
};

export function rethrowNavigation(error: unknown): void {
  if (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string" &&
    (error.digest.startsWith("NEXT_REDIRECT") ||
      error.digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"))
  ) {
    throw error;
  }
}

export function toActionError(error: unknown): ActionState {
  if (error instanceof AuthzError || error instanceof RateLimitError) {
    return { error: error.message };
  }
  if (error instanceof ValidationError) {
    return { error: error.message, fieldErrors: error.fieldErrors };
  }
  if (error instanceof ZodError) {
    return { error: error.issues[0]?.message ?? "Check the form and try again." };
  }
  console.error(error instanceof Error ? error.name : "action_failed");
  return { error: "That action could not be completed." };
}
