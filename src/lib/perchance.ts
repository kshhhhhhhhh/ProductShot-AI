/**
 * Perchance AI API bridge — browser-side client (initial version).
 *
 * The bridge is a set of browser tabs the app owner keeps open. Jobs are
 * published as JSON to the bridge's request topic and the bridge publishes
 * result events back on its response topic.
 *
 * Transport: MQTT over WebSocket (mqtt.js), the bridge's own primary
 * transport. The bridge tabs stay connected to the public brokers
 * (broker.emqx.io, broker.hivemq.com, test.mosquitto.org) and the topics
 * are plain MQTT topics, slashes and all.
 *
 * Why not ntfy: the first version published jobs over the ntfy.sh HTTP
 * relay, but ntfy topic names may only contain letters, digits, "-" and
 * "_" (1-64 chars, no "/") — ntfy's server regex is ^[-_A-Za-z0-9]{1,64}$.
 * Posting to https://ntfy.sh/perchance/api/<channel>/req therefore 404s,
 * which is exactly the error users saw ("ntfy responded 404"). The bridge
 * only documents MQTT-style topics and there is no documented ntfy topic
 * mapping for them, so guessing one would publish to a topic the bridge
 * never reads. MQTT uses the documented topics verbatim.
 *
 * Configuration comes from env vars (NEXT_PUBLIC_* — inlined at build time,
 * so add them in Vercel and redeploy). Never hardcode topic/token values.
 *
 * NOTE on the bridge's event format: the exact JSON keys of the bridge's
 * response events were not verifiable from its help docs alone, so the
 * parser below is deliberately defensive — it accepts the documented event
 * kinds (ack, progress, image, results, error, complete/status) in the
 * common shapes and ignores anything it does not recognise.
 *
 * NOTE on the MQTT "connect" race (fixed 2026-12-02): mqtt.js emits
 * "connect" exactly once per CONNACK, and the broker-trying code already
 * consumes that first emission with once("connect"). A "connect" handler
 * registered afterwards NEVER fires on a stable connection — it only
 * fires on a later reconnect. The old code put subscribe + publish
 * inside such a handler, so on a stable connection the job was NEVER
 * sent and every generation sat at "Generating... 0%" until timeout.
 * The fix: subscribe + publish immediately on the already-connected
 * client; the "connect" handler exists only for reconnects (re-subscribe,
 * never re-publish).
 */

export interface PerchanceConfig {
  requestTopic: string
  responseTopic: string
  token: string
  /** MQTT brokers to try in order. The bridge tabs stay connected to all of them. */
  brokerUrls: string[]
}

/**
 * Public brokers, in order. The bridge tabs stay connected to ALL of them
 * (the bridge's own log shows connections to emqx, hivemq and mosquitto),
 * so the app tries each in turn until one connects — if the user's network
 * blocks one broker, another still reaches the bridge.
 */
const DEFAULT_BROKER_URLS = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
  "wss://test.mosquitto.org:8081/mqtt",
]

export function getPerchanceConfig(): PerchanceConfig | null {
  const requestTopic = (process.env.NEXT_PUBLIC_PERCHANCE_REQUEST_TOPIC || "").trim()
  const responseTopic = (process.env.NEXT_PUBLIC_PERCHANCE_RESPONSE_TOPIC || "").trim()
  const token = (process.env.NEXT_PUBLIC_PERCHANCE_TOKEN || "").trim()
  const brokerOverride = (process.env.NEXT_PUBLIC_PERCHANCE_MQTT_URL || "").trim().replace(/\/$/, "")
  const brokerUrls = brokerOverride ? [brokerOverride] : [...DEFAULT_BROKER_URLS]

  if (!requestTopic || !responseTopic || !token) return null
  return { requestTopic, responseTopic, token, brokerUrls }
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
  name: string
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
  // Match the bridge's own job-id format ("job-098d59dd"): "job-" plus
  // 8 lowercase hex chars. A UUID would probably work, but the bridge's
  // examples and its own test jobs all use this shape, so use it.
  const hex = Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join("")
  return `job-${hex}`
}

export function buildPerchanceJob(input: PerchanceJobInput, config: PerchanceConfig): PerchanceJob {
  const job: PerchanceJob = {
    id: newJobId(),
    prompt: input.prompt,
    howMany: input.howMany,
    shape: input.shape,
    client: "productshot-ai",
    // Every job example in the bridge's docs carries a `name` — include it
    // so the bridge never ignores the job for missing it.
    name: "ProductShot AI",
    token: config.token,
  }
  if (input.negativePrompt) job.negativePrompt = input.negativePrompt
  // A seed of -1 means "random" in the app — omit it so the bridge picks one.
  if (typeof input.seed === "number" && input.seed >= 0) job.seed = input.seed
  if (typeof input.guidanceScale === "number") job.guidanceScale = input.guidanceScale
  return job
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
  pushUrl(event.imageURL)
  pushUrl(event.image)
  pushUrl(event.src)
  pushUrl(event.image_url)
  pushUrl(event.output)
  pushUrl(event.downloadUrl)
  pushUrl(event.link)
  pushUrl(event.href)
  pushUrl(event.uri)
  const outputs = event.outputs
  if (Array.isArray(outputs)) {
    for (const item of outputs) {
      if (typeof item === "string") pushUrl(item)
      else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>
        pushUrl(obj.url)
        pushUrl(obj.imageUrl)
        pushUrl(obj.src)
      }
    }
  }
  // "results" is one of the bridge's documented event kinds — a results
  // event may carry its URLs under a `results` array (strings or objects).
  const results = event.results
  if (Array.isArray(results)) {
    for (const item of results) {
      if (typeof item === "string") pushUrl(item)
      else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>
        pushUrl(obj.url)
        pushUrl(obj.imageUrl)
        pushUrl(obj.imageURL)
        pushUrl(obj.src)
        pushUrl(obj.image_url)
      }
    }
  }
  const images = event.images
  if (Array.isArray(images)) {
    for (const item of images) {
      if (typeof item === "string") pushUrl(item)
      else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>
        pushUrl(obj.url)
        pushUrl(obj.imageUrl)
        pushUrl(obj.src)
      }
    }
  }
  const result = event.result
  if (result && typeof result === "object") {
    urls.push(...extractImageUrls(result as Record<string, unknown>))
  }
  // Some bridges nest the payload under `data` instead of `result`.
  const data = event.data
  if (typeof data === "string") pushUrl(data)
  else if (data && typeof data === "object") {
    urls.push(...extractImageUrls(data as Record<string, unknown>))
  }
  // ... or under `payload`.
  const payload = event.payload
  if (typeof payload === "string") pushUrl(payload)
  else if (payload && typeof payload === "object") {
    urls.push(...extractImageUrls(payload as Record<string, unknown>))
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

/**
 * Run a job against the bridge over MQTT: connect to the broker, subscribe
 * to the response topic first (so the ack can't be missed), publish the job
 * to the request topic, then collect image URLs until the job completes,
 * errors, or times out. Resolves with every image URL received. A timeout
 * usually means the bridge tabs are closed or offline — the caller should
 * say so.
 */
export async function runPerchanceJob(
  job: PerchanceJob,
  config: PerchanceConfig,
  callbacks: PerchanceRunCallbacks
): Promise<string[]> {
  // Lazy import: mqtt.js is only needed when generating, and it must only
  // run in the browser (the Generate page is a client component).
  const { default: mqtt } = await import("mqtt")

  const timeoutMs =
    callbacks.timeoutMs ?? Math.min(600_000, 120_000 + job.howMany * 30_000)
  const deadline = Date.now() + timeoutMs

  return new Promise<string[]>((resolve, reject) => {
    const received: string[] = []
    let sawAck = false
    let connected = false
    let settled = false
    // The MQTT client for the broker that answered (set once connected).
    // Declared here so finish() can tear it down.
    let client: ReturnType<typeof mqtt.connect> | null = null
    // Guard so a reconnect re-subscribes but never re-publishes the job
    // (the bridge dedupes by job id).
    let published = false

    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      clearInterval(ticker)
      clearTimeout(ackHintTimer)
      try {
        client?.end(true)
      } catch {
        // Ignore errors while tearing down.
      }
      if (error) reject(error)
      else resolve(received)
    }

    const fail = (message: string) => finish(new Error(message))

    // Watchdog: overall deadline and cancellation (e.g. user left the page).
    const ticker = setInterval(() => {
      if (settled) return
      if (callbacks.isCancelled?.()) {
        finish()
        return
      }
      if (Date.now() >= deadline) {
        if (received.length > 0) finish()
        else {
          fail(
            sawAck
              ? "The Perchance bridge stopped responding before the images finished."
              : "No response from the Perchance bridge — make sure the bridge tabs are open and connected, then try again."
          )
        }
      }
    }, 1000)

    // Early hint: if the bridge hasn't answered after 20s, say so — the
    // user shouldn't stare at "waiting…" for the full timeout (up to
    // 4 minutes for 4 images) wondering whether the bridge tabs are open.
    const ackHintTimer = setTimeout(() => {
      if (!settled && !sawAck) {
        callbacks.onStatus?.("Still no answer from the bridge — check the bridge tabs are open and connected, then try again.")
      }
    }, 20_000)

    // Subscribe to the response topic, then publish the job — but only
    // publish once, even if the client reconnects later (the bridge
    // dedupes by job id, and a duplicate publish would double-generate).
    const subscribeAndMaybePublish = (c: ReturnType<typeof mqtt.connect>) => {
      if (settled) return
      c.subscribe(config.responseTopic, { qos: 0 }, (subErr) => {
        if (settled) return
        if (subErr) {
          fail(`Could not reach the Perchance bridge (could not subscribe: ${subErr.message || "subscribe failed"})`)
          return
        }
        if (published) return
        published = true
        callbacks.onStatus?.("Connected to the bridge — sending job…")
        c.publish(config.requestTopic, JSON.stringify(job), { qos: 0 }, (pubErr) => {
          if (settled) return
          if (pubErr) {
            fail(`Could not reach the Perchance bridge (could not send the job: ${pubErr.message || "publish failed"})`)
            return
          }
          callbacks.onStatus?.("Job sent — waiting for the bridge…")
        })
      })
    }

    // Attach the run's handlers to a connected client. The client is
    // created by tryBrokers below (one attempt per broker, first connect wins).
    //
    // CRITICAL: do NOT wait for another "connect" event here. mqtt.js
    // emits "connect" exactly once per CONNACK, and tryBrokers already
    // consumed the first one with once("connect") — a handler registered
    // afterwards NEVER fires on a stable connection (only on a later
    // reconnect). The old code put subscribe + publish inside such a
    // handler, so the job was never sent and every generation sat at
    // "Generating... 0%" until timeout. Subscribe + publish immediately
    // on the already-connected client instead; the "connect" handler
    // below exists only for reconnects.
    const attachClient = (c: ReturnType<typeof mqtt.connect>) => {
      client = c
      connected = true
      c.on("error", () => {
        // mqtt.js requires an error listener or it throws. After
        // connecting, errors are transient — reconnects are automatic
        // and the "connect" handler below re-subscribes — so never fail
        // the run here. (Before the first connect, tryBrokers handles
        // failure with its own fast-fail path.)
      })

      c.on("connect", () => {
        // Reconnect only (the first connect was already consumed by
        // tryBrokers): re-subscribe so events keep arriving, but do NOT
        // re-publish — the job was already sent.
        subscribeAndMaybePublish(c)
      })

      c.on("message", (topic, payload) => {
        if (settled || topic !== config.responseTopic) return

        let event: Record<string, unknown>
        try {
          event = JSON.parse(payload.toString()) as Record<string, unknown>
        } catch {
          // Not JSON — a bridge may publish a bare image URL instead of an
          // event object. Treat the raw text as a possible URL.
          const raw = payload.toString()
          if (raw.startsWith("http") || raw.startsWith("data:image/")) {
            if (!received.includes(raw)) {
              received.push(raw)
              callbacks.onImage(raw, received.length)
            }
            if (received.length >= job.howMany) finish()
          }
          return
        }
        // Only events for this job. The bridge's response format is not
        // fully documented, so accept the id under any common key — and
        // accept events with no id at all (this response topic is the
        // bridge's own channel). Only ignore an event whose id is present
        // and belongs to another job. The old strict `event.id` check
        // silently dropped every event when the bridge echoed the id
        // under a different key (or not at all), so no image ever showed.
        const eventId = event.id ?? event.jobId ?? event.requestId
        if (typeof eventId === "string" && eventId !== "" && eventId !== job.id) return

        const kind = eventKind(event)

        if (kind === "error" || (kind === "" && eventError(event))) {
          const message = eventError(event) || "The Perchance bridge reported an error."
          callbacks.onError?.(message)
          fail(message)
          return
        }

        if (kind === "ack" || kind === "status" || kind === "queued") {
          if (!sawAck) {
            sawAck = true
            callbacks.onStatus?.("Bridge accepted the job — generating…")
          }
          return
        }

        if (kind === "progress") {
          const detail =
            typeof event.message === "string"
              ? event.message
              : typeof event.progress === "number"
                ? `Generating… ${Math.round(event.progress * 100)}%`
                : "Generating…"
          callbacks.onStatus?.(detail)
          return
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
        if (isComplete || received.length >= job.howMany) finish()
      })

      // The client is already connected — subscribe and publish now.
      subscribeAndMaybePublish(c)
    }

    // Try each broker in turn until one connects. The attempt client is
    // force-closed if it errors or takes too long, so a dead broker
    // can't stall the run.
    const tryBrokers = async () => {
      for (const brokerUrl of config.brokerUrls) {
        if (settled) return
        const attempt = mqtt.connect(brokerUrl, {
          clientId: `productshot-ai-${Math.random().toString(36).slice(2, 10)}`,
          connectTimeout: 8_000,
          reconnectPeriod: 2_000,
          clean: true,
        })
        const connectedClient = await new Promise<ReturnType<typeof mqtt.connect> | null>((resolveAttempt) => {
          const timer = setTimeout(() => {
            attempt.removeAllListeners("error")
            attempt.removeAllListeners("connect")
            try {
              attempt.end(true)
            } catch {
              // Ignore errors while tearing down.
            }
            resolveAttempt(null)
          }, 8_000)
          const onAttemptError = () => {
            clearTimeout(timer)
            attempt.removeAllListeners("connect")
            try {
              attempt.end(true)
            } catch {
              // Ignore errors while tearing down.
            }
            resolveAttempt(null)
          }
          const onAttemptConnect = () => {
            clearTimeout(timer)
            attempt.removeAllListeners("error")
            resolveAttempt(attempt)
          }
          attempt.once("connect", onAttemptConnect)
          attempt.once("error", onAttemptError)
        })
        if (connectedClient) {
          attachClient(connectedClient)
          return
        }
      }
      if (!settled) {
        fail("Could not reach the Perchance bridge (could not connect to the MQTT broker: connection failed)")
      }
    }
    tryBrokers()
  })
}
