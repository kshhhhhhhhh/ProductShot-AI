import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  // Check required env vars at runtime. Stripe is NOT part of this gate:
  // payments are irrelevant to generation — only the generation keys
  // (Replicate, UploadThing) matter here.
  if (!process.env.REPLICATE_API_TOKEN || !process.env.UPLOADTHING_SECRET) {
    console.warn("Required environment variables not configured")
    return NextResponse.json(
      {
        error:
          "Image generation isn't set up yet — the service keys (Replicate, UploadThing) are not configured on this deployment.",
      },
      { status: 503 }
    )
  }

  try {
    // Dynamic imports to avoid build-time issues
    const { prisma } = await import("@/lib/db")
    const { inngest } = await import("@/lib/inngest-client")
    const { canGenerate } = await import("@/lib/stripe")
    const { utapi } = await import("@/lib/uploadthing")
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
    })

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    if (!canGenerate(user.plan as any, user.generationsUsed)) {
      return NextResponse.json(
        { error: "Generation limit reached. Please upgrade your plan." },
        { status: 403 }
      )
    }

    const formData = await request.formData()
    const file = formData.get("image") as File
    const settingsJson = formData.get("settings") as string

    if (!file) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 })
    }

    const settings = JSON.parse(settingsJson || "{}")

    const uploadResult = await utapi.uploadFiles(file)

    if (uploadResult.error) {
      return NextResponse.json({ error: "Failed to upload image" }, { status: 500 })
    }

    const imageUrl = uploadResult.data.url

    const generation = await prisma.generation.create({
      data: {
        userId: user.id,
        prompt: settings.prompt || "",
        negativePrompt: settings.negativePrompt,
        settings: {
          aspectRatio: settings.aspectRatio || "1:1",
          numImages: settings.numImages || 4,
          guidanceScale: settings.guidanceScale || 7.5,
          numInferenceSteps: settings.numInferenceSteps || 30,
          seed: settings.seed || -1,
          backgroundStyle: settings.backgroundStyle || "studio",
        },
        inputImageUrl: imageUrl,
        outputImageUrls: [],
        status: "PENDING",
        creditsUsed: settings.numImages || 4,
      },
    })

    await inngest.send({
      name: "generation/process",
      data: {
        generationId: generation.id,
        input: {
          prompt: settings.prompt || "",
          negativePrompt: settings.negativePrompt,
          imageUrl,
          aspectRatio: settings.aspectRatio,
          numImages: settings.numImages,
          guidanceScale: settings.guidanceScale,
          numInferenceSteps: settings.numInferenceSteps,
          seed: settings.seed,
          controlNetConditioningScale: 0.8,
        },
      },
    })

    return NextResponse.json({ generationId: generation.id })
  } catch (error) {
    console.error("Generation error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}