// Server-only helpers for encrypting owner-level provider API keys at rest.
// The encryption key comes from the SETTINGS_ENCRYPTION_KEY env var
// (64 hex chars = 32 bytes for AES-256-GCM). It is never logged, never sent
// to the browser, and never stored in the database. If the env var is absent,
// encryption is unavailable and the admin panel must refuse to save keys
// (and say so plainly) instead of storing them in plaintext.
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const PREFIX = "v1";

function getEncryptionKey(): Buffer {
  const hex = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!hex) {
    throw new Error(
      "SETTINGS_ENCRYPTION_KEY is not set — API keys cannot be stored encrypted."
    );
  }
  const key = Buffer.from(hex, "hex");
  if (key.length !== 32) {
    throw new Error("SETTINGS_ENCRYPTION_KEY must be 64 hex characters (32 bytes).");
  }
  return key;
}

/** Encrypt a plaintext key. Format: v1:<iv hex>:<auth tag hex>:<ciphertext hex> */
export function encryptApiKey(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("hex"), tag.toString("hex"), data.toString("hex")].join(":");
}

/** Decrypt a payload produced by encryptApiKey. Throws on tamper/version mismatch. */
export function decryptApiKey(payload: string): string {
  const key = getEncryptionKey();
  const [prefix, ivHex, tagHex, dataHex] = payload.split(":");
  if (prefix !== PREFIX || !ivHex || !tagHex || !dataHex) {
    throw new Error("Stored API key has an unsupported format.");
  }
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

/** Mask a key for display, e.g. "r8_...Ab12". Never reveal more than this. */
export function maskApiKey(value: string): string {
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
