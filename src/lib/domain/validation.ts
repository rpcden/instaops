import { z } from "zod";
import { ValidationError } from "@/lib/authz/errors";
import {
  ACCOUNT_STATUSES,
  ADVERTISING_STATUSES,
  ROLES,
  VAULT_FIELDS,
} from "@/lib/domain/constants";

export const usernameSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9._]{1,30}$/,
    "Use 1–30 letters, numbers, periods, or underscores.",
  );

export const profileUrlSchema = z
  .string()
  .trim()
  .regex(
    /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+\/?$/,
    "Use an https://www.instagram.com/username address.",
  );

export const accountStatusSchema = z.enum(ACCOUNT_STATUSES);
export const advertisingStatusSchema = z.enum(ADVERTISING_STATUSES);
export const roleSchema = z.enum(ROLES);
export const vaultFieldSchema = z.enum(VAULT_FIELDS);

export const noteSchema = z
  .string()
  .trim()
  .min(1, "Write a note before saving.")
  .max(2000, "Notes are limited to 2000 characters.");

export const personNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(80, "Names are limited to 80 characters.");

export const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(200)
  .transform((value) => value.toLowerCase());

export const loginPasswordSchema = z
  .string()
  .min(1, "Enter a password.")
  .max(200);

export const credentialPasswordSchema = z
  .string()
  .min(1, "Enter a password or leave the field untouched.")
  .max(200, "Passwords are limited to 200 characters.");

export const manualTotpSchema = z
  .string()
  .regex(/^\d{6}$/, "Enter the six-digit code.");

export const recoverySchema = z
  .string()
  .trim()
  .min(1)
  .max(2000, "Recovery information is limited to 2000 characters.");

export function canonicalProfileUrl(username: string): string {
  return `https://www.instagram.com/${username}`;
}

export function sanitizeSearch(raw: string): string {
  return raw
    .trim()
    .replace(/[^A-Za-z0-9._ -]/g, "")
    .slice(0, 40);
}

export function csvCell(value: string): string {
  const prefixed = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(prefixed)) {
    return `"${prefixed.replaceAll('"', '""')}"`;
  }
  return prefixed;
}

export function parseField<T>(field: string, schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid value.";
    throw new ValidationError(message, { [field]: message });
  }
  return parsed.data;
}
