import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptField,
  encryptField,
  parseKeyRing,
  reencryptField,
  type KeyRing,
} from "@/lib/vault/crypto";

function ring(version = 1): KeyRing {
  return {
    current: { version, key: randomBytes(32) },
    previous: new Map(),
  };
}

describe("credential vault encryption", () => {
  it("round-trips a password and hides the plaintext", () => {
    const keys = ring();
    const payload = encryptField({
      key: keys.current.key,
      keyVersion: 1,
      accountId: "account-1",
      field: "password",
      plaintext: "correct horse battery",
    });
    expect(payload.includes("correct horse")).toBe(false);
    expect(decryptField(payload, keys, "account-1", "password")).toBe("correct horse battery");
  });

  it("uses a fresh nonce so two encryptions differ", () => {
    const keys = ring();
    const input = {
      key: keys.current.key,
      keyVersion: 1,
      accountId: "account-1",
      field: "password" as const,
      plaintext: "same-value",
    };
    expect(encryptField(input)).not.toBe(encryptField(input));
  });

  it("rejects tampering, field swaps, and account swaps", () => {
    const keys = ring();
    const payload = encryptField({
      key: keys.current.key,
      keyVersion: 1,
      accountId: "account-1",
      field: "password",
      plaintext: "secret-value",
    });
    const bytes = Buffer.from(payload, "base64");
    bytes[bytes.length - 1] ^= 1;
    expect(() => decryptField(bytes.toString("base64"), keys, "account-1", "password")).toThrow(
      /could not be decrypted/,
    );
    expect(() => decryptField(payload, keys, "account-2", "password")).toThrow(/could not be decrypted/);
    expect(() => decryptField(payload, keys, "account-1", "recovery")).toThrow(/could not be decrypted/);
  });

  it("decrypts with a previous key and re-encrypts under the current key", () => {
    const previousKey = randomBytes(32);
    const currentKey = randomBytes(32);
    const oldPayload = encryptField({
      key: previousKey,
      keyVersion: 1,
      accountId: "account-1",
      field: "totp_secret",
      plaintext: "JBSWY3DPEHPK3PXP",
    });
    const keys: KeyRing = {
      current: { version: 2, key: currentKey },
      previous: new Map([[1, previousKey]]),
    };
    expect(decryptField(oldPayload, keys, "account-1", "totp_secret")).toBe("JBSWY3DPEHPK3PXP");
    const rotated = reencryptField(oldPayload, keys, "account-1", "totp_secret");
    const currentOnly: KeyRing = { current: keys.current, previous: new Map() };
    expect(decryptField(rotated, currentOnly, "account-1", "totp_secret")).toBe("JBSWY3DPEHPK3PXP");
  });

  it("rejects keys that are not 32 bytes and previous keys that reuse the current version", () => {
    expect(() =>
      parseKeyRing({
        currentKey: Buffer.alloc(16).toString("base64"),
        currentVersion: "1",
        previous: undefined,
      }),
    ).toThrow(/32 bytes/);
    const encoded = randomBytes(32).toString("base64");
    expect(() =>
      parseKeyRing({
        currentKey: encoded,
        currentVersion: "2",
        previous: JSON.stringify({ "2": encoded }),
      }),
    ).toThrow(/current version/);
  });
});
