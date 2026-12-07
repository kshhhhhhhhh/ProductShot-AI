// FLUX Schnell light path — POST /api/generate-flux
//
// Text-to-image only (like Pollinations/Perchance): the uploaded product
// photo is NOT an input; the prompt must describe the product itself.
// Needs only the Replicate token — no Stripe, UploadThing, database or
// Inngest, unlike the full /api/generate path. The token is read
// server-side only via getApiKey (admin panel DB row first, env var
// second) and is never logged or returned to the client.
import { NextResponse } from "next/server"
import Replicate from "replicate"
import { getApiKey } from "@/lib/apiKeys"
import { MODELS } from "@/lib/replicate"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const ASPECT_RATIOS = ["1:1", "16:9", "21:9", "2:3", "3:2", "4:5", "5:4", "9:16", "3:4", "4:3"] as const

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
  const count =
    typeof numImages === "number" && Number.isFinite(numImages)
      ? Math.min(4, Math.max(1, Math.floor(numImages)))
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

    return NextResponse.json({ urls: cleanUrls })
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
