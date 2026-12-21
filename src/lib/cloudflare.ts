// Server-only: Cloudflare Workers AI FLUX.2 klein 4B image editing.
//
// Free photo-using engine: the uploaded product photo (downscaled to
// under 512px by the client, a hard model input limit) is re-shot in
// the scene from the prompt. Text-only generation also works.
// Workers Free plan includes 10,000 neurons/day (~91 photo edits at
// 1024x1024), resets 00:00 UTC, no credit card, no watermark, and
// FLUX.2 klein 4B is Apache 2.0 (commercial use allowed). The whole
// image is redrawn, so fine product text may shift — Gemini stays
// the label-perfect premium engine.
//
// Account ID + API token are read server-side via getApiKey (admin
// panel DB rows first, env vars second), sent as a Bearer header,
// never logged, never returned to the client.
import "server-only";

export const CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";

export interface CloudflareImageInput {
  /** Base64 image bytes, no data: prefix. Must be under 512x512. */
  data: string;
  mimeType: string;
}

const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1344, height: 768 },
  "21:9": { width: 1536, height: 640 },
  "2:3": { width: 832, height: 1216 },
  "3:2": { width: 1216, height: 832 },
  "4:5": { width: 896, height: 1152 },
  "5:4": { width: 1152, height: 896 },
  "9:16": { width: 768, height: 1344 },
  "3:4": { width: 896, height: 1152 },
  "4:3": { width: 1152, height: 896 },
};

interface CloudflareEnvelope {
  success?: boolean;
  result?: { image?: string } | null;
  errors?: Array<{ code?: number; message?: string }>;
}

async function generateOne(
  accountId: string,
  apiToken: string,
  prompt: string,
  image: CloudflareImageInput | null,
  aspectRatio: string
): Promise<string> {
  const dims = ASPECT_DIMENSIONS[aspectRatio] ?? ASPECT_DIMENSIONS["1:1"];
  const form = new FormData();
  form.append("prompt", prompt);
  // Random seed: identical prompt/photo retries otherwise tend to
  // reproduce the same flagged output.
  form.append("seed", String(Math.floor(Math.random() * 2_147_483_647)));
  form.append("width", String(dims.width));
  form.append("height", String(dims.height));
  if (image) {
    const bytes = Buffer.from(image.data, "base64");
    const ext = image.mimeType === "image/png" ? "png" : image.mimeType === "image/webp" ? "webp" : "jpg";
    form.append(
      "input_image_0",
      new Blob([bytes], { type: image.mimeType }),
      `product.${ext}`
    );
  }

  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_IMAGE_MODEL}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}` },
      body: form,
      signal: AbortSignal.timeout(120_000),
    }
  );

  const data = (await response.json().catch(() => ({}))) as CloudflareEnvelope;
  const firstError = data.errors?.[0];
  const errorMessage = firstError?.message ?? "";

  if (!response.ok || data.success === false) {
    if (
      response.status === 429 &&
      (firstError?.code === 3036 ||
        firstError?.code === 4006 ||
        /daily free allocation/i.test(errorMessage))
    ) {
      throw new Error(
        "Cloudflare free quota for today is used up (about 90 photo edits/day). It resets at 5:30 AM IST — use Pollinations or Gemini until then."
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        "Cloudflare rejected the API token or account ID. Check both in Admin → API Keys — the token needs Workers AI Read + Edit permission for that account."
      );
    }
    if (response.status === 429) {
      throw new Error("Cloudflare is rate-limiting right now — wait a minute and try again.");
    }
    if (/flagged/i.test(errorMessage)) {
      throw new Error(
        "Cloudflare's safety filter flagged this prompt/photo combination. This is often a false alarm — try rewording the prompt slightly, or use a different photo or engine."
      );
    }
    throw new Error(
      `Cloudflare generation failed${errorMessage ? `: ${errorMessage}` : ` (HTTP ${response.status})`}`
    );
  }

  const base64 = data.result?.image;
  if (typeof base64 !== "string" || !base64) {
    throw new Error("Cloudflare finished but returned no image. Please try again.");
  }
  return `data:image/jpeg;base64,${base64}`;
}

/**
 * Generate `count` images in parallel (one Workers AI call each).
 * Partial success is returned as-is; only a total failure throws.
 */
export async function generateCloudflareImages(options: {
  accountId: string;
  apiToken: string;
  prompt: string;
  image: CloudflareImageInput | null;
  aspectRatio: string;
  count: number;
}): Promise<{ urls: string[] }> {
  const { accountId, apiToken, prompt, image, aspectRatio, count } = options;
  const settled = await Promise.allSettled(
    Array.from({ length: count }, () =>
      generateOne(accountId, apiToken, prompt, image, aspectRatio)
    )
  );
  const urls = settled
    .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
    .map((r) => r.value);

  // Cloudflare capacity limits can drop some parallel calls (429 code
  // 3040). Retry the shortfall once, sequentially with a short pause,
  // unless the failure is quota/auth (retrying cannot help there).
  const firstFailure = settled.find(
    (r): r is PromiseRejectedResult => r.status === "rejected"
  );
  const failureText =
    firstFailure?.reason instanceof Error ? firstFailure.reason.message : "";
  const retryable =
    urls.length < count &&
    !/quota for today|rejected the API token/i.test(failureText);
  if (retryable) {
    // A safety-filter flag is often a false alarm on the exact
    // prompt/photo pairing, so retry once with a softened,
    // explicitly product-only wording (and a fresh random seed).
    const retryPrompt = /safety filter flagged/i.test(failureText)
      ? `professional commercial product photograph, ${prompt}, clean advertising style, product only, no people, family friendly`
      : prompt;
    for (let missing = count - urls.length; missing > 0; missing--) {
      await new Promise((resolve) => setTimeout(resolve, 4000));
      try {
        urls.push(
          await generateOne(accountId, apiToken, retryPrompt, image, aspectRatio)
        );
      } catch {
        break;
      }
    }
  }
  if (urls.length === 0) {
    const first = settled.find(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );
    throw first?.reason instanceof Error
      ? first.reason
      : new Error("Cloudflare generation failed. Please try again.");
  }
  return { urls };
}
