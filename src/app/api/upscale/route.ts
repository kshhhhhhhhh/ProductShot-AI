// POST /api/upscale — genuine upscaling via Replicate Real-ESRGAN.
//
// Takes a generated image URL and returns a genuinely upscaled image.
// Scale 2 of a 1024px image → 2048px ("HD"); scale 4 → 4096px
// (genuine 4K width). The response reports the real output dimensions
// read back from the upscaled file's header, plus whether they were
// verified — a 768px image is never relabelled as 4K.
//
// Upscaling is a post-processing export step, not a generation, so it
// does NOT consume generation credits and is not subject to the FREE
// monthly limit. It does need a Replicate key (503 otherwise).
import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { getApiKey } from "@/lib/apiKeys"
import { getReplicateClient } from "@/lib/replicate"
import { upscaleImage, clampUpscaleScale } from "@/lib/upscale"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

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
  const { imageUrl, scale, faceEnhance } = (body ?? {}) as {
    imageUrl?: unknown
    scale?: unknown
    faceEnhance?: unknown
  }

  if (typeof imageUrl !== "string" || !/^https?:\/\//.test(imageUrl)) {
    return NextResponse.json(
      { error: "imageUrl must be an http(s) URL of a generated image." },
      { status: 400 }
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

  try {
    const client = getReplicateClient(token)
    const result = await upscaleImage(
      client,
      imageUrl,
      clampUpscaleScale(scale),
      faceEnhance === true
    )

    return NextResponse.json({
      url: result.url,
      width: result.width,
      height: result.height,
      scale: result.scale,
      dimensionsVerified: result.dimensionsVerified,
      // Only call it 4K when the measured width really is 4K-class.
      label:
        result.dimensionsVerified && result.width >= 3840
          ? "4K"
          : result.dimensionsVerified && result.width >= 1920
            ? "HD"
            : `${result.scale}x upscale`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upscale failed"
    console.error("Upscale failed:", message)
    return NextResponse.json(
      { error: `Upscale failed: ${message}` },
      { status: 502 }
    )
  }
}
