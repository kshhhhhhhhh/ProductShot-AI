// Cloudflare FLUX.2 path — POST /api/generate-cloudflare,
// GET /api/generate-cloudflare
//
// Free photo-using engine: when the client sends the uploaded product
// photo (data URL, downscaled to under 512px — the model's input
// limit), FLUX.2 klein 4B re-shoots it in the scene from the prompt.
// Without a photo it generates from text alone. Needs the Cloudflare
// account ID + API token from the admin panel (or env vars); both are
// read server-side via getApiKey and never logged or returned.
//
// GET returns { configured, maxImages } with no secret material — the
// Generate page calls it on mount; when configured, Cloudflare is the
// default engine (free, uses the photo, no watermark).
//
// Output images come back as data: URLs (base64 from Cloudflare).
// Credit accounting mirrors /api/generate-gemini: best-effort and
// fail-open, 1 credit per image on success only; the Generation row
// stores no output URLs, settings.engine is "cloudflare-flux-2-klein".
import { NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getApiKey, getApiKeyStatus } from "@/lib/apiKeys"
import { generateCloudflareImages } from "@/lib/cloudflare"
import { prisma } from "@/lib/db"
import { isOwner } from "@/lib/admin"
import { PLAN_CONFIG } from "@/lib/stripe"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 120

const ASPECT_RATIOS = ["1:1", "16:9", "21:9", "2:3", "3:2", "4:5", "5:4", "9:16", "3:4", "4:3"] as const
const MAX_IMAGES_PER_CALL = 4
const MAX_IMAGE_BASE64_CHARS = 4 * 1024 * 1024 // downscaled photo is small
const FREE_MONTHLY_GENERATIONS = PLAN_CONFIG.FREE.monthlyGenerations // 10

/** Server-side engine detection for the Generate page. No secret material. */
export async function GET() {
  const [account, token] = await Promise.all([
    getApiKeyStatus("CLOUDFLARE_ACCOUNT_ID"),
    getApiKeyStatus("CLOUDFLARE_API_TOKEN"),
  ])
  return NextResponse.json({
    configured: account.source !== "missing" && token.source !== "missing",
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

function parseImageDataUrl(value: unknown): { data: string; mimeType: string } | null {
  if (typeof value !== "string" || !value) return null
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value)
  if (!match) return null
  if (match[2].length > MAX_IMAGE_BASE64_CHARS) return null
  return { mimeType: match[1], data: match[2] }
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 })
  }

  const { prompt, numImages, aspectRatio, imageDataUrl } = (body ?? {}) as {
    prompt?: unknown
    numImages?: unknown
    aspectRatio?: unknown
    imageDataUrl?: unknown
  }

  if (typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json({ error: "A prompt is required." }, { status: 400 })
  }

  let count =
    typeof numImages === "number" && Number.isFinite(numImages)
      ? Math.min(MAX_IMAGES_PER_CALL, Math.max(1, Math.floor(numImages)))
      : 1

  const ratio =
    typeof aspectRatio === "string" &&
    (ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
      ? aspectRatio
      : "1:1"

  const image = parseImageDataUrl(imageDataUrl)
  if (imageDataUrl && !image) {
    return NextResponse.json(
      { error: "The uploaded photo could not be read (use a JPG, PNG or WebP)." },
      { status: 400 }
    )
  }

  // --- Best-effort credit pre-check (fail-open, mirrors Gemini path) --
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
      "Cloudflare credit pre-check skipped (generation proceeds uncharged):",
      error instanceof Error ? error.message : "unknown error"
    )
  }

  const [accountId, apiToken] = await Promise.all([
    getApiKey("CLOUDFLARE_ACCOUNT_ID"),
    getApiKey("CLOUDFLARE_API_TOKEN"),
  ])
  if (!accountId || !apiToken) {
    return NextResponse.json(
      {
        error:
          "Cloudflare is not set up — add the account ID and API token in Admin → API Keys",
      },
      { status: 503 }
    )
  }

  try {
    const { urls } = await generateCloudflareImages({
      accountId,
      apiToken,
      prompt: prompt.trim(),
      image,
      aspectRatio: ratio,
      count,
    })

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
                engine: "cloudflare-flux-2-klein",
                aspectRatio: ratio,
                numImages: urls.length,
                usedPhoto: Boolean(image),
              },
              inputImageUrl: "",
              outputImageUrls: urls,
              status: "COMPLETED",
              creditsUsed: urls.length,
              completedAt: new Date(),
            },
          })
          await tx.user.update({
            where: { id: accountingUserId as string },
            data: { generationsUsed: { increment: urls.length } },
          })
          return g
        })
        generationId = row.id
      } catch (error) {
        console.warn(
          "Cloudflare credit recording failed (generation still succeeded):",
          error instanceof Error ? error.message : "unknown error"
        )
      }
    }

    return NextResponse.json({
      urls,
      ...(generationId ? { generationId, creditsUsed: urls.length } : {}),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error"
    console.error("Cloudflare generation failed:", message)
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
