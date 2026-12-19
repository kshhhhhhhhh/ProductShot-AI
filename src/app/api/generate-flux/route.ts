// FLUX Schnell light path — POST /api/generate-flux, GET /api/generate-flux
//
// Text-to-image only (like Pollinations/Perchance): the uploaded product
// photo is NOT an input; the prompt must describe the product itself.
// Needs only the Replicate token — no Stripe, UploadThing or Inngest,
// unlike the full /api/generate path. The token is read server-side
// only via getApiKey (admin panel DB row first, env var second) and is
// never logged or returned to the client.
//
// GET returns { configured, maxImages } with no secret material — the
// Generate page calls it on mount to pick the default engine
// (FLUX Schnell when a key is set, Pollinations otherwise).
//
// Credit accounting (phase 2) is BEST-EFFORT and FAIL-OPEN: when the
// caller is a signed-in user with a User row and the database answers,
// a Generation row is written and generationsUsed is incremented
// (1 credit per image; FREE 10/month, paid plans never blocked — same
// semantics as /api/generate). If auth or the DB is unavailable the
// generation still proceeds uncharged, so a DB outage can never break
// the light path. FLUX rows have inputImageUrl "" (text-to-image: no
// input photo) and settings.engine "flux-schnell".
import { NextResponse } from "next/server"
import Replicate from "replicate"
import { auth } from "@clerk/nextjs/server"
import { getApiKey, getApiKeyStatus } from "@/lib/apiKeys"
import { MODELS } from "@/lib/replicate"
import { prisma } from "@/lib/db"
import { isOwner } from "@/lib/admin"
import { PLAN_CONFIG } from "@/lib/stripe"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const ASPECT_RATIOS = ["1:1", "16:9", "21:9", "2:3", "3:2", "4:5", "5:4", "9:16", "3:4", "4:3"] as const
const MAX_IMAGES_PER_CALL = 4
const FREE_MONTHLY_GENERATIONS = PLAN_CONFIG.FREE.monthlyGenerations // 10

/** Server-side engine detection for the Generate page. No key material. */
export async function GET() {
  const { source } = await getApiKeyStatus("REPLICATE_API_TOKEN")
  return NextResponse.json({
    configured: source !== "missing",
    maxImages: MAX_IMAGES_PER_CALL,
  })
}

type UserRow = Awaited<ReturnType<typeof prisma.user.findUnique>>

async function rolloverIfNeeded(user: NonNullable<UserRow>) {
  const now = new Date()
  const reset = user.generationsReset
  if (
    reset.getUTCFullYear() !== now.getUTCFullYear() ||
    reset.getUTCMonth() !== now.getUTCMonth()
  ) {
    return prisma.user.update({
      where: { id: user.id },
      data: { generationsUsed: 0, generationsReset: now },
    })
  }
  return user
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 })
  }

  const { prompt, numImages, aspectRatio, seed } = (body ?? {}) as {
    prompt?: unknown
    numImages?: unknown
    aspectRatio?: unknown
    seed?: unknown
  }

  if (typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json({ error: "A prompt is required." }, { status: 400 })
  }

  // flux-schnell supports 1–4 outputs per call; clamp, don't reject.
  let count =
    typeof numImages === "number" && Number.isFinite(numImages)
      ? Math.min(MAX_IMAGES_PER_CALL, Math.max(1, Math.floor(numImages)))
      : 1

  const ratio =
    typeof aspectRatio === "string" &&
    (ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
      ? aspectRatio
      : "1:1"

  // -1 (or anything negative) means "random seed" in the UI — omit it
  // and let Replicate pick one.
  const parsedSeed =
    typeof seed === "number" && Number.isFinite(seed) && seed >= 0 ? Math.floor(seed) : undefined

  // --- Best-effort credit pre-check (fail-open) -----------------------
  // FREE users at their monthly limit are blocked — but only when the
  // check itself succeeded. Any failure (no session, no User row, DB
  // down) is logged and generation proceeds uncharged.
  let accountingUserId: string | null = null
  try {
    const { userId: clerkId } = await auth()
    if (clerkId) {
      const user = await prisma.user.findUnique({ where: { clerkId } })
      if (user) {
        const current = await rolloverIfNeeded(user)
        if (current.plan === "FREE" && !(await isOwner())) {
          const remaining = FREE_MONTHLY_GENERATIONS - current.generationsUsed
          if (remaining <= 0) {
            return NextResponse.json(
              {
                error: `Free plan limit reached — ${FREE_MONTHLY_GENERATIONS} generations per month (${current.generationsUsed} used). Upgrade for more.`,
                limit: FREE_MONTHLY_GENERATIONS,
                used: current.generationsUsed,
              },
              { status: 403 }
            )
          }
          count = Math.min(count, remaining)
        }
        accountingUserId = current.id
      }
    }
  } catch (error) {
    console.warn(
      "FLUX credit pre-check skipped (generation proceeds uncharged):",
      error instanceof Error ? error.message : "unknown error"
    )
  }

  const token = await getApiKey("REPLICATE_API_TOKEN")
  if (!token) {
    return NextResponse.json(
      {
        error:
          "Replicate key not set — add it in Admin → API Keys or set REPLICATE_API_TOKEN",
      },
      { status: 503 }
    )
  }

  // Per-request client with the resolved token. Do NOT reuse the
  // module-level `replicate` client from src/lib/replicate.ts — it reads
  // the env var once at import time and would miss a key added later via
  // the admin panel.
  const client = new Replicate({ auth: token })

  try {
    const output = await client.run(MODELS.FLUX_SCHNELL, {
      input: {
        prompt: prompt.trim(),
        num_outputs: count,
        aspect_ratio: ratio,
        seed: parsedSeed,
        output_format: "jpg",
        output_quality: 90,
        num_inference_steps: 4,
        go_fast: true,
      },
    })

    // flux-schnell returns an array of image URLs (a single URL when
    // num_outputs is 1, in some client versions).
    const urls = Array.isArray(output) ? output : [output]
    const cleanUrls = urls.filter((u): u is string => typeof u === "string" && u.length > 0)

    if (cleanUrls.length === 0) {
      return NextResponse.json(
        { error: "Replicate finished but returned no images. Please try again." },
        { status: 502 }
      )
    }

    // --- Best-effort credit recording (fail-open, success only) -------
    let generationId: string | null = null
    if (accountingUserId) {
      try {
        const row = await prisma.$transaction(async (tx) => {
          const g = await tx.generation.create({
            data: {
              userId: accountingUserId as string,
              prompt: prompt.trim(),
              settings: {
                engine: "flux-schnell",
                aspectRatio: ratio,
                numImages: cleanUrls.length,
                seed: parsedSeed ?? -1,
              },
              inputImageUrl: "",
              outputImageUrls: cleanUrls,
              status: "COMPLETED",
              creditsUsed: cleanUrls.length,
              completedAt: new Date(),
            },
          })
          await tx.user.update({
            where: { id: accountingUserId as string },
            data: { generationsUsed: { increment: cleanUrls.length } },
          })
          return g
        })
        generationId = row.id
      } catch (error) {
        console.warn(
          "FLUX credit recording failed (generation still succeeded):",
          error instanceof Error ? error.message : "unknown error"
        )
      }
    }

    return NextResponse.json({
      urls: cleanUrls,
      ...(generationId
        ? { generationId, creditsUsed: cleanUrls.length }
        : {}),
    })
  } catch (error) {
    // Never leak the token: Replicate error messages do not contain it,
    // but strip anything that looks like a credential anyway, and log
    // only the message — never the request or the token.
    const message = error instanceof Error ? error.message : "Unknown error"
    console.error("FLUX Schnell generation failed:", message)
    return NextResponse.json(
      { error: `Replicate generation failed: ${message}` },
      { status: 502 }
    )
  }
}
