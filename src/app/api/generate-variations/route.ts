// POST /api/generate-variations — "generate more variations".
//
// Takes an existing COMPLETED Generation (SDXL photo path) and produces
// an additional set of up to 4 images from the same product photo +
// prompt, with a new random seed each set, appending the results to the
// SAME Generation row (outputImageUrls grows, creditsUsed grows).
//
// Real limits: SDXL returns at most 4 outputs per call, so one "more"
// action produces at most 4 new images. There is no cap on how many
// "more" actions can run — each one is a fresh set, charged per image.
//
// Credit semantics: identical to /api/generate (see the canonical
// comment there — 1 credit = 1 image, FREE 10/month, paid plans never
// blocked, monthly rollover, charged on success only). The credit
// logic is duplicated inline here on purpose: src/lib/credits.ts is
// owned by the dashboard worker.
import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { isOwner } from "@/lib/admin"
import { getApiKey } from "@/lib/apiKeys"
import {
  getReplicateClient,
  generateProductPhotos,
  SDXL_MAX_OUTPUTS_PER_CALL,
} from "@/lib/replicate"
import { PLAN_CONFIG } from "@/lib/stripe"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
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

function randomSeed(): number {
  return Math.floor(Math.random() * 2_147_483_647)
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 })
  }
  const { generationId, numImages } = (body ?? {}) as {
    generationId?: unknown
    numImages?: unknown
  }
  if (typeof generationId !== "string" || !generationId) {
    return NextResponse.json({ error: "generationId is required." }, { status: 400 })
  }

  const user = await prisma.user.findUnique({ where: { clerkId: userId } })
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const generation = await prisma.generation.findUnique({
    where: { id: generationId },
  })
  if (!generation || generation.userId !== user.id) {
    return NextResponse.json({ error: "Generation not found." }, { status: 404 })
  }
  if (generation.status !== "COMPLETED") {
    return NextResponse.json(
      { error: "More variations can only be generated from a completed generation." },
      { status: 409 }
    )
  }
  if (!generation.inputImageUrl) {
    return NextResponse.json(
      { error: "This generation has no input photo, so variations cannot be made from it." },
      { status: 409 }
    )
  }

  const countRequested =
    typeof numImages === "number" && Number.isFinite(numImages)
      ? Math.min(SDXL_MAX_OUTPUTS_PER_CALL, Math.max(1, Math.floor(numImages)))
      : SDXL_MAX_OUTPUTS_PER_CALL

  // --- Credit gate (FREE only; paid plans are never blocked) --------
  const currentUser = await rolloverIfNeeded(user)
  // Clamp the set to the remaining FREE allowance instead of letting
  // the charge overshoot the cap (e.g. 9/10 used → at most 1 image).
  const owner = await isOwner()
  const remainingAllowance =
    currentUser.plan === "FREE" && !owner
      ? Math.max(0, FREE_MONTHLY_GENERATIONS - currentUser.generationsUsed)
      : countRequested
  if (currentUser.plan === "FREE" && !owner && remainingAllowance <= 0) {
    return NextResponse.json(
      {
        error: `Free plan limit reached — ${FREE_MONTHLY_GENERATIONS} generations per month (${currentUser.generationsUsed} used). Upgrade for more.`,
        limit: FREE_MONTHLY_GENERATIONS,
        used: currentUser.generationsUsed,
      },
      { status: 403 }
    )
  }
  const count =
    currentUser.plan === "FREE" && !owner
      ? Math.min(countRequested, remainingAllowance)
      : countRequested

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

  const settings = (generation.settings ?? {}) as Record<string, unknown>
  const aspectRatio =
    typeof settings.aspectRatio === "string"
      ? (settings.aspectRatio as "1:1" | "3:4" | "4:3" | "9:16" | "16:9")
      : "1:1"

  try {
    const client = getReplicateClient(replicateToken)
    const result = await generateProductPhotos(
      {
        prompt: generation.prompt,
        negativePrompt: generation.negativePrompt ?? undefined,
        imageUrl: generation.inputImageUrl,
        aspectRatio,
        numImages: count,
        guidanceScale:
          typeof settings.guidanceScale === "number" ? settings.guidanceScale : 7.5,
        numInferenceSteps:
          typeof settings.numInferenceSteps === "number"
            ? settings.numInferenceSteps
            : 30,
        // A new random seed every set — that is what makes this a new
        // set of variations rather than the same images again.
        seed: randomSeed(),
        promptStrength:
          typeof settings.promptStrength === "number"
            ? settings.promptStrength
            : 0.8,
      },
      client
    )

    const produced = result.urls.length
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.generation.update({
        where: { id: generation.id },
        data: {
          outputImageUrls: [...generation.outputImageUrls, ...result.urls],
          creditsUsed: { increment: produced },
          completedAt: new Date(),
        },
      })
      await tx.user.update({
        where: { id: currentUser.id },
        data: { generationsUsed: { increment: produced } },
      })
      return row
    })

    return NextResponse.json({
      generationId: generation.id,
      newUrls: result.urls,
      totalUrls: updated.outputImageUrls,
      creditsUsed: updated.creditsUsed,
      status: "COMPLETED",
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed"
    console.error("Variation generation failed:", message)
    // No credits charged on failure; the original row is untouched.
    return NextResponse.json(
      { error: `Variation generation failed: ${message}` },
      { status: 502 }
    )
  }
}
