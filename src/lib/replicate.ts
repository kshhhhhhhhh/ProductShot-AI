import Replicate from "replicate"

export const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
})

export const MODELS = {
  SDXL_CONTROLNET: "stability-ai/sdxl:39ed52f2a78e934b3ba6e2a89f5b1c712de7dfea535525255b1aa35c5565e08b",
  FLUX: "black-forest-labs/flux-dev",
  // FLUX Schnell — the light path for the Generate page: $0.003/image,
  // Apache 2.0 (commercial use OK). Do NOT use MODELS.FLUX (flux-dev)
  // for this path: $0.025/image and a non-commercial licence.
  FLUX_SCHNELL: "black-forest-labs/flux-schnell",
  REMBG: "cjwbw/rembg:fb8af171cfa1616ddcf1242c093f9c46bcada5ad4cf6f2fbe8b81b330ec5c51e",
} as const

export interface GenerationInput {
  prompt: string
  negativePrompt?: string
  imageUrl: string
  aspectRatio?: "1:1" | "3:4" | "4:3" | "9:16" | "16:9"
  numImages?: number
  guidanceScale?: number
  numInferenceSteps?: number
  seed?: number
  controlNetConditioningScale?: number
}

export interface GenerationOutput {
  urls: string[]
  predictionId: string
  creditsUsed: number
}

export async function generateProductPhotos(input: GenerationInput): Promise<GenerationOutput> {
  const {
    prompt,
    negativePrompt = "blurry, low quality, distorted, deformed, ugly, bad anatomy, extra limbs, watermark, text, logo, signature, username, artist name",
    imageUrl,
    aspectRatio = "1:1",
    numImages = 4,
    guidanceScale = 7.5,
    numInferenceSteps = 30,
    seed,
    controlNetConditioningScale = 0.8,
  } = input

  const [width, height] = getDimensions(aspectRatio)

  const prediction = await replicate.predictions.create({
    version: MODELS.SDXL_CONTROLNET,
    input: {
      prompt,
      negative_prompt: negativePrompt,
      image: imageUrl,
      width,
      height,
      num_outputs: numImages,
      guidance_scale: guidanceScale,
      num_inference_steps: numInferenceSteps,
      seed: seed ?? -1,
      controlnet_conditioning_scale: controlNetConditioningScale,
      scheduler: "K_EULER_ANCESTRAL",
    },
  })

  const urls = await waitForPrediction(prediction.id)

  return {
    urls,
    predictionId: prediction.id,
    creditsUsed: numImages,
  }
}

export async function removeBackground(imageUrl: string): Promise<string> {
  const prediction = await replicate.predictions.create({
    version: MODELS.REMBG,
    input: { image: imageUrl },
  })

  return prediction.id
}

export async function waitForPrediction(predictionId: string, maxWaitMs = 120000): Promise<string[]> {
  const startTime = Date.now()

  while (Date.now() - startTime < maxWaitMs) {
    const prediction = await replicate.predictions.get(predictionId)

    if (prediction.status === "succeeded") {
      return prediction.output as string[]
    }

    if (prediction.status === "failed" || prediction.status === "canceled") {
      throw new Error(`Prediction failed: ${prediction.error}`)
    }

    await new Promise(resolve => setTimeout(resolve, 3000))
  }

  throw new Error("Prediction timed out")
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