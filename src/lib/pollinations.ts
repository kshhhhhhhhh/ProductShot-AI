// Pollinations.ai — free image generation, no API key, no sign-up.
// Docs: GET https://image.pollinations.ai/prompt/{prompt}
// Params (verified live 2026-12-02): model=flux (default), width, height,
// seed, nologo. CORS is open (Access-Control-Allow-Origin: *), so the
// browser can fetch image bytes directly.
//
// Free-tier limits observed live (they come back as JSON errors, so the
// code below handles them, it does not guess):
// - Roughly 1 image every 45 seconds per IP: a 402 with
//   "Free limit reached: 1 image every 45 seconds per IP. Retry after Ns".
// - Occasional 503 "The Classic API is at its limit right now. Retry after 10s".
// Requests are therefore SEQUENTIAL (never parallel — parallel requests
// trip the limit immediately) with retry-after waits, and progress is
// reported per image so a 4-image run honestly takes ~1-3 minutes.
// - nologo=true is accepted but the anonymous free tier still stamps a
//   small "pollinations.ai" logo in the corner (verified on a live image).
//   The page says so plainly; it matches the Free plan ("watermarked").
// - The flux model returns smaller pixels than requested (1024 requested
//   came back 768x768; 768x1024 came back 665x886) but the aspect ratio
//   is honoured, so shapes map correctly.
// - There is no negative-prompt, guidance-scale or steps parameter, so
//   those settings are ignored on this path (not faked).
// - Like Perchance, this is TEXT-TO-IMAGE: the uploaded product photo is
//   NOT an input. The prompt must describe the product itself.

export type PollinationsAspectRatio = "1:1" | "3:4" | "4:3" | "9:16" | "16:9"

export interface PollinationsOptions {
  prompt: string
  howMany: number
  aspectRatio: PollinationsAspectRatio
  /** -1 for random seeds; a fixed seed (>= 0) is offset per image. */
  seed: number
  onImage?: (objectUrl: string, count: number) => void
  onStatus?: (message: string) => void
  isCancelled?: () => boolean
}

const POLLINATIONS_BASE = "https://image.pollinations.ai/prompt"

export function aspectRatioToPollinationsSize(aspectRatio: PollinationsAspectRatio): {
  width: number
  height: number
} {
  switch (aspectRatio) {
    case "3:4":
      return { width: 768, height: 1024 }
    case "4:3":
      return { width: 1024, height: 768 }
    case "9:16":
      return { width: 768, height: 1366 }
    case "16:9":
      return { width: 1366, height: 768 }
    case "1:1":
    default:
      return { width: 1024, height: 1024 }
  }
}

function buildPollinationsUrl(prompt: string, width: number, height: number, seed: number): string {
  const params = new URLSearchParams({
    model: "flux",
    width: String(width),
    height: String(height),
    seed: String(seed),
    nologo: "true",
  })
  return `${POLLINATIONS_BASE}/${encodeURIComponent(prompt)}?${params.toString()}`
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Pollinations' error bodies say e.g. "Retry after 14s" — honour it. */
function parseRetryAfterSeconds(errorText: string): number | null {
  const match = errorText.match(/retry after (\d+)\s*s/i)
  return match ? parseInt(match[1], 10) : null
}

async function fetchOneImage(url: string, isCancelled?: () => boolean): Promise<Blob> {
  const maxAttempts = 5
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (isCancelled?.()) throw new Error("Generation cancelled.")
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 180_000)
    try {
      const res = await fetch(url, { signal: controller.signal })
      if (res.ok) {
        const contentType = res.headers.get("content-type") ?? ""
        if (!contentType.startsWith("image/")) {
          throw new Error("Pollinations returned a response that is not an image.")
        }
        return await res.blob()
      }

      // Error responses are JSON: { error: { message: "... Retry after Ns" } }
      let detail = ""
      try {
        const data = await res.json()
        detail = data?.error?.message ?? data?.message ?? ""
      } catch {
        // Body is not JSON — fall through to the generic message.
      }

      // 402 = free rate limit, 429 = too many requests, 503 = overloaded.
      // All three are transient: wait the advertised time and retry.
      const retriable = res.status === 402 || res.status === 429 || res.status === 503
      if (retriable && attempt < maxAttempts) {
        const retryAfter = parseRetryAfterSeconds(detail) ?? (res.status === 503 ? 10 : 45)
        // Cap the wait so one image never stalls the run for minutes.
        await sleep(Math.min(retryAfter + 2, 62) * 1000)
        continue
      }
      throw new Error(detail || `Pollinations request failed (HTTP ${res.status}).`)
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error("Pollinations took too long to answer (3 minute timeout). Please try again.")
      }
      // Transient network blip — one short retry before giving up.
      if (err instanceof TypeError && attempt < maxAttempts) {
        await sleep(5000)
        continue
      }
      throw err
    } finally {
      clearTimeout(timeout)
    }
  }
  throw new Error("Pollinations request failed.")
}

/**
 * Generate `howMany` images for a prompt, one at a time, each with its
 * own seed. Returns blob object URLs (same-origin, so <img> rendering
 * and the download button both work without extra CORS handling).
 * Progress is reported per image via onImage/onStatus.
 */
export async function generatePollinationsImages(options: PollinationsOptions): Promise<string[]> {
  const { width, height } = aspectRatioToPollinationsSize(options.aspectRatio)
  const urls: string[] = []
  const baseSeed =
    options.seed >= 0 ? options.seed : Math.floor(Math.random() * 1_000_000_000)

  for (let i = 0; i < options.howMany; i++) {
    if (options.isCancelled?.()) break
    options.onStatus?.(`Generating image ${i + 1} of ${options.howMany}…`)
    // A fixed seed is offset per image so the set is varied but
    // reproducible; a random seed is re-rolled per image.
    const seed = options.seed >= 0 ? baseSeed + i : Math.floor(Math.random() * 1_000_000_000)
    const url = buildPollinationsUrl(options.prompt, width, height, seed)
    const blob = await fetchOneImage(url, options.isCancelled)
    const objectUrl = URL.createObjectURL(blob)
    urls.push(objectUrl)
    options.onImage?.(objectUrl, urls.length)
    // Small pause between images — the free tier allows roughly one
    // image every 45 seconds per IP, and spacing requests out keeps
    // 402 retries (and total time) down.
    if (i < options.howMany - 1) await sleep(3000)
  }

  return urls
}
