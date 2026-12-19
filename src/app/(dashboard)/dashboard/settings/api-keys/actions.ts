// Server actions for the owner-only admin API-keys panel.
// Every action re-checks ownership. Full key values are never returned
// to the browser and never logged — only the env-var name is logged.
"use server";

import { revalidatePath } from "next/cache";
import Stripe from "stripe";

import { prisma } from "@/lib/db";
import { encryptApiKey } from "@/lib/apiKeyCrypto";
import { getApiKey, SUPPORTED_API_KEYS } from "@/lib/apiKeys";
import {
  getDbStatus,
  isEncryptionConfigured,
  isOwner,
} from "@/lib/admin";

const API_KEYS_PATH = "/dashboard/settings/api-keys";
const MAX_VALUE_LENGTH = 4096;

export interface AdminActionState {
  ok: boolean;
  message: string;
}

export interface TestKeyResult extends AdminActionState {
  /** False when no real check exists for this key (honest "not available"). */
  checked: boolean;
}

function isSupportedKey(env: unknown): env is string {
  return (
    typeof env === "string" &&
    SUPPORTED_API_KEYS.some((def) => def.env === env)
  );
}

function notFoundState(): AdminActionState {
  // Deliberately the same wording a missing page gives: do not leak that
  // the panel exists to anyone who is not the owner.
  return { ok: false, message: "Not found." };
}

/** Save (create/update) one provider key, encrypted, in AdminApiKey. */
export async function saveApiKey(
  _prevState: AdminActionState | null,
  formData: FormData
): Promise<AdminActionState> {
  if (!(await isOwner())) return notFoundState();

  const env = formData.get("env");
  const rawValue = formData.get("value");
  if (!isSupportedKey(env)) {
    return { ok: false, message: "Unknown key." };
  }
  if (typeof rawValue !== "string" || rawValue.trim().length === 0) {
    return { ok: false, message: "Enter a value before saving." };
  }
  const value = rawValue.trim();
  if (value.length > MAX_VALUE_LENGTH) {
    return { ok: false, message: "That value is too long to save." };
  }

  const db = await getDbStatus();
  if (!db.reachable) {
    return {
      ok: false,
      message:
        "Database not connected — install Neon Postgres in Vercel to store keys here. Until then keys can only come from Vercel env vars.",
    };
  }
  if (!isEncryptionConfigured()) {
    return {
      ok: false,
      message:
        "SETTINGS_ENCRYPTION_KEY is not set — add a 64-hex-character key to your Vercel env vars before keys can be saved here.",
    };
  }

  try {
    const valueEnc = encryptApiKey(value);
    await prisma.adminApiKey.upsert({
      where: { key: env },
      update: { valueEnc },
      create: { key: env, valueEnc },
    });
  } catch (error) {
    console.error(`Failed to save AdminApiKey row for ${env}:`, error);
    return {
      ok: false,
      message: "Could not save the key. Please try again.",
    };
  }

  revalidatePath(API_KEYS_PATH);
  return { ok: true, message: "Saved. This value now overrides the env var." };
}

/** Delete a stored key so the app falls back to the Vercel env var. */
export async function deleteApiKey(
  _prevState: AdminActionState | null,
  formData: FormData
): Promise<AdminActionState> {
  if (!(await isOwner())) return notFoundState();

  const env = formData.get("env");
  if (!isSupportedKey(env)) {
    return { ok: false, message: "Unknown key." };
  }

  const db = await getDbStatus();
  if (!db.reachable) {
    return {
      ok: false,
      message:
        "Database not connected — there is nothing stored here to remove.",
    };
  }

  try {
    await prisma.adminApiKey.deleteMany({ where: { key: env } });
  } catch (error) {
    console.error(`Failed to delete AdminApiKey row for ${env}:`, error);
    return {
      ok: false,
      message: "Could not remove the key. Please try again.",
    };
  }

  revalidatePath(API_KEYS_PATH);
  return {
    ok: true,
    message: "Removed. The app will now use the Vercel env var, if one is set.",
  };
}

/**
 * Verify a key server-side with a cheap read-only provider call.
 * Replicate: authenticated list-models request. Stripe: retrieve the
 * balance (read-only, no arguments).
 * honestly instead of faking a success. The key value is never returned
 * or logged.
 */
export async function testApiKey(env: string): Promise<TestKeyResult> {
  if (!(await isOwner())) {
    return { ok: false, checked: false, message: "Not found." };
  }
  if (!isSupportedKey(env)) {
    return { ok: false, checked: false, message: "Unknown key." };
  }
  if (env !== "REPLICATE_API_TOKEN" && env !== "STRIPE_SECRET_KEY" && env !== "GEMINI_API_KEY" && env !== "CLOUDFLARE_API_TOKEN") {
    return {
      ok: false,
      checked: false,
      message:
        "Automatic check not available for this key — there is no cheap read-only check for it. The value is saved and will be used when the feature runs.",
    };
  }

  const value = await getApiKey(env);
  if (!value) {
    return {
      ok: false,
      checked: true,
      message: "No key is set, so there is nothing to test.",
    };
  }

  if (env === "REPLICATE_API_TOKEN") {
    try {
      const response = await fetch("https://api.replicate.com/v1/models", {
        headers: { Authorization: `Bearer ${value}` },
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok) {
        return {
          ok: true,
          checked: true,
          message: "Replicate accepted the token.",
        };
      }
      if (response.status === 401) {
        return {
          ok: false,
          checked: true,
          message: "Replicate rejected the token — it is invalid or revoked.",
        };
      }
      return {
        ok: false,
        checked: true,
        message: `Replicate returned HTTP ${response.status} — try again in a moment.`,
      };
    } catch {
      return {
        ok: false,
        checked: true,
        message: "Could not reach Replicate — check your connection and try again.",
      };
    }
  }

  if (env === "CLOUDFLARE_API_TOKEN") {
    try {
      const response = await fetch(
        "https://api.cloudflare.com/client/v4/user/tokens/verify",
        {
          headers: { Authorization: `Bearer ${value}` },
          signal: AbortSignal.timeout(15000),
        }
      );
      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        result?: { status?: string };
      };
      if (response.ok && data.success && data.result?.status === "active") {
        const accountId = await getApiKey("CLOUDFLARE_ACCOUNT_ID");
        return {
          ok: true,
          checked: true,
          message: accountId
            ? "Cloudflare accepted the token and it is active. Account ID is also set — the free FLUX engine is ready."
            : "Cloudflare accepted the token and it is active. Now also save your Cloudflare account ID above — the engine needs both.",
        };
      }
      return {
        ok: false,
        checked: true,
        message:
          "Cloudflare rejected the token — it is invalid, expired, or missing Workers AI permission.",
      };
    } catch {
      return {
        ok: false,
        checked: true,
        message: "Could not reach Cloudflare — check your connection and try again.",
      };
    }
  }

  if (env === "GEMINI_API_KEY") {
    try {
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3",
        {
          headers: { "x-goog-api-key": value },
          signal: AbortSignal.timeout(15000),
        }
      );
      if (response.ok) {
        return {
          ok: true,
          checked: true,
          message:
            "Gemini accepted the key and the Nano Banana 3 model is available. Image generation also needs billing enabled on the project.",
        };
      }
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        return {
          ok: false,
          checked: true,
          message:
            "Gemini rejected the key — it is invalid, or billing/API access is not enabled on its project.",
        };
      }
      return {
        ok: false,
        checked: true,
        message: `Gemini returned HTTP ${response.status} — try again in a moment.`,
      };
    } catch {
      return {
        ok: false,
        checked: true,
        message: "Could not reach Gemini — check your connection and try again.",
      };
    }
  }

  // STRIPE_SECRET_KEY
  try {
    const stripe = new Stripe(value, {
      apiVersion: "2026-11-18.endive",
      typescript: true,
    });
    await stripe.balance.retrieve();
    return {
      ok: true,
      checked: true,
      message: "Stripe accepted the secret key.",
    };
  } catch (error) {
    if (error instanceof Stripe.errors.StripeAuthenticationError) {
      return {
        ok: false,
        checked: true,
        message: "Stripe rejected the secret key — it is invalid or revoked.",
      };
    }
    const detail =
      error instanceof Error ? error.message : "Unknown error";
    return {
      ok: false,
      checked: true,
      message: `Stripe check failed: ${detail.slice(0, 160)}`,
    };
  }
}
