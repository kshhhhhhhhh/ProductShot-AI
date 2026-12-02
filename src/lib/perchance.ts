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
 *
 * NOTE on the silent reset (fixed 2026-12-02, bridgefix-2): the live
 * proof of 2026-12-02 14:30 IST ended with the generating UI silently
 * returning to idle — no error, no images — at roughly 30–60s. A
 * broker failure was ruled OUT as the cause: every fail() path shows a
 * toast, and toasts in this app stay visible until dismissed, so the
 * test would have seen one; the 4-minute deadline was also ruled out
 * by the timing. The only path consistent with the evidence is
 * runPerchanceJob RESOLVING with zero images: the message handler
 * finished unconditionally on `complete === true` (or kind
 * "complete"/"done") even with nothing received, and the page's
 * `urls.length > 0` check then skipped every message. The bridge most
 * likely DID answer — the images were probably dropped by the old
 * single-key id check (the bridge may echo its own id in `id` and
 * ours in `jobId`, or under `job_id`/`reqId`) and/or by URL shapes
 * the old extractor missed (arrays under `data`/`result`, bare-string
 * `images`). Fixes: accept an event when ANY id-like key matches;
 * recursive URL extraction; a finish with zero images is now a
 * loud failure, never a silent success; every failure now also
 * writes a persistent on-page error and live diagnostics (broker,
 * subscribed, published, last bridge event, dropped events).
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

/** Keys that carry an image URL, at any depth of the event object. */
const IMAGE_URL_KEYS = new Set([
  "url", "imageUrl", "imageURL", "image", "src", "image_url",
  "output", "downloadUrl", "link", "href", "uri",
])

/** Keys that contain nested payloads (object, array, or bare string). */
const CONTAINER_KEYS = new Set([
  "outputs", "results", "images", "data", "result", "payload",
])

/**
 * An image URL returned by the bridge, in any of the shapes it may use.
 * Walks the event tree (max depth 6): URL-ish keys are collected at any
 * depth, container keys are recursed into whatever shape they hold —
 * object, array of strings/objects, or a bare string. Other keys are
 * ignored on purpose: a stray "docs" or "source" link must never be
 * mistaken for a generated image.
 *
 * NOTE (bridgefix-2): the old version only handled objects under
 * `data`/`result`/`payload` and arrays under `outputs`/`results`/
 * `images`. An array of URLs under `data`, or `images` as a bare
 * string, was silently missed — and with the old unconditional
 * finish-on-complete, the run then ended with zero images and no
 * error at all.
 */
function extractImageUrls(value: unknown, depth = 0): string[] {
  const urls: string[] = []
  if (value == null || depth > 6) return urls
  if (typeof value === "string") {
    if (value.startsWith("http") || value.startsWith("data:image/")) urls.push(value)
    return urls
  }
  if (Array.isArray(value)) {
    for (const item of value) urls.push(...extractImageUrls(item, depth + 1))
    return urls
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>
    for (const [key, v] of Object.entries(obj)) {
      if (IMAGE_URL_KEYS.has(key)) {
        if (typeof v === "string") {
          if (v.startsWith("http") || v.startsWith("data:image/")) urls.push(v)
        } else {
          urls.push(...extractImageUrls(v, depth + 1))
        }
      } else if (CONTAINER_KEYS.has(key)) {
        urls.push(...extractImageUrls(v, depth + 1))
      }
    }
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

/**
 * Does this bridge event belong to our job?
 *
 * Accept if ANY id-like key matches our job id, or if the event carries
 * no id at all (this response topic is the bridge's own channel). Drop
 * only events whose ids are present and none of them matches.
 *
 * NOTE (bridgefix-2): the old check read only `id ?? jobId ?? requestId`
 * and dropped the event when that ONE key didn't match — so if the
 * bridge puts its own internal id in `id` and ours in `jobId` (or
 * echoes the id under `job_id`/`reqId`), every ack, progress and image
 * event was silently dropped while a no-id `complete` event still
 * finished the run with zero images. That is the most likely shape of
 * the 2026-12-02 live failure: connected, job sent, bridge answered,
 * nothing captured, UI silently back to idle.
 */
const EVENT_ID_KEYS = ["id", "jobId", "job_id", "requestId", "reqId"]

function eventMatchesJob(event: Record<string, unknown>, jobId: string): boolean {
  let sawId = false
  for (const key of EVENT_ID_KEYS) {
    const value = event[key]
    if (typeof value === "string" && value !== "") {
      sawId = true
      if (value === jobId) return true
    }
  }
  return !sawId
}

/** Short "host:port" for a broker URL, for diagnostics display. */
function brokerHost(brokerUrl: string): string {
  try {
    return new URL(brokerUrl).host
  } catch {
    return brokerUrl
  }
}

export interface PerchanceBrokerAttempt {
  /** Broker URL that was tried. */
  broker: string
  result: "connected" | "failed" | "timeout"
  /** Short reason (mqtt.js error message, or "no response in 8s"). */
  detail?: string
}

export interface PerchanceDiagnostics {
  /** Where the run currently is — this is what the next test reads. */
  stage: "connecting" | "connected" | "subscribed" | "published" | "waiting" | "receiving" | "done" | "failed"
  /** Host:port of the broker that connected, if any. */
  brokerHost?: string
  /** One entry per broker tried, in order, with what happened. */
  brokerAttempts: PerchanceBrokerAttempt[]
  subscribed: boolean
  published: boolean
  sawAck: boolean
  receivedCount: number
  /** Events dropped because their id belonged to another job. */
  droppedEvents: number
  lastEventKind?: string
  /** ISO timestamp of the last bridge event received. */
  lastEventAt?: string
  /** Truncated raw JSON of the last bridge event (responses never carry the token). */
  lastEventSummary?: string
  error?: string
}

export interface PerchanceRunCallbacks {
  /** Called with each image URL as it arrives, and the running total. */
  onImage: (url: string, receivedCount: number) => void
  /** Called with a human-readable status update (progress/ack). */
  onStatus?: (message: string) => void
  /** Called when the bridge reports an error for this job. */
  onError?: (message: string) => void
  /** Called whenever the connection diagnostics change (broker, subscribe,
   * publish, last bridge event, ...). The page shows these live so a
   * failed run says exactly where it stopped instead of going silent. */
  onDiagnostic?: (diagnostics: PerchanceDiagnostics) => void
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

    // Live connection diagnostics, shown on the Generate page so a
    // failed run says exactly where it stopped. Before bridgefix-2 a
    // failed run left nothing behind except a toast — and a run that
    // resolved with zero images left nothing at all.
    const diag: PerchanceDiagnostics = {
      stage: "connecting",
      brokerAttempts: [],
      subscribed: false,
      published: false,
      sawAck: false,
      receivedCount: 0,
      droppedEvents: 0,
    }
    const emitDiagnostics = () => {
      callbacks.onDiagnostic?.({ ...diag, brokerAttempts: [...diag.brokerAttempts] })
    }
    const setStage = (stage: PerchanceDiagnostics["stage"]) => {
      diag.stage = stage
      emitDiagnostics()
    }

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
      if (error) {
        diag.stage = "failed"
        diag.error = error.message
      } else {
        diag.stage = "done"
      }
      emitDiagnostics()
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
        diag.subscribed = true
        setStage("subscribed")
        if (published) return
        published = true
        callbacks.onStatus?.("Connected to the bridge — sending job…")
        c.publish(config.requestTopic, JSON.stringify(job), { qos: 0 }, (pubErr) => {
          if (settled) return
          if (pubErr) {
            fail(`Could not reach the Perchance bridge (could not send the job: ${pubErr.message || "publish failed"})`)
            return
          }
          diag.published = true
          setStage("published")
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
    const attachClient = (c: ReturnType<typeof mqtt.connect>, brokerUrl: string) => {
      client = c
      connected = true
      diag.brokerHost = brokerHost(brokerUrl)
      setStage("connected")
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
              diag.receivedCount = received.length
              diag.lastEventKind = "image"
              diag.lastEventAt = new Date().toISOString()
              setStage("receiving")
              callbacks.onImage(raw, received.length)
            }
            if (received.length >= job.howMany) finish()
          }
          return
        }
        // Record every event for the diagnostics panel — including ones
        // we end up dropping, so the next test shows what the bridge
        // actually sent instead of guessing.
        const rawSummary = payload.toString().slice(0, 300)
        const kind = eventKind(event)
        diag.lastEventKind = kind || "event"
        diag.lastEventAt = new Date().toISOString()
        diag.lastEventSummary = rawSummary
        // Only events for this job. Accept when ANY id-like key matches
        // our job id, or when the event carries no id at all (this
        // response topic is the bridge's own channel). Drop only events
        // whose ids are present and none matches — and count the drop so
        // it shows in diagnostics instead of vanishing silently.
        if (typeof event === "object" && event !== null && !eventMatchesJob(event, job.id)) {
          diag.droppedEvents += 1
          emitDiagnostics()
          return
        }
        emitDiagnostics()

        if (kind === "error" || (kind === "" && eventError(event))) {
          const message = eventError(event) || "The Perchance bridge reported an error."
          callbacks.onError?.(message)
          fail(message)
          return
        }

        if (kind === "ack" || kind === "status" || kind === "queued") {
          if (!sawAck) {
            sawAck = true
            diag.sawAck = true
            setStage("receiving")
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
            diag.receivedCount = received.length
            setStage("receiving")
            callbacks.onImage(url, received.length)
          }
        }

        const isComplete =
          event.complete === true ||
          kind === "complete" ||
          kind === "done" ||
          (kind === "results" && received.length > 0)
        if (isComplete) {
          if (received.length === 0) {
            // THE SILENT-RESET BUG (bridgefix-2): the old code resolved
            // with zero images here, and the page's `urls.length > 0`
            // check then skipped every message — no toast, no error,
            // the generating UI just vanished. A finish with no images
            // is a failure, not a success: fail loudly so the user (and
            // the diagnostics panel) can see the bridge answered but
            // sent nothing usable.
            fail(
              "The Perchance bridge finished the job but sent no images back. " +
                "Check the bridge tabs are open and connected, then try again."
            )
          } else {
            finish()
          }
          return
        }
        if (received.length >= job.howMany) finish()
      })

      // The client is already connected — subscribe and publish now.
      subscribeAndMaybePublish(c)
    }

    // Try each broker in turn until one connects. The attempt client is
    // force-closed if it errors or takes too long, so a dead broker
    // can't stall the run. Every attempt is recorded in the diagnostics
    // (broker + outcome + reason) so a run that can't reach any broker
    // says which brokers failed and why, instead of a bare "could not
    // connect".
    const tryBrokers = async () => {
      for (const brokerUrl of config.brokerUrls) {
        if (settled) return
        setStage("connecting")
        const attempt: PerchanceBrokerAttempt = { broker: brokerUrl, result: "failed" }
        diag.brokerAttempts.push(attempt)
        emitDiagnostics()
        const attemptClient = mqtt.connect(brokerUrl, {
          clientId: `productshot-ai-${Math.random().toString(36).slice(2, 10)}`,
          connectTimeout: 8_000,
          reconnectPeriod: 2_000,
          clean: true,
        })
        const connectedClient = await new Promise<ReturnType<typeof mqtt.connect> | null>((resolveAttempt) => {
          const timer = setTimeout(() => {
            attempt.result = "timeout"
            attempt.detail = "no response in 8s"
            emitDiagnostics()
            attemptClient.removeAllListeners("error")
            attemptClient.removeAllListeners("connect")
            try {
              attemptClient.end(true)
            } catch {
              // Ignore errors while tearing down.
            }
            resolveAttempt(null)
          }, 8_000)
          const onAttemptError = (err?: Error) => {
            clearTimeout(timer)
            attempt.result = "failed"
            attempt.detail = err?.message || "connection failed"
            emitDiagnostics()
            attemptClient.removeAllListeners("connect")
            try {
              attemptClient.end(true)
            } catch {
              // Ignore errors while tearing down.
            }
            resolveAttempt(null)
          }
          const onAttemptConnect = () => {
            clearTimeout(timer)
            attempt.result = "connected"
            attempt.detail = undefined
            emitDiagnostics()
            attemptClient.removeAllListeners("error")
            resolveAttempt(attemptClient)
          }
          attemptClient.once("connect", onAttemptConnect)
          attemptClient.once("error", onAttemptError)
        })
        if (connectedClient) {
          attachClient(connectedClient, brokerUrl)
          return
        }
      }
      if (!settled) {
        const summary = diag.brokerAttempts
          .map((a) => `${brokerHost(a.broker)}: ${a.result}${a.detail ? ` (${a.detail})` : ""}`)
          .join("; ")
        fail(
          `Could not reach the Perchance bridge — no MQTT broker answered (${summary}). ` +
            "Check your network allows WebSocket connections, then try again."
        )
      }
    }
    tryBrokers()
  })
}
