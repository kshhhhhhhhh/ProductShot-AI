// POST /api/generate — the full photo-using path, end to end.
//
// UploadThing upload of the product photo → Replicate SDXL ControlNet
// (img2img, the uploaded photo IS the input) → results saved as a
// Generation row in the database.
//
// Keys are resolved per request with getApiKey() (admin-panel DB row
// first, Vercel env var second) — nothing here hard-requires env vars
// to be present at boot. Missing Replicate key → 503 telling the user
// to add it in Admin → API Keys. Missing UploadThing token → 503.
// Inngest is NOT required: the job runs inline in this request (no
// background queue), so it works with no Inngest keys at all. The
// trade-off is the Vercel function limit (maxDuration 60s below) —
// SDXL usually finishes inside that; if it does not, the Generation
// row stays PROCESSING and the user can see it in History.
//
// ---------------------------------------------------------------------------
// CREDIT SEMANTICS (canonical copy — the variations route duplicates
// this logic inline; src/lib/credits.ts is owned by the dashboard
// worker and must not be created here):
// - 1 credit = 1 generated image.
// - FREE plan: 10 images/month (PLAN_CONFIG.FREE.monthlyGenerations).
//   The limit is checked BEFORE generation; exceeding it returns 403.
// - PRO / BUSINESS / ENTERPRISE: never blocked by this check.
// - Monthly rollover: if the user's generationsReset is not in the
//   current calendar month, generationsUsed resets to 0 first (the
//   monthly cron does the same on the 1st; this covers missed runs).
// - On success only: Generation.creditsUsed = images produced and
//   User.generationsUsed += images produced. On failure nothing is
//   charged and the Generation row is FAILED with the error message.
// - Pollinations / Perchance run client-side with no DB row and no
//   credits — unchanged.
// ---------------------------------------------------------------------------
import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { isOwner } from "@/lib/admin"
import { getApiKey } from "@/lib/apiKeys"
import { getReplicateClient, generateProductPhotos, SDXL_MAX_OUTPUTS_PER_CALL } from "@/lib/replicate"
import { getUtapi } from "@/lib/uploadthing"
import { PLAN_CONFIG } from "@/lib/stripe"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
// SDXL ControlNet takes ~20–60s for 4 images; Vercel Hobby caps
// functions at 60s. (Pro plans allow more — raise this if the plan
// allows it.)
export const maxDuration = 60

const FREE_MONTHLY_GENERATIONS = PLAN_CONFIG.FREE.monthlyGenerations // 10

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

const ASPECT_RATIOS = ["1:1", "3:4", "4:3", "9:16", "16:9"] as const

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const user = await prisma.user.findUnique({ where: { clerkId: userId } })
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  // --- Credit gate (FREE only; paid plans are never blocked) --------
  const currentUser = await rolloverIfNeeded(user)
  if (
    currentUser.plan === "FREE" &&
    !(await isOwner()) &&
    currentUser.generationsUsed >= FREE_MONTHLY_GENERATIONS
  ) {
    return NextResponse.json(
      {
        error: `Free plan limit reached — ${FREE_MONTHLY_GENERATIONS} generations per month. Upgrade for more.`,
        limit: FREE_MONTHLY_GENERATIONS,
        used: currentUser.generationsUsed,
      },
      { status: 403 }
    )
  }

  // --- Resolve keys per request (DB first, env second) --------------
  const replicateToken = await getApiKey("REPLICATE_API_TOKEN")
  if (!replicateToken) {
    return NextResponse.json(
      {
        error:
          "Replicate key not set — add it in Admin → API Keys or set REPLICATE_API_TOKEN",
      },
      { status: 503 }
    )
  }

  // UploadThing v7 wants UPLOADTHING_TOKEN (base64 JSON). The admin
  // panel stores UPLOADTHING_SECRET, so accept that name too — but a
  // v6-style secret will be rejected by UploadThing's token parser and
  // is reported below as a setup error, not a crash.
  const uploadthingToken =
    (await getApiKey("UPLOADTHING_TOKEN")) ??
    (await getApiKey("UPLOADTHING_SECRET"))
  if (!uploadthingToken) {
    return NextResponse.json(
      {
        error:
          "UploadThing is not set up — add the UploadThing token in Admin → API Keys or set UPLOADTHING_TOKEN",
      },
      { status: 503 }
    )
  }

  // --- Parse the upload ------------------------------------------------
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: "Request must be multipart form data." }, { status: 400 })
  }
  const file = formData.get("image")
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "No product photo provided — upload a JPG, PNG or WebP image." },
      { status: 400 }
    )
  }
  let settings: Record<string, unknown> = {}
  const settingsRaw = formData.get("settings")
  if (typeof settingsRaw === "string" && settingsRaw) {
    try {
      settings = JSON.parse(settingsRaw) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: "Settings must be valid JSON." }, { status: 400 })
    }
  }

  const prompt =
    typeof settings.prompt === "string" && settings.prompt.trim()
      ? settings.prompt.trim()
      : ""
  if (!prompt) {
    return NextResponse.json({ error: "A prompt is required." }, { status: 400 })
  }
  const aspectRatio =
    typeof settings.aspectRatio === "string" &&
    (ASPECT_RATIOS as readonly string[]).includes(settings.aspectRatio)
      ? (settings.aspectRatio as (typeof ASPECT_RATIOS)[number])
      : "1:1"
  const numImagesRaw =
    typeof settings.numImages === "number" && Number.isFinite(settings.numImages)
      ? Math.min(SDXL_MAX_OUTPUTS_PER_CALL, Math.max(1, Math.floor(settings.numImages)))
      : SDXL_MAX_OUTPUTS_PER_CALL
  // A FREE user with 9 of 10 used can only make 1 more image this
  // month — clamp the run to the remaining allowance instead of
  // letting the charge overshoot the cap.
  const remainingAllowance =
    currentUser.plan === "FREE"
      ? Math.max(0, FREE_MONTHLY_GENERATIONS - currentUser.generationsUsed)
      : numImagesRaw
  const numImages =
    currentUser.plan === "FREE"
      ? Math.min(numImagesRaw, remainingAllowance)
      : numImagesRaw
  const negativePrompt =
    typeof settings.negativePrompt === "string" ? settings.negativePrompt : undefined
  const guidanceScale =
    typeof settings.guidanceScale === "number" ? settings.guidanceScale : 7.5
  const numInferenceSteps =
    typeof settings.numInferenceSteps === "number" ? settings.numInferenceSteps : 30
  const seed =
    typeof settings.seed === "number" && Number.isFinite(settings.seed)
      ? Math.floor(settings.seed)
      : -1
  const promptStrength =
    typeof settings.promptStrength === "number" ? settings.promptStrength : undefined

  // --- Upload the photo to UploadThing ---------------------------------
  let imageUrl: string
  try {
    const uploadResult = await getUtapi(uploadthingToken).uploadFiles(file)
    if (uploadResult.error || !uploadResult.data?.url) {
      console.error("UploadThing upload failed:", uploadResult.error?.message)
      return NextResponse.json(
        { error: "Failed to upload the product photo. Please try again." },
        { status: 500 }
      )
    }
    imageUrl = uploadResult.data.url
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed"
    // UploadThing v7 rejects a v6-style secret with "Invalid token".
    if (/invalid token|missing token/i.test(message)) {
      return NextResponse.json(
        {
          error:
            "UploadThing token is invalid — UploadThing v7 needs the UPLOADTHING_TOKEN value from the UploadThing dashboard (a base64 token), not the old secret. Update it in Admin → API Keys.",
        },
        { status: 503 }
      )
    }
    console.error("UploadThing upload failed:", message)
    return NextResponse.json(
      { error: "Failed to upload the product photo. Please try again." },
      { status: 500 }
    )
  }

  // --- Create the Generation row, then run SDXL inline -----------------
  const generation = await prisma.generation.create({
    data: {
      userId: currentUser.id,
      prompt,
      negativePrompt,
      settings: {
        engine: "sdxl-controlnet",
        aspectRatio,
        numImages,
        guidanceScale,
        numInferenceSteps,
        seed,
        promptStrength: promptStrength ?? 0.8,
      },
      inputImageUrl: imageUrl,
      outputImageUrls: [],
      status: "PENDING",
      creditsUsed: 0,
    },
  })

  await prisma.generation.update({
    where: { id: generation.id },
    data: { status: "PROCESSING" },
  })

  try {
    const client = getReplicateClient(replicateToken)
    const result = await generateProductPhotos(
      {
        prompt,
        negativePrompt,
        imageUrl,
        aspectRatio,
        numImages,
        guidanceScale,
        numInferenceSteps,
        seed,
        promptStrength,
      },
      client
    )

    const produced = result.urls.length
    // Success only: charge credits and mark the row complete together.
    await prisma.$transaction([
      prisma.generation.update({
        where: { id: generation.id },
        data: {
          status: "COMPLETED",
          outputImageUrls: result.urls,
          replicatePredictionId: result.predictionId,
          creditsUsed: produced,
          completedAt: new Date(),
        },
      }),
      prisma.user.update({
        where: { id: currentUser.id },
        data: { generationsUsed: { increment: produced } },
      }),
    ])

    return NextResponse.json({
      generationId: generation.id,
      urls: result.urls,
      creditsUsed: produced,
      status: "COMPLETED",
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed"
    console.error("SDXL generation failed:", message)
    await prisma.generation.update({
      where: { id: generation.id },
      data: { status: "FAILED", errorMessage: message },
    })
    // No credits charged on failure.
    return NextResponse.json(
      { error: `Generation failed: ${message}`, generationId: generation.id },
      { status: 502 }
    )
  }
}
