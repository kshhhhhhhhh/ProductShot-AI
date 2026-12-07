import Replicate from "replicate"

export const MODELS = {
  SDXL_CONTROLNET: "stability-ai/sdxl:39ed52f2a78e934b3ba6e2a89f5b1c712de7dfea535525255b1aa35c5565e08b",
  FLUX: "black-forest-labs/flux-dev",
  // FLUX Schnell — the light path for the Generate page: $0.003/image,
  // Apache 2.0 (commercial use OK). Do NOT use MODELS.FLUX (flux-dev)
  // for this path: $0.025/image and a non-commercial licence.
  FLUX_SCHNELL: "black-forest-labs/flux-schnell",
  REMBG: "cjwbw/rembg:fb8af171cfa1616ddcf1242c093f9c46bcada5ad4cf6f2fbe8b81b330ec5c51e",
  // Real-ESRGAN upscaler — verified against Replicate 2026-12-07:
  // input { image, scale (default 4, max 10), face_enhance (default false) },
  // output a single image URL string. Used by src/lib/upscale.ts.
  REAL_ESRGAN: "nightmareai/real-esrgan:b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8",
} as const

/**
 * Build a Replicate client from an explicitly resolved token.
 *
 * Callers must resolve the token per request with getApiKey()
 * (admin-panel DB row first, Vercel env var second) and pass it in —
 * that is the only way a key added later via Admin → API Keys is picked
 * up. Throws a clear error when no token can be resolved; never logs
 * the token.
 */
export function getReplicateClient(token?: string): Replicate {
  const resolved = token ?? process.env.REPLICATE_API_TOKEN
  if (!resolved) {
    throw new Error(
      "Replicate key not set — add it in Admin → API Keys or set REPLICATE_API_TOKEN"
    )
  }
  return new Replicate({ auth: resolved })
}

// ---------------------------------------------------------------------------
// Legacy module-level client (used by src/lib/inngest.ts).
//
// The old code did `new Replicate({ auth: process.env... })` at import
// time, so a missing env token (or a key added later via the admin panel)
// silently produced a client that could never work. This export is now a
// lazy proxy: no client is created at import time, the env token is only
// read on first use, and new code should use getReplicateClient() with a
// per-request resolved token instead.
// ---------------------------------------------------------------------------
let _envClient: Replicate | null = null

function getEnvClient(): Replicate {
  if (!_envClient) {
    _envClient = new Replicate({ auth: process.env.REPLICATE_API_TOKEN })
  }
  return _envClient
}

export const replicate: Replicate = new Proxy({} as Replicate, {
  get(_target, prop) {
    const client = getEnvClient()
    const value = (client as unknown as Record<string | symbol, unknown>)[prop]
    return typeof value === "function"
      ? (value as (...args: unknown[]) => unknown).bind(client)
      : value
  },
})

export interface GenerationInput {
  prompt: string
  negativePrompt?: string
  imageUrl: string
  aspectRatio?: "1:1" | "3:4" | "4:3" | "9:16" | "16:9"
  numImages?: number
  guidanceScale?: number
  numInferenceSteps?: number
  seed?: number
  /**
   * How strongly the prompt transforms the input photo (SDXL
   * `prompt_strength`, 0–1; 1.0 = full destruction of the photo).
   * Default 0.8: the product stays recognisable, the scene changes.
   * The old `controlNetConditioningScale` field is accepted as an alias
   * — it was never a real SDXL input (the schema has no such field) and
   * is ignored by Replicate, so it is mapped onto promptStrength here.
   */
  promptStrength?: number
  /** @deprecated Use promptStrength — same value, correct name. */
  controlNetConditioningScale?: number
}

export interface GenerationOutput {
  urls: string[]
  predictionId: string
  creditsUsed: number
}

/** SDXL returns at most 4 outputs per call (schema: num_outputs 1–4). */
export const SDXL_MAX_OUTPUTS_PER_CALL = 4

/**
 * Photo-using generation: SDXL img2img with the uploaded product photo
 * as the input image. The photo IS used — prompt_strength controls how
 * much of it survives (0.8 default). `client` should be a per-request
 * client from getReplicateClient(); when omitted the lazy env client
 * is used (legacy callers only).
 */
export async function generateProductPhotos(
  input: GenerationInput,
  client?: Replicate
): Promise<GenerationOutput> {
  const {
    prompt,
    negativePrompt = "blurry, low quality, distorted, deformed, ugly, bad anatomy, extra limbs, watermark, text, logo, signature, username, artist name",
    imageUrl,
    aspectRatio = "1:1",
    numImages = 4,
    guidanceScale = 7.5,
    numInferenceSteps = 30,
    seed,
    promptStrength,
    controlNetConditioningScale,
  } = input

  const [width, height] = getDimensions(aspectRatio)
  // Clamp to what the model actually accepts (num_outputs max 4).
  const count = Math.min(
    SDXL_MAX_OUTPUTS_PER_CALL,
    Math.max(1, Math.floor(numImages) || 1)
  )
  const strength = Math.min(
    1,
    Math.max(0, promptStrength ?? controlNetConditioningScale ?? 0.8)
  )

  const api = client ?? getEnvClient()

  const prediction = await api.predictions.create({
    version: MODELS.SDXL_CONTROLNET,
    input: {
      prompt,
      negative_prompt: negativePrompt,
      image: imageUrl,
      width,
      height,
      num_outputs: count,
      guidance_scale: Math.min(50, Math.max(1, guidanceScale)),
      num_inference_steps: Math.min(50, Math.max(1, Math.floor(numInferenceSteps))),
      // SDXL randomises the seed when it is left blank — passing -1
      // (the UI's "random" sentinel) would be taken as a literal seed.
      ...(seed !== undefined && seed >= 0 ? { seed: Math.floor(seed) } : {}),
      prompt_strength: strength,
      // SDXL watermarks outputs by default (apply_watermark: true).
      // ProductShot sells these as the customer's own product photos,
      // so the watermark is disabled; the images are still the user's
      // own product shots, not passed off as real photography.
      apply_watermark: false,
      scheduler: "K_EULER_ANCESTRAL",
    },
  })

  const urls = await waitForPredictionWithClient(api, prediction.id)

  return {
    urls,
    predictionId: prediction.id,
    creditsUsed: urls.length,
  }
}

export async function removeBackground(
  imageUrl: string,
  client?: Replicate
): Promise<string> {
  const api = client ?? getEnvClient()
  const prediction = await api.predictions.create({
    version: MODELS.REMBG,
    input: { image: imageUrl },
  })

  return prediction.id
}

/**
 * Poll a prediction until it succeeds, fails, or times out.
 * Legacy signature (uses the lazy env client) — kept for inngest.ts.
 * New code: use waitForPredictionWithClient with a per-request client.
 */
export async function waitForPrediction(
  predictionId: string,
  maxWaitMs = 120000
): Promise<string[]> {
  return waitForPredictionWithClient(getEnvClient(), predictionId, maxWaitMs)
}

export async function waitForPredictionWithClient(
  client: Replicate,
  predictionId: string,
  maxWaitMs = 120000
): Promise<string[]> {
  const startTime = Date.now()

  while (Date.now() - startTime < maxWaitMs) {
    const prediction = await client.predictions.get(predictionId)

    if (prediction.status === "succeeded") {
      const output = prediction.output as unknown
      if (typeof output === "string") return [output]
      if (Array.isArray(output)) {
        return output.filter((u): u is string => typeof u === "string")
      }
      throw new Error("Prediction succeeded but returned no image URLs.")
    }

    if (prediction.status === "failed" || prediction.status === "canceled") {
      throw new Error(`Prediction failed: ${prediction.error ?? "unknown error"}`)
    }

    await new Promise(resolve => setTimeout(resolve, 3000))
  }

  throw new Error(
    "Prediction timed out — the generation may still finish on Replicate; check History and try again."
  )
}

export function getDimensions(aspectRatio: string): [number, number] {
  const base = 1024
  switch (aspectRatio) {
    case "1:1": return [base, base]
    case "3:4": return [base, Math.round(base * 4 / 3)]
    case "4:3": return [Math.round(base * 4 / 3), base]
    case "9:16": return [Math.round(base * 9 / 16), base]
    case "16:9": return [base, Math.round(base * 9 / 16)]
    default: return [base, base]
  }
}

export const BACKGROUND_STYLES = [
  { id: "studio", name: "Clean Studio", prompt: "professional product photography, clean white studio background, soft even lighting, subtle shadows, high-end commercial look" },
  { id: "lifestyle", name: "Lifestyle", prompt: "lifestyle product photography, natural home setting, warm ambient lighting, cozy atmosphere, realistic shadows" },
  { id: "outdoor", name: "Outdoor", prompt: "outdoor product photography, natural sunlight, beautiful bokeh background, golden hour lighting, nature setting" },
  { id: "minimal", name: "Minimal", prompt: "minimal product photography, solid color background, clean composition, negative space, modern aesthetic" },
  { id: "seasonal_christmas", name: "Christmas", prompt: "festive christmas product photography, warm holiday lighting, pine branches, bokeh lights, cozy winter atmosphere" },
  { id: "seasonal_summer", name: "Summer", prompt: "summer product photography, bright sunny day, beach or poolside setting, vibrant colors, refreshing atmosphere" },
  { id: "dark_moody", name: "Dark Moody", prompt: "dark moody product photography, dramatic rim lighting, black background, luxury premium feel, high contrast" },
  { id: "gradient", name: "Gradient", prompt: "product on smooth gradient background, soft color transition, modern digital aesthetic, clean lighting" },
] as const
