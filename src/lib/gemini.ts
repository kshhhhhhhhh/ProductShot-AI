// Server-only: Google Gemini (Nano Banana 3) image generation/editing.
//
// Photo-using engine: the uploaded product photo is sent as a reference
// image and Gemini re-shoots it in the scene from the prompt. Text-only
// generation also works when no photo is supplied. Uses the Interactions
// API with plain fetch; the key is read server-side via getApiKey (admin
// panel DB row first, env var second) and sent as the x-goog-api-key
// header — never in the URL, never logged, never returned to the client.
//
// Pricing (paid tier, billing must be enabled on the key's project):
// 2K output is about $0.0504/image. Generated images carry an invisible
// SynthID watermark only — no visible logo.
import "server-only";

export const GEMINI_IMAGE_MODEL = "gemini-nano-banana-3";

const INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

export interface GeminiImageInput {
  /** Base64 image bytes, no data: prefix. */
  data: string;
  mimeType: string;
}

export interface GeminiResult {
  /** data: URLs ready to render/download in the browser. */
  urls: string[];
}

interface InteractionStep {
  type?: string;
  content?: Array<{ type?: string; data?: string; mime_type?: string; text?: string }>;
}

async function generateOne(
  apiKey: string,
  prompt: string,
  image: GeminiImageInput | null,
  aspectRatio: string
): Promise<string> {
  const input: Array<Record<string, string>> = [{ type: "text", text: prompt }];
  if (image) {
    input.push({ type: "image", mime_type: image.mimeType, data: image.data });
  }

  const response = await fetch(INTERACTIONS_URL, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({
      model: GEMINI_IMAGE_MODEL,
      input,
      response_format: {
        type: "image",
        mime_type: "image/jpeg",
        aspect_ratio: aspectRatio,
        image_size: "2K",
      },
    }),
    signal: AbortSignal.timeout(120_000),
  });

  const data = (await response.json().catch(() => ({}))) as {
    status?: string;
    steps?: InteractionStep[];
    error?: { message?: string; status?: string };
  };

  if (!response.ok) {
    const detail = data?.error?.message ?? `HTTP ${response.status}`;
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `Gemini rejected the API key (${detail}). Check the key in Admin → API Keys and make sure billing is enabled on its Google Cloud project — image generation has no free API tier.`
      );
    }
    if (response.status === 429) {
      throw new Error(
        "Gemini rate/spend limit hit — wait a minute and try again, or check the project's quota in Google AI Studio."
      );
    }
    throw new Error(`Gemini generation failed: ${detail}`);
  }

  // Most failures arrive as HTTP 200 with no image block — inspect.
  const steps = Array.isArray(data.steps) ? data.steps : [];
  for (const step of steps) {
    if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (block.type === "image" && typeof block.data === "string" && block.data) {
        const mime = block.mime_type || "image/jpeg";
        return `data:${mime};base64,${block.data}`;
      }
    }
  }

  const textReason = steps
    .flatMap((s) => (Array.isArray(s.content) ? s.content : []))
    .find((b) => b.type === "text" && typeof b.text === "string")?.text;
  throw new Error(
    textReason
      ? `Gemini returned no image: ${textReason.slice(0, 300)}`
      : "Gemini finished but returned no image. Try a clearer product prompt."
  );
}

/**
 * Generate `count` images in parallel (one Interactions call each).
 * Partial success is returned as-is; only a total failure throws, with
 * the first error's message.
 */
export async function generateGeminiImages(options: {
  apiKey: string;
  prompt: string;
  image: GeminiImageInput | null;
  aspectRatio: string;
  count: number;
}): Promise<GeminiResult> {
  const { apiKey, prompt, image, aspectRatio, count } = options;
  const settled = await Promise.allSettled(
    Array.from({ length: count }, () =>
      generateOne(apiKey, prompt, image, aspectRatio)
    )
  );
  const urls = settled
    .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
    .map((r) => r.value);
  if (urls.length === 0) {
    const first = settled.find(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );
    throw first?.reason instanceof Error
      ? first.reason
      : new Error("Gemini generation failed. Please try again.");
  }
  return { urls };
}
