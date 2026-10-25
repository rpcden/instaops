import { Secret, TOTP } from "otpauth";

const PERIOD_SECONDS = 30;

export function normalizeTotpSecret(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}

export function assertTotpSecret(input: string): string {
  const normalized = normalizeTotpSecret(input);
  if (normalized.length < 8 || normalized.length > 128) {
    throw new Error("Authenticator secret length is invalid.");
  }
  try {
    Secret.fromBase32(normalized);
  } catch {
    throw new Error("Authenticator secret must be base32.");
  }
  return normalized;
}

export function generateTotp(
  secret: string,
  now = Date.now(),
): { code: string; expiresIn: number } {
  const normalized = assertTotpSecret(secret);
  const totp = new TOTP({
    secret: Secret.fromBase32(normalized),
    digits: 6,
    period: PERIOD_SECONDS,
    algorithm: "SHA1",
  });
  const code = totp.generate({ timestamp: now });
  const expiresIn = PERIOD_SECONDS - (Math.floor(now / 1000) % PERIOD_SECONDS);
  return { code, expiresIn };
}
