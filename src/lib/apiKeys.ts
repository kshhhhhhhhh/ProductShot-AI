// Server-only: read owner-level provider API keys.
// Priority: AdminApiKey row in the database (entered via the admin panel)
// first, matching Vercel env var second. Never import this module from
// client components — it touches the database and decrypted secrets.
// Values are never logged anywhere in this module.
import "server-only";

import { prisma } from "./db";
import { decryptApiKey } from "./apiKeyCrypto";

export type ApiKeySource = "db" | "env" | "missing";

export interface ApiKeyDef {
  /** Exact env-var name, also the AdminApiKey.key value. */
  env: string;
  label: string;
  hint: string;
  /** True for keys that are public by design (safe to show, still masked). */
  public?: boolean;
}

/** Keys the admin panel manages. Keep in sync with the env vars the code reads. */
export const SUPPORTED_API_KEYS: ApiKeyDef[] = [
  {
    env: "GEMINI_API_KEY",
    label: "Google Gemini API key",
    hint: "Enables the Gemini Nano Banana 3 engine — re-shoots your uploaded product photo in a new scene (about $0.05/image at 2K). Create one at aistudio.google.com → API keys; billing must be enabled on the project (no free API tier for image generation).",
  },
  {
    env: "CLOUDFLARE_ACCOUNT_ID",
    label: "Cloudflare account ID",
    hint: "Enables the free Cloudflare FLUX engine (with the API token below). From the Cloudflare dashboard home page, right sidebar, or Workers & Pages overview. Free account, no card needed.",
  },
  {
    env: "CLOUDFLARE_API_TOKEN",
    label: "Cloudflare API token (Workers AI)",
    hint: "API token with Workers AI permission. Create at dash.cloudflare.com → My Profile → API Tokens → Create Token. Free tier: about 90 photo edits/day, no watermark.",
  },
  {
    env: "REPLICATE_API_TOKEN",
    label: "Replicate API token",
    hint: "Enables the fast FLUX Schnell image engine. Create one at replicate.com → API tokens (billing must be enabled).",
  },
  {
    env: "STRIPE_SECRET_KEY",
    label: "Stripe secret key",
    hint: "Enables paid checkout and subscriptions. From the Stripe dashboard → Developers → API keys.",
  },
  {
    env: "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
    label: "Stripe publishable key",
    hint: "Public key used by the checkout form in the browser. From the same Stripe API keys page.",
    public: true,
  },
  {
    env: "STRIPE_WEBHOOK_SECRET",
    label: "Stripe webhook secret",
    hint: "Verifies Stripe webhook events. From Stripe → Developers → Webhooks → your endpoint.",
  },
  {
    env: "UPLOADTHING_TOKEN",
    label: "UploadThing token (v7)",
    hint: "The v7 token the upload route needs — paste it from the UploadThing dashboard (API Keys → token, a base64 value). The old v6 secret below is not accepted by UploadThing v7.",
  },
  {
    env: "UPLOADTHING_SECRET",
    label: "UploadThing secret",
    hint: "Legacy v6 secret — kept as a fallback only. UploadThing v7 needs the token above; a secret stored here will be rejected as an invalid token.",
  },
  {
    env: "INNGEST_EVENT_KEY",
    label: "Inngest event key",
    hint: "Enables background generation jobs. From the Inngest dashboard.",
  },
  {
    env: "INNGEST_SIGNING_KEY",
    label: "Inngest signing key",
    hint: "Verifies Inngest webhook requests. From the Inngest dashboard.",
  },
];

/**
 * Read one provider key: database (admin panel) first, env var second.
 * Returns null when neither is set. If the DB is unreachable or a stored
 * value cannot be decrypted, falls back to the env var (never throws for
 * a single key — callers decide what "missing" means for their feature).
 */
export async function getApiKey(envName: string): Promise<string | null> {
  if (process.env.DATABASE_URL) {
    try {
      const row = await prisma.adminApiKey.findUnique({ where: { key: envName } });
      if (row) {
        try {
          return decryptApiKey(row.valueEnc);
        } catch {
          // Corrupt/tampered row or missing encryption key: fall through to env.
          console.error(`AdminApiKey row for ${envName} could not be decrypted.`);
        }
      }
    } catch {
      // Database unreachable (e.g. Neon not connected yet): fall through to env.
    }
  }
  return process.env[envName] ?? null;
}

/** Where a key currently comes from, without revealing the value. */
export async function getApiKeyStatus(
  envName: string
): Promise<{ source: ApiKeySource }> {
  if (process.env.DATABASE_URL) {
    try {
      const row = await prisma.adminApiKey.findUnique({
        where: { key: envName },
        select: { id: true },
      });
      if (row) return { source: "db" };
    } catch {
      // Fall through to env check.
    }
  }
  return { source: process.env[envName] ? "env" : "missing" };
}
