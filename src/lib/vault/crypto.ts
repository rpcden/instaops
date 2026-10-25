import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import type { VaultField } from "@/lib/domain/constants";

const ALGORITHM = "aes-256-gcm";
const PAYLOAD_VERSION = 1;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = 1 + 2 + NONCE_BYTES + TAG_BYTES;

export type VaultKey = {
  version: number;
  key: Buffer;
};

export type KeyRing = {
  current: VaultKey;
  previous: ReadonlyMap<number, Buffer>;
};

function aad(accountId: string, field: VaultField, keyVersion: number): Buffer {
  return Buffer.from(`v1|${accountId}|${field}|${keyVersion}`, "utf8");
}

function assertKey(key: Buffer): void {
  if (key.length !== 32) {
    throw new Error("Vault key must be 32 bytes.");
  }
}

function assertVersion(keyVersion: number): void {
  if (!Number.isInteger(keyVersion) || keyVersion < 1 || keyVersion > 65535) {
    throw new Error("Vault key version is out of range.");
  }
}

export function encryptField(input: {
  key: Buffer;
  keyVersion: number;
  accountId: string;
  field: VaultField;
  plaintext: string;
}): string {
  assertKey(input.key);
  assertVersion(input.keyVersion);
  if (input.plaintext.length === 0) {
    throw new Error("Refusing to encrypt an empty value.");
  }
  if (input.plaintext.length > 4000) {
    throw new Error("Value is too long to store.");
  }

  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, input.key, nonce, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(aad(input.accountId, input.field, input.keyVersion));
  const ciphertext = Buffer.concat([
    cipher.update(input.plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  const header = Buffer.alloc(3);
  header.writeUInt8(PAYLOAD_VERSION, 0);
  header.writeUInt16BE(input.keyVersion, 1);
  return Buffer.concat([header, nonce, tag, ciphertext]).toString("base64");
}

export function readPayloadVersion(payload: string): number {
  const buffer = decodePayload(payload);
  return buffer.readUInt16BE(1);
}

function decodePayload(payload: string): Buffer {
  const buffer = Buffer.from(payload, "base64");
  if (buffer.length <= HEADER_BYTES || buffer.readUInt8(0) !== PAYLOAD_VERSION) {
    throw new Error("Credential could not be decrypted.");
  }
  return buffer;
}

function keyForVersion(ring: KeyRing, version: number): Buffer {
  if (version === ring.current.version) return ring.current.key;
  const previous = ring.previous.get(version);
  if (!previous) throw new Error("Credential could not be decrypted.");
  return previous;
}

export function decryptField(
  payload: string,
  ring: KeyRing,
  accountId: string,
  field: VaultField,
): string {
  const buffer = decodePayload(payload);
  const keyVersion = buffer.readUInt16BE(1);
  assertVersion(keyVersion);
  const nonce = buffer.subarray(3, 3 + NONCE_BYTES);
  const tag = buffer.subarray(3 + NONCE_BYTES, HEADER_BYTES);
  const ciphertext = buffer.subarray(HEADER_BYTES);
  const key = keyForVersion(ring, keyVersion);
  assertKey(key);

  try {
    const decipher = createDecipheriv(ALGORITHM, key, nonce, {
      authTagLength: TAG_BYTES,
    });
    decipher.setAAD(aad(accountId, field, keyVersion));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
    if (plaintext.length === 0) {
      throw new Error("Credential could not be decrypted.");
    }
    return plaintext;
  } catch (error) {
    if (error instanceof Error && error.message === "Credential could not be decrypted.") {
      throw error;
    }
    throw new Error("Credential could not be decrypted.");
  }
}

export function reencryptField(
  payload: string,
  ring: KeyRing,
  accountId: string,
  field: VaultField,
): string {
  const plaintext = decryptField(payload, ring, accountId, field);
  return encryptField({
    key: ring.current.key,
    keyVersion: ring.current.version,
    accountId,
    field,
    plaintext,
  });
}

export function decodeVaultKey(encoded: string): Buffer {
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) {
    throw new Error("A vault key must decode to 32 bytes.");
  }
  return key;
}

export function parseKeyRing(source: {
  currentKey: string | undefined;
  currentVersion: string | undefined;
  previous: string | undefined;
}): KeyRing {
  if (!source.currentKey) {
    throw new Error("CREDENTIAL_VAULT_KEY is not configured.");
  }
  const version = Number(source.currentVersion ?? "1");
  assertVersion(version);
  const current = decodeVaultKey(source.currentKey);
  const previous = new Map<number, Buffer>();

  if (source.previous && source.previous.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(source.previous);
    } catch {
      throw new Error("CREDENTIAL_VAULT_PREVIOUS_KEYS must be a JSON object.");
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("CREDENTIAL_VAULT_PREVIOUS_KEYS must be a JSON object.");
    }
    for (const [rawVersion, rawKey] of Object.entries(parsed)) {
      const previousVersion = Number(rawVersion);
      assertVersion(previousVersion);
      if (previousVersion === version) {
        throw new Error("A previous vault key cannot reuse the current version.");
      }
      if (typeof rawKey !== "string") {
        throw new Error("Previous vault keys must be base64 strings.");
      }
      previous.set(previousVersion, decodeVaultKey(rawKey));
    }
  }

  return { current: { version, key: current }, previous };
}
