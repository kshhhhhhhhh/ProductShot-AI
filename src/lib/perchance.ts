/**
 * Perchance AI API bridge — browser-side client (initial version).
 *
 * The bridge is a set of browser tabs the app owner keeps open. Jobs are
 * published as JSON to the bridge's request topic and the bridge publishes
 * result events back on its response topic. This client talks to the bridge
 * over the ntfy.sh HTTP relay with plain fetch — no extra dependency and no
 * server round-trip, so there is no Vercel function timeout to hit while
 * images generate.
 *
 * Transport choice: ntfy HTTP instead of MQTT over WebSocket. MQTT would
 * need the `mqtt` package (not installed) and a persistent socket for a
 * low-volume job flow; ntfy is the bridge's own documented relay and works
 * with fetch + polling, which is simpler and robust enough here.
 *
 * Configuration comes from env vars (NEXT_PUBLIC_* — inlined at build time,
 * so add them in Vercel and redeploy). Never hardcode topic/token values.
 *
 * NOTE on the bridge's event format: the exact JSON keys of the bridge's
 * response events were not verifiable from its help docs alone, so the
 * parser below is deliberately defensive — it accepts the documented event
 * kinds (ack, progress, image, results, error, complete/status) in the
 * common shapes and ignores anything it does not recognise.
 */

export interface PerchanceConfig {
  requestTopic: string
  responseTopic: string
  token: string
  ntfyUrl: string
}

export function getPerchanceConfig(): PerchanceConfig | null {
  const requestTopic = (process.env.NEXT_PUBLIC_PERCHANCE_REQUEST_TOPIC || "").trim()
  const responseTopic = (process.env.NEXT_PUBLIC_PERCHANCE_RESPONSE_TOPIC || "").trim()
  const token = (process.env.NEXT_PUBLIC_PERCHANCE_TOKEN || "").trim()
  const ntfyUrl = (process.env.NEXT_PUBLIC_PERCHANCE_NTFY_URL || "https://ntfy.sh").trim().replace(/\/$/, "")

  if (!requestTopic || !responseTopic || !token) return null
  return { requestTopic, responseTopic, token, ntfyUrl }
}

export function isPerchanceConfigured(): boolean {
  return getPerchanceConfig() !== null
}

export type PerchanceShape = "Square" | "Portrait" | "Landscape"

export function aspectRatioToShape(aspectRatio: string): PerchanceShape {
  switch (aspectRatio) {
    case "3:4":
    case "9:16":
      return "Portrait"
    case "4:3":
    case "16:9":
      return "Landscape"
    default:
      return "Square"
  }
}

export interface PerchanceJob {
  id: string
  prompt: string
  howMany: number
  shape: PerchanceShape
  negativePrompt?: string
  seed?: number
  guidanceScale?: number
  client: string
  token: string
}

export interface PerchanceJobInput {
  prompt: string
  negativePrompt?: string
  shape: PerchanceShape
  howMany: number
  seed?: number
  guidanceScale?: number
}

function newJobId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `job-${Date.now()}-${Math.floor(Math.random() * 1e9)}`
}

export function buildPerchanceJob(input: PerchanceJobInput, config: PerchanceConfig): PerchanceJob {
  const job: PerchanceJob = {
    id: newJobId(),
    prompt: input.prompt,
    howMany: input.howMany,
    shape: input.shape,
    client: "productshot-ai",
    token: config.token,
  }
  if (input.negativePrompt) job.negativePrompt = input.negativePrompt
  // A seed of -1 means "random" in the app — omit it so the bridge picks one.
  if (typeof input.seed === "number" && input.seed >= 0) job.seed = input.seed
  if (typeof input.guidanceScale === "number") job.guidanceScale = input.guidanceScale
  return job
}

export async function publishPerchanceJob(job: PerchanceJob, config: PerchanceConfig): Promise<void> {
  const url = `${config.ntfyUrl}/${config.requestTopic}`
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(job),
  })
  if (!response.ok) {
    throw new Error(`Could not reach the Perchance bridge (ntfy responded ${response.status})`)
  }
}

/** An image URL returned by the bridge, in any of the shapes it may use. */
function extractImageUrls(event: Record<string, unknown>): string[] {
  const urls: string[] = []
  const pushUrl = (value: unknown) => {
    if (typeof value === "string" && (value.startsWith("http") || value.startsWith("data:image/"))) {
      urls.push(value)
    }
  }
  pushUrl(event.url)
  pushUrl(event.imageUrl)
  pushUrl(event.image)
  const images = event.images
  if (Array.isArray(images)) {
    for (const item of images) {
      if (typeof item === "string") pushUrl(item)
      else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>
        pushUrl(obj.url)
        pushUrl(obj.imageUrl)
      }
    }
  }
  const result = event.result
  if (result && typeof result === "object") {
    urls.push(...extractImageUrls(result as Record<string, unknown>))
  }
  return urls
}

function eventKind(event: Record<string, unknown>): string {
  const raw = event.type ?? event.event ?? event.kind ?? ""
  return typeof raw === "string" ? raw.toLowerCase() : ""
}

function eventError(event: Record<string, unknown>): string | null {
  const raw = event.error ?? event.message
  return typeof raw === "string" && raw ? raw : null
}

export interface PerchanceRunCallbacks {
  /** Called with each image URL as it arrives, and the running total. */
  onImage: (url: string, receivedCount: number) => void
  /** Called with a human-readable status update (progress/ack). */
  onStatus?: (message: string) => void
  /** Called when the bridge reports an error for this job. */
  onError?: (message: string) => void
  /** Return true to stop polling (e.g. component unmounted). */
  isCancelled?: () => boolean
  /** Overall timeout in ms. Defaults to 120s + 30s per requested image (max 10 min). */
  timeoutMs?: number
}

const POLL_INTERVAL_MS = 2500

/**
 * Poll the bridge's response topic until the job completes, errors, or
 * times out. Resolves with every image URL received. A timeout usually
 * means the bridge tabs are closed or offline — the caller should say so.
 */
export async function runPerchanceJob(
  job: PerchanceJob,
  config: PerchanceConfig,
  callbacks: PerchanceRunCallbacks
): Promise<string[]> {
  // Start slightly in the past: if the relay's clock runs ahead of this
  // browser's, events published just now would otherwise be missed.
  // Events are filtered by job id, so replaying older ones is harmless.
  const startedAtSeconds = Math.floor(Date.now() / 1000) - 10
  const timeoutMs =
    callbacks.timeoutMs ?? Math.min(600_000, 120_000 + job.howMany * 30_000)
  const deadline = Date.now() + timeoutMs

  const received: string[] = []
  let since = startedAtSeconds
  let sawAck = false

  while (Date.now() < deadline) {
    if (callbacks.isCancelled?.()) return received

    let lines: string[] = []
    try {
      const url = `${config.ntfyUrl}/${config.responseTopic}/json?since=${since}&poll=1`
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`Bridge relay responded ${response.status}`)
      }
      const text = await response.text()
      lines = text.split("\n").filter((line) => line.trim().length > 0)
    } catch (error) {
      // A failed poll (network blip, relay hiccup) is not a failed job —
      // wait and try again until the deadline.
      if (callbacks.isCancelled?.()) return received
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
      if (Date.now() >= deadline) break
      continue
    }

    for (const line of lines) {
      let ntfyMessage: { time?: number; message?: string }
      try {
        ntfyMessage = JSON.parse(line) as { time?: number; message?: string }
      } catch {
        continue
      }
      if (typeof ntfyMessage.time === "number" && ntfyMessage.time > since) {
        since = ntfyMessage.time
      }
      if (typeof ntfyMessage.message !== "string") continue

      let event: Record<string, unknown>
      try {
        event = JSON.parse(ntfyMessage.message) as Record<string, unknown>
      } catch {
        continue
      }
      // Only events for this job (other tabs/users may share the topic).
      if (event.id !== job.id) continue

      const kind = eventKind(event)

      if (kind === "error" || (kind === "" && eventError(event))) {
        const message = eventError(event) || "The Perchance bridge reported an error."
        callbacks.onError?.(message)
        throw new Error(message)
      }

      if (kind === "ack" || kind === "status" || kind === "queued") {
        if (!sawAck) {
          sawAck = true
          callbacks.onStatus?.("Bridge accepted the job — generating…")
        }
        continue
      }

      if (kind === "progress") {
        const detail =
          typeof event.message === "string"
            ? event.message
            : typeof event.progress === "number"
              ? `Generating… ${Math.round(event.progress * 100)}%`
              : "Generating…"
        callbacks.onStatus?.(detail)
        continue
      }

      const urls = extractImageUrls(event)
      for (const url of urls) {
        if (!received.includes(url)) {
          received.push(url)
          callbacks.onImage(url, received.length)
        }
      }

      const isComplete =
        event.complete === true ||
        kind === "complete" ||
        kind === "done" ||
        (kind === "results" && received.length > 0)
      if (isComplete) return received
      if (received.length >= job.howMany) return received
    }

    if (callbacks.isCancelled?.()) return received
    if (received.length >= job.howMany) return received
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
  }

  if (received.length > 0) return received
  throw new Error(
    sawAck
      ? "The Perchance bridge stopped responding before the images finished."
      : "No response from the Perchance bridge — make sure the bridge tabs are open and connected, then try again."
  )
}
