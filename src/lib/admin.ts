// Server-only helpers for the owner-only admin API-keys panel.
// Never import this module from client components: it reads the database
// and decides who the owner is. No secret value ever leaves this module
// except masked, for display.
import "server-only";

import { auth, currentUser } from "@clerk/nextjs/server";

import { prisma } from "./db";
import { SUPPORTED_API_KEYS, type ApiKeySource } from "./apiKeys";
import { decryptApiKey, maskApiKey } from "./apiKeyCrypto";

/** The owner's email, from the ADMIN_EMAIL env var. Null when unset. */
export function getAdminEmail(): string | null {
  const value = process.env.ADMIN_EMAIL?.trim();
  return value ? value : null;
}

/**
 * True only when the signed-in user's primary email matches ADMIN_EMAIL
 * (case-insensitive). False when ADMIN_EMAIL is unset, when nobody is
 * signed in, or when the user has no email on file. Never throws.
 */
export async function isOwner(): Promise<boolean> {
  const adminEmail = getAdminEmail();
  if (!adminEmail) return false;
  try {
    const { userId } = await auth();
    if (!userId) return false;
    const user = await currentUser();
    const email =
      user?.primaryEmailAddress?.emailAddress ??
      user?.emailAddresses?.[0]?.emailAddress;
    return !!email && email.trim().toLowerCase() === adminEmail.toLowerCase();
  } catch {
    return false;
  }
}

export interface DbStatus {
  /** DATABASE_URL is set at all. */
  configured: boolean;
  /** A query against the database just succeeded. */
  reachable: boolean;
}

/** Cheap liveness check: does the database answer right now? */
export async function getDbStatus(): Promise<DbStatus> {
  if (!process.env.DATABASE_URL) {
    return { configured: false, reachable: false };
  }
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { configured: true, reachable: true };
  } catch {
    return { configured: true, reachable: false };
  }
}

/** True when SETTINGS_ENCRYPTION_KEY is a valid 64-hex-char key. */
export function isEncryptionConfigured(): boolean {
  const hex = process.env.SETTINGS_ENCRYPTION_KEY;
  return !!hex && /^[0-9a-fA-F]{64}$/.test(hex);
}

/** Keys for which the panel offers a real server-side verification call. */
export const TESTABLE_API_KEYS: ReadonlySet<string> = new Set([
  "GEMINI_API_KEY",
  "CLOUDFLARE_API_TOKEN",
  "REPLICATE_API_TOKEN",
  "STRIPE_SECRET_KEY",
]);

export interface AdminKeySummary {
  env: string;
  label: string;
  hint: string;
  /** True for keys that are public by design (still shown masked). */
  isPublic: boolean;
  source: ApiKeySource;
  /** Masked value (e.g. "r8_…Ab12") when a DB row exists and decrypts. */
  masked: string | null;
  /** A DB row exists but its value could not be decrypted — re-enter it. */
  storedUnreadable: boolean;
  /** Whether a real server-side Test/Verify call exists for this key. */
  testable: boolean;
}

/**
 * One summary per SUPPORTED_API_KEYS entry: where the key currently comes
 * from and, when stored in the DB, its masked value. Full values are
 * never included. Falls back to env-only status when the DB is absent
 * or unreachable.
 */
export async function getAdminKeySummaries(): Promise<AdminKeySummary[]> {
  const stored = new Map<string, string>();
  if (process.env.DATABASE_URL) {
    try {
      const rows = await prisma.adminApiKey.findMany({
        select: { key: true, valueEnc: true },
      });
      for (const row of rows) stored.set(row.key, row.valueEnc);
    } catch {
      // Database unreachable: fall through to env-only status below.
    }
  }

  return SUPPORTED_API_KEYS.map((def) => {
    const valueEnc = stored.get(def.env);
    if (valueEnc !== undefined) {
      let masked: string | null = null;
      let storedUnreadable = false;
      try {
        masked = maskApiKey(decryptApiKey(valueEnc));
      } catch {
        storedUnreadable = true;
      }
      return {
        env: def.env,
        label: def.label,
        hint: def.hint,
        isPublic: def.public ?? false,
        source: "db" as const,
        masked,
        storedUnreadable,
        testable: TESTABLE_API_KEYS.has(def.env),
      };
    }
    return {
      env: def.env,
      label: def.label,
      hint: def.hint,
      isPublic: def.public ?? false,
      source: (process.env[def.env] ? "env" : "missing") as ApiKeySource,
      masked: null,
      storedUnreadable: false,
      testable: TESTABLE_API_KEYS.has(def.env),
    };
  });
}
