"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { useDropzone } from "react-dropzone"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MagicBentoGrid } from "@/components/magic-bento-grid"
import LiquidDrag from "@/components/liquid-drag"
import { CrystalLoader } from "@/components/crystal-loader"
import { toast } from "@/hooks/use-toast"
import { Image, Sparkles, Loader2, X, Download, Copy } from "lucide-react"
import { BACKGROUND_STYLES } from "@/lib/replicate"
import { getPerchanceConfig, isPerchanceConfigured, buildPerchanceJob, runPerchanceJob, aspectRatioToShape, type PerchanceDiagnostics } from "@/lib/perchance"
import { generatePollinationsImages } from "@/lib/pollinations"

interface GenerationSettings {
  prompt: string
  negativePrompt: string
  backgroundStyle: string
  aspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9"
  numImages: number
  guidanceScale: number
  numInferenceSteps: number
  seed: number
}

const defaultSettings: GenerationSettings = {
  prompt: "",
  negativePrompt: "blurry, low quality, distorted, deformed, ugly, bad anatomy, extra limbs, watermark, text, logo",
  backgroundStyle: "studio",
  aspectRatio: "1:1",
  numImages: 4,
  guidanceScale: 7.5,
  numInferenceSteps: 30,
  seed: -1,
}

export default function GeneratePage() {
  const [image, setImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [settings, setSettings] = useState<GenerationSettings>(defaultSettings)
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState<string[]>([])
  const [currentResultIndex, setCurrentResultIndex] = useState(0)
  // Perchance bridge (initial version) — browser-side generation, no keys.
  const [perchanceEnabled] = useState(() => isPerchanceConfigured())
  // Generation engine. Pollinations is the DEFAULT — free, no key, no
  // bridge tabs, plain HTTPS. Perchance is kept as a fallback and only
  // runs when it is configured AND explicitly picked below. FLUX Schnell
  // is the fast, watermark-free option but needs a Replicate key (Admin
  // → API Keys or REPLICATE_API_TOKEN); without one the route answers
  // 503 and the page falls back to Pollinations. SDXL ControlNet is the
  // photo-using path: the uploaded product photo IS the input.
  const [engine, setEngine] = useState<"pollinations" | "perchance" | "flux-schnell" | "sdxl" | "gemini" | "cloudflare">("pollinations")
  // Whether the server has a Replicate key (GET /api/generate-flux).
  // The default engine is decided server-side, not guessed client-side:
  // FLUX Schnell when a key is set, Pollinations otherwise. The page
  // starts on Pollinations and only switches once the server confirms
  // a key, so a keyless deployment never pre-selects the fast engine.
  const [fluxAvailable, setFluxAvailable] = useState<boolean | null>(null)
  const [geminiAvailable, setGeminiAvailable] = useState<boolean | null>(null)
  const [cloudflareAvailable, setCloudflareAvailable] = useState<boolean | null>(null)
  const engineChosenRef = useRef(false)
  useEffect(() => {
    let cancelled = false
    // Default engine priority: Cloudflare FLUX (free, uses the photo)
    // when configured, else Gemini, else FLUX Schnell, else Pollinations.
    Promise.all([
      fetch("/api/generate-cloudflare").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/generate-gemini").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/generate-flux").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([cloudflareData, geminiData, fluxData]) => {
      if (cancelled) return
      const cloudflare = cloudflareData?.configured === true
      const gemini = geminiData?.configured === true
      const flux = fluxData?.configured === true
      setCloudflareAvailable(cloudflare)
      setGeminiAvailable(gemini)
      setFluxAvailable(flux)
      if (!engineChosenRef.current) {
        if (cloudflare) setEngine("cloudflare")
        else if (gemini) setEngine("gemini")
        else if (flux) setEngine("flux-schnell")
      }
    })
    return () => {
      cancelled = true
    }
  }, [])
  // Prefill from a link: the history page's Retry links here with
  // ?prompt= (and optionally ?style=). Read window.location on mount
  // instead of useSearchParams so no Suspense boundary is needed.
  // Only fills fields that are still at their defaults, so a link
  // never clobbers anything the user has already typed.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const promptParam = params.get("prompt")
    const styleParam = params.get("style")
    if (!promptParam && !styleParam) return
    setSettings((prev) => {
      const next = { ...prev }
      if (promptParam && !prev.prompt) next.prompt = promptParam
      if (styleParam && BACKGROUND_STYLES.some((s) => s.id === styleParam)) {
        next.backgroundStyle = styleParam
      }
      return next
    })
    if (promptParam) {
      toast({ title: "Prompt prefilled", description: "The prompt from your earlier generation is loaded — edit it and generate again." })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Negative prompt / guidance scale / inference steps only apply on
  // the SDXL photo path and the Perchance bridge. Pollinations and
  // FLUX Schnell ignore them, so the controls are disabled while
  // either of those engines is active.
  const advancedSettingsSupported = engine === "sdxl" || (engine === "perchance" && perchanceEnabled)
  // The Generation row of the last SDXL run — "more variations" and
  // upscaling hang off it.
  const [lastGenerationId, setLastGenerationId] = useState<string | null>(null)
  const [lastEngine, setLastEngine] = useState<string | null>(null)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [upscaleScale, setUpscaleScale] = useState<2 | 4>(2)
  const [isUpscaling, setIsUpscaling] = useState(false)
  const [upscaleInfo, setUpscaleInfo] = useState<string | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const sdxlAbortRef = useRef<AbortController | null>(null)
  const [generationStatus, setGenerationStatus] = useState<string | null>(null)
  // A failed generation must NEVER fail silently (bridgefix-2): a toast
  // alone was not enough — the 2026-12-02 live proof ended with the UI
  // back at idle and no visible error. Keep the error on the page until
  // the user dismisses it or starts a new generation.
  const [generationError, setGenerationError] = useState<string | null>(null)
  // Live bridge diagnostics (broker, subscribed, published, last bridge
  // event, dropped events) so a failed run shows where it stopped.
  const [perchanceDiagnostics, setPerchanceDiagnostics] = useState<PerchanceDiagnostics | null>(null)
  const previewUrlRef = useRef<string | null>(null)
  const pollCancelledRef = useRef(false)
  const resultsRef = useRef<HTMLDivElement | null>(null)
  const promptCardRef = useRef<HTMLDivElement | null>(null)
  // The background style's scene text currently embedded in the prompt
  // textarea (put there by a style click). Tracked so switching styles
  // replaces the old scene text instead of stacking scene after scene.
  const embeddedStylePromptRef = useRef<string>("")

  // Clicking a background style visibly fills the Product Prompt field
  // with that style's scene text — the style buttons exist for this.
  // If the prompt already holds a scene (from an earlier style click),
  // swap it out for the new one; the user's own product description
  // stays untouched.
  const handleStyleClick = useCallback((style: (typeof BACKGROUND_STYLES)[number]) => {
    const stripSceneText = (text: string) => {
      let next = text
      for (const s of BACKGROUND_STYLES) {
        if (next.includes(s.prompt)) next = next.split(s.prompt).join("")
      }
      // Clean up commas/spaces left behind by the removal.
      return next.replace(/,\s*,/g, ",").replace(/^\s*,\s*/, "").replace(/\s*,\s*$/, "").trim()
    }
    setSettings((prev) => {
      const base = stripSceneText(prev.prompt)
      const nextPrompt = base ? `${base}, ${style.prompt}` : style.prompt
      embeddedStylePromptRef.current = style.prompt
      return { ...prev, prompt: nextPrompt, backgroundStyle: style.id }
    })
    // Immediate feedback: the user sees the click registered, and the
    // prompt box scrolls into view so the filled text is visible.
    toast({ title: "Scene added", description: `${style.name} scene added to your prompt — see the Product Prompt box below.` })
    requestAnimationFrame(() => promptCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }))
  }, [])

  // Revoke the preview object URL and stop polling when leaving the page.
  useEffect(() => {
    return () => {
      pollCancelledRef.current = true
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [])

  const clearImage = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    previewUrlRef.current = null
    setImage(null)
    setPreviewUrl(null)
  }, [])

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0]
    if (file) {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
      const url = URL.createObjectURL(file)
      previewUrlRef.current = url
      setImage(file)
      setPreviewUrl(url)
    }
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected: () => {
      toast({
        title: "File too large",
        description: "Images must be 4MB or smaller (JPG, PNG, or WebP).",
        variant: "destructive",
      })
    },
    accept: { "image/*": [".jpeg", ".jpg", ".png", ".webp"] },
    maxSize: 4 * 1024 * 1024,
    maxFiles: 1,
  })

  const handlePerchanceGenerate = async () => {
    const config = getPerchanceConfig()
    if (!config) {
      toast({ title: "Not set up", description: "The Perchance bridge isn't configured on this deployment.", variant: "destructive" })
      return
    }

    // Perchance is text-to-image: the uploaded photo is NOT an input here.
    // The prompt must describe the product itself plus the chosen scene.
    // The prompt field already contains the scene text — clicking a
    // background style writes it into the textarea — so use the field
    // as-is and only fall back to the style scene when it is empty.
    const style = BACKGROUND_STYLES.find((s) => s.id === settings.backgroundStyle) ?? BACKGROUND_STYLES[0]
    const prompt = settings.prompt.trim() || style.prompt

    const job = buildPerchanceJob(
      {
        prompt,
        negativePrompt: settings.negativePrompt,
        shape: aspectRatioToShape(settings.aspectRatio),
        howMany: settings.numImages,
        seed: settings.seed,
        guidanceScale: settings.guidanceScale,
      },
      config
    )

    setIsGenerating(true)
    setProgress(0)
    setResults([])
    setCurrentResultIndex(0)
    setGenerationStatus("Sending job to the Perchance bridge…")
    setGenerationError(null)
    setPerchanceDiagnostics(null)
    pollCancelledRef.current = false

    try {
      // runPerchanceJob connects to the MQTT broker, subscribes to the
      // response topic, then publishes the job — one call, no race.
      const urls = await runPerchanceJob(job, config, {
        onImage: (url, count) => {
          setResults((prev) => {
            const next = prev.includes(url) ? prev : [...prev, url]
            // First image: bring the results into view — they render
            // below the form, so without this the user never sees them.
            if (prev.length === 0 && next.length > 0) {
              requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
            }
            return next
          })
          setProgress(Math.min(99, Math.round((count / job.howMany) * 100)))
          setGenerationStatus(`Received ${count} of ${job.howMany} images…`)
        },
        onStatus: (message) => setGenerationStatus(message),
        onDiagnostic: (diagnostics) => setPerchanceDiagnostics(diagnostics),
        isCancelled: () => pollCancelledRef.current,
      })
      if (pollCancelledRef.current) return
      if (urls.length > 0) {
        setProgress(100)
        setGenerationStatus(null)
        setGenerationError(null)
        toast({ title: "Success!", description: `Your images are ready (${urls.length} image${urls.length === 1 ? "" : "s"}) — no credits used.` })
      } else {
        // Defense in depth (bridgefix-2): a run that ends with no
        // images must say so on the page. The old code silently
        // returned to idle here — that is exactly what the 2026-12-02
        // live proof showed, and it must never happen again.
        setGenerationError(
          "The bridge finished but sent no images back. Check the bridge tabs are open and connected, then try again. No credits were used."
        )
      }
    } catch (error) {
      if (pollCancelledRef.current) return
      // A failed generation never consumes credits: Perchance mode makes
      // no server call and writes nothing anywhere, so there is nothing
      // to refund — say so plainly. The error stays on the page (not
      // just a toast) until dismissed or retried.
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(`${message} No credits were used.`)
      toast({
        title: "Generation failed",
        description: `${message} No credits were used.`,
        variant: "destructive",
      })
    } finally {
      if (!pollCancelledRef.current) {
        setIsGenerating(false)
        setGenerationStatus(null)
      }
    }
  }

  const handlePollinationsGenerate = async () => {
    // Pollinations is text-to-image: the uploaded photo is NOT an input
    // here either — the prompt must describe the product itself plus the
    // chosen scene. Same prompt fallback as the Perchance path.
    const style = BACKGROUND_STYLES.find((s) => s.id === settings.backgroundStyle) ?? BACKGROUND_STYLES[0]
    const prompt = settings.prompt.trim() || style.prompt

    setIsGenerating(true)
    setProgress(0)
    setResults([])
    setCurrentResultIndex(0)
    setGenerationStatus(`Generating image 1 of ${settings.numImages}…`)
    setGenerationError(null)
    pollCancelledRef.current = false

    try {
      // One HTTPS call per image, sequential with distinct seeds — the
      // free tier allows roughly one image every 45 seconds per IP, so
      // parallel requests would trip the limit immediately. Images
      // appear as they arrive; retries on 402/429/503 are inside the
      // provider (it honours the "Retry after Ns" the API returns).
      const urls = await generatePollinationsImages({
        prompt,
        howMany: settings.numImages,
        aspectRatio: settings.aspectRatio,
        seed: settings.seed,
        onImage: (url, count) => {
          setResults((prev) => {
            const next = prev.includes(url) ? prev : [...prev, url]
            // First image: bring the results into view — they render
            // below the form, so without this the user never sees them.
            if (prev.length === 0 && next.length > 0) {
              requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
            }
            return next
          })
          setProgress(Math.min(99, Math.round((count / settings.numImages) * 100)))
          setGenerationStatus(
            count < settings.numImages
              ? `Generated ${count} of ${settings.numImages} images…`
              : `Received ${count} of ${settings.numImages} images…`
          )
        },
        onStatus: (message) => setGenerationStatus(message),
        isCancelled: () => pollCancelledRef.current,
      })
      if (pollCancelledRef.current) return
      if (urls.length > 0) {
        setProgress(100)
        setGenerationStatus(null)
        setGenerationError(null)
        toast({ title: "Success!", description: `Your images are ready (${urls.length} image${urls.length === 1 ? "" : "s"}) — no credits used.` })
      } else {
        // Defense in depth (bridgefix-2 lesson): a run that ends with
        // no images must say so on the page, never silently reset.
        setGenerationError(
          "Pollinations finished but returned no images. Please try again — no credits were used."
        )
      }
    } catch (error) {
      if (pollCancelledRef.current) return
      // A failed generation never consumes credits: Pollinations needs
      // no key and writes nothing anywhere, so there is nothing to
      // refund — say so plainly. The error stays on the page (not just
      // a toast) until dismissed or retried.
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(`${message} No credits were used.`)
      toast({
        title: "Generation failed",
        description: `${message} No credits were used.`,
        variant: "destructive",
      })
    } finally {
      if (!pollCancelledRef.current) {
        setIsGenerating(false)
        setGenerationStatus(null)
      }
    }
  }

  const handleFluxGenerate = async () => {
    // FLUX Schnell is text-to-image too: the uploaded photo is NOT an
    // input — the prompt must describe the product itself plus the
    // chosen scene. Same prompt fallback as the other paths.
    const style = BACKGROUND_STYLES.find((s) => s.id === settings.backgroundStyle) ?? BACKGROUND_STYLES[0]
    const prompt = settings.prompt.trim() || style.prompt

    setIsGenerating(true)
    setProgress(0)
    setResults([])
    setCurrentResultIndex(0)
    // flux-schnell takes at most 4 outputs per call — the route clamps,
    // but say so up front so the count on the button is honest.
    const count = Math.min(4, settings.numImages)
    setGenerationStatus(`Generating ${count} image${count === 1 ? "" : "s"} with FLUX Schnell…`)
    setGenerationError(null)
    pollCancelledRef.current = false

    try {
      const response = await fetch("/api/generate-flux", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          numImages: count,
          aspectRatio: settings.aspectRatio,
          seed: settings.seed,
        }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        // 503 = no Replicate key configured: surface the route's
        // message (it points at Admin → API Keys) and stay on the
        // page — never crash, never silently fall back.
        const message =
          typeof data?.error === "string" && data.error
            ? data.error
            : `FLUX Schnell request failed (HTTP ${response.status}).`
        throw new Error(message)
      }

      const urls = Array.isArray(data?.urls) ? data.urls.filter((u: unknown) => typeof u === "string") : []
      if (pollCancelledRef.current) return
      if (urls.length > 0) {
        setResults(urls)
        setCurrentResultIndex(0)
        setProgress(100)
        setGenerationStatus(null)
        setGenerationError(null)
        requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
        toast({ title: "Success!", description: `Your images are ready (${urls.length} image${urls.length === 1 ? "" : "s"}) — FLUX Schnell, no watermark.` })
      } else {
        setGenerationError("FLUX Schnell finished but returned no images. Please try again.")
      }
    } catch (error) {
      if (pollCancelledRef.current) return
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(message)
      toast({
        title: "Generation failed",
        description: message,
        variant: "destructive",
      })
    } finally {
      if (!pollCancelledRef.current) {
        setIsGenerating(false)
        setGenerationStatus(null)
      }
    }
  }

  const handleCloudflareGenerate = async () => {
    // Cloudflare Workers AI FLUX.2 — free photo-using engine. The
    // uploaded photo is downscaled to under 512px (model input limit)
    // and re-shot in the scene from the prompt. Text-only also works.
    const style = BACKGROUND_STYLES.find((s) => s.id === settings.backgroundStyle) ?? BACKGROUND_STYLES[0]
    const prompt = settings.prompt.trim() || style.prompt
    const count = Math.min(4, settings.numImages)

    setIsGenerating(true)
    setProgress(0)
    setResults([])
    setCurrentResultIndex(0)
    setGenerationStatus(
      image
        ? `Re-shooting your photo with Cloudflare FLUX (${count} image${count === 1 ? "" : "s"}, free)…`
        : `Generating ${count} image${count === 1 ? "" : "s"} with Cloudflare FLUX (free)…`
    )
    setGenerationError(null)
    pollCancelledRef.current = false

    try {
      let imageDataUrl: string | undefined
      if (image) {
        imageDataUrl = await new Promise<string>((resolve, reject) => {
          const objectUrl = URL.createObjectURL(image)
          const img = new window.Image()
          img.onload = () => {
            URL.revokeObjectURL(objectUrl)
            const maxSide = 511
            const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
            const canvas = document.createElement("canvas")
            canvas.width = Math.max(1, Math.round(img.width * scale))
            canvas.height = Math.max(1, Math.round(img.height * scale))
            const ctx = canvas.getContext("2d")
            if (!ctx) {
              reject(new Error("Could not prepare the uploaded photo."))
              return
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
            resolve(canvas.toDataURL("image/jpeg", 0.92))
          }
          img.onerror = () => {
            URL.revokeObjectURL(objectUrl)
            reject(new Error("Could not read the uploaded photo."))
          }
          img.src = objectUrl
        })
      }
      const response = await fetch("/api/generate-cloudflare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          numImages: count,
          aspectRatio: settings.aspectRatio,
          imageDataUrl,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message =
          typeof data?.error === "string" && data.error
            ? data.error
            : `Cloudflare request failed (HTTP ${response.status}).`
        throw new Error(message)
      }
      const urls = Array.isArray(data?.urls) ? data.urls.filter((u: unknown) => typeof u === "string") : []
      if (pollCancelledRef.current) return
      if (urls.length > 0) {
        setResults(urls)
        setCurrentResultIndex(0)
        setProgress(100)
        setGenerationStatus(null)
        setGenerationError(null)
        requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
        toast({
          title: "Success!",
          description: `Your images are ready (${urls.length} image${urls.length === 1 ? "" : "s"}) — Cloudflare FLUX, free, no watermark.${typeof data?.creditsUsed === "number" ? ` ${data.creditsUsed} credit${data.creditsUsed === 1 ? "" : "s"} used.` : ""}`,
        })
      } else {
        setGenerationError("Cloudflare finished but returned no images. Please try again.")
      }
    } catch (error) {
      if (pollCancelledRef.current) return
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(message)
      toast({
        title: "Generation failed",
        description: message,
        variant: "destructive",
      })
    } finally {
      if (!pollCancelledRef.current) {
        setIsGenerating(false)
        setGenerationStatus(null)
      }
    }
  }

  const handleGeminiGenerate = async () => {
    // Gemini Nano Banana 3 — photo-using engine: the uploaded product
    // photo is sent as a reference and re-shot in the scene from the
    // prompt. Works from text alone too, but the photo is the point.
    const style = BACKGROUND_STYLES.find((s) => s.id === settings.backgroundStyle) ?? BACKGROUND_STYLES[0]
    const prompt = settings.prompt.trim() || style.prompt
    const count = Math.min(4, settings.numImages)

    setIsGenerating(true)
    setProgress(0)
    setResults([])
    setCurrentResultIndex(0)
    setGenerationStatus(
      image
        ? `Re-shooting your photo with Gemini Nano Banana (${count} image${count === 1 ? "" : "s"})…`
        : `Generating ${count} image${count === 1 ? "" : "s"} with Gemini Nano Banana…`
    )
    setGenerationError(null)
    pollCancelledRef.current = false

    try {
      let imageDataUrl: string | undefined
      if (image) {
        imageDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = () => reject(new Error("Could not read the uploaded photo."))
          reader.readAsDataURL(image)
        })
      }
      const response = await fetch("/api/generate-gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          numImages: count,
          aspectRatio: settings.aspectRatio,
          imageDataUrl,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message =
          typeof data?.error === "string" && data.error
            ? data.error
            : `Gemini request failed (HTTP ${response.status}).`
        throw new Error(message)
      }
      const urls = Array.isArray(data?.urls) ? data.urls.filter((u: unknown) => typeof u === "string") : []
      if (pollCancelledRef.current) return
      if (urls.length > 0) {
        setResults(urls)
        setCurrentResultIndex(0)
        setProgress(100)
        setGenerationStatus(null)
        setGenerationError(null)
        requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
        toast({
          title: "Success!",
          description: `Your images are ready (${urls.length} image${urls.length === 1 ? "" : "s"}) — Gemini Nano Banana, no visible watermark.${typeof data?.creditsUsed === "number" ? ` ${data.creditsUsed} credit${data.creditsUsed === 1 ? "" : "s"} used.` : ""}`,
        })
      } else {
        setGenerationError("Gemini finished but returned no images. Please try again.")
      }
    } catch (error) {
      if (pollCancelledRef.current) return
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(message)
      toast({
        title: "Generation failed",
        description: message,
        variant: "destructive",
      })
    } finally {
      if (!pollCancelledRef.current) {
        setIsGenerating(false)
        setGenerationStatus(null)
      }
    }
  }

  const handleSdxlGenerate = async () => {
    // SDXL ControlNet is the photo-using path: the uploaded product
    // photo IS the input (img2img), re-shot in the scene from the
    // prompt. Requires a photo, a Replicate key and an UploadThing
    // token on the server — the route answers 503 with setup guidance
    // when either is missing. Runs inline on the server (no Inngest),
    // so progress here is staged: uploading → generating → done, with
    // elapsed seconds while the model runs (~30–60s for 4 images).
    if (!image) {
      setGenerationError(
        "Upload a product photo first — SDXL ControlNet uses your photo as the input image."
      )
      return
    }
    const style = BACKGROUND_STYLES.find((s) => s.id === settings.backgroundStyle) ?? BACKGROUND_STYLES[0]
    const prompt = settings.prompt.trim() || style.prompt
    // SDXL returns at most 4 outputs per call — the route clamps, but
    // say so up front so the count on the button is honest.
    const count = Math.min(4, settings.numImages)

    setIsGenerating(true)
    setProgress(0)
    setResults([])
    setCurrentResultIndex(0)
    setLastGenerationId(null)
    setLastEngine(null)
    setUpscaleInfo(null)
    setElapsedSeconds(0)
    setGenerationStatus("Uploading your photo…")
    setGenerationError(null)
    pollCancelledRef.current = false
    const controller = new AbortController()
    sdxlAbortRef.current = controller
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000)

    try {
      const formData = new FormData()
      formData.append("image", image)
      formData.append(
        "settings",
        JSON.stringify({
          prompt,
          negativePrompt: settings.negativePrompt,
          aspectRatio: settings.aspectRatio,
          numImages: count,
          guidanceScale: settings.guidanceScale,
          numInferenceSteps: settings.numInferenceSteps,
          seed: settings.seed,
        })
      )
      setProgress(15)
      setGenerationStatus("Photo uploaded — generating with SDXL ControlNet…")
      const response = await fetch("/api/generate", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message =
          typeof data?.error === "string" && data.error
            ? data.error
            : `SDXL generation failed (HTTP ${response.status}).`
        throw new Error(message)
      }
      const urls = Array.isArray(data?.urls) ? data.urls.filter((u: unknown) => typeof u === "string") : []
      if (controller.signal.aborted) return
      if (urls.length > 0) {
        setResults(urls)
        setCurrentResultIndex(0)
        setProgress(100)
        if (typeof data?.generationId === "string") {
          setLastGenerationId(data.generationId)
          setLastEngine("sdxl")
        }
        setGenerationStatus(null)
        setGenerationError(null)
        requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
        toast({
          title: "Success!",
          description: `Your images are ready (${urls.length} image${urls.length === 1 ? "" : "s"}) — SDXL ControlNet re-shot your photo.${typeof data?.creditsUsed === "number" ? ` ${data.creditsUsed} credit${data.creditsUsed === 1 ? "" : "s"} used.` : ""}`,
        })
      } else {
        setGenerationError("SDXL finished but returned no images. Please try again — no credits were used.")
      }
    } catch (error) {
      if (controller.signal.aborted) return
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(message)
      toast({
        title: "Generation failed",
        description: message,
        variant: "destructive",
      })
    } finally {
      clearInterval(timer)
      sdxlAbortRef.current = null
      // On cancel, keep the "Generation cancelled." status the cancel
      // handler set — the other engines guard the same way.
      if (!pollCancelledRef.current) {
        setIsGenerating(false)
        setGenerationStatus(null)
      }
      setElapsedSeconds(0)
    }
  }

  const handleMoreVariations = async () => {
    // A fresh set of up to 4 images from the same photo + prompt, with
    // a new random seed each set, appended to the same Generation row.
    if (!lastGenerationId || isLoadingMore) return
    setIsLoadingMore(true)
    setGenerationError(null)
    setGenerationStatus("Generating 4 more variations…")
    try {
      const response = await fetch("/api/generate-variations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generationId: lastGenerationId,
          numImages: Math.min(4, settings.numImages),
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message =
          typeof data?.error === "string" && data.error
            ? data.error
            : `Variations failed (HTTP ${response.status}).`
        throw new Error(message)
      }
      const newUrls = Array.isArray(data?.newUrls)
        ? data.newUrls.filter((u: unknown) => typeof u === "string")
        : []
      if (newUrls.length === 0) {
        setGenerationError("The variation run finished but returned no images — no credits were used.")
        return
      }
      const firstNewIndex = Array.isArray(data?.totalUrls)
        ? Math.max(0, data.totalUrls.length - newUrls.length)
        : results.length
      setResults((prev) => [...prev, ...newUrls])
      setCurrentResultIndex(firstNewIndex)
      toast({
        title: "More variations ready",
        description: `${newUrls.length} new image${newUrls.length === 1 ? "" : "s"} added to this set.`,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(message)
      toast({
        title: "Variations failed",
        description: message,
        variant: "destructive",
      })
    } finally {
      setIsLoadingMore(false)
      setGenerationStatus(null)
    }
  }

  const handleUpscale = async () => {
    // Genuine upscaling via Real-ESRGAN: 2× → 2048px (HD), 4× → 4096px
    // (4K) from a 1024px source. The upscaled image is appended to the
    // results and shown with its real measured dimensions. Browser-only
    // blob: URLs (Pollinations) cannot be upscaled — Replicate cannot
    // fetch them — so the button is disabled for those.
    const currentUrl = results[currentResultIndex]
    if (!currentUrl || isUpscaling) return
    if (currentUrl.startsWith("blob:") || currentUrl.startsWith("data:")) {
      setGenerationError(
        "This image lives only in your browser — download it first. Replicate cannot fetch browser-only images."
      )
      return
    }
    setIsUpscaling(true)
    setGenerationError(null)
    setGenerationStatus(`Upscaling ${upscaleScale}× with Real-ESRGAN…`)
    try {
      const response = await fetch("/api/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: currentUrl, scale: upscaleScale }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message =
          typeof data?.error === "string" && data.error
            ? data.error
            : `Upscale failed (HTTP ${response.status}).`
        throw new Error(message)
      }
      const url = data?.url
      if (typeof url !== "string" || !url) {
        throw new Error("Upscale finished but returned no image.")
      }
      const dims =
        typeof data?.width === "number" &&
        typeof data?.height === "number" &&
        data.width > 0
          ? `${data.width}×${data.height}`
          : null
      const label = typeof data?.label === "string" ? data.label : `${upscaleScale}×`
      setResults((prev) => [...prev, url])
      setCurrentResultIndex(results.length)
      setUpscaleInfo(
        dims
          ? `Upscaled to ${dims} (${label})${data?.dimensionsVerified ? "" : " — dimensions estimated, not verified"}`
          : `Upscaled ${upscaleScale}×`
      )
      toast({
        title: "Upscaled!",
        description: dims ? `Now ${dims} (${label}).` : `Upscaled ${upscaleScale}×.`,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong"
      setGenerationError(message)
      toast({
        title: "Upscale failed",
        description: message,
        variant: "destructive",
      })
    } finally {
      setIsUpscaling(false)
      setGenerationStatus(null)
    }
  }

  const handleGenerate = async () => {
    // Pollinations is the default engine — free, no key, no bridge tabs.
    // Perchance only runs when it is configured AND explicitly picked.
    // FLUX Schnell runs when picked; without a Replicate key its route
    // answers 503 and the page shows the guidance instead of crashing.
    // SDXL ControlNet is the photo-using path and needs an upload.
    if (engine === "perchance" && perchanceEnabled) {
      await handlePerchanceGenerate()
      return
    }
    if (engine === "flux-schnell") {
      await handleFluxGenerate()
      return
    }
    if (engine === "sdxl") {
      await handleSdxlGenerate()
      return
    }
    if (engine === "gemini") {
      await handleGeminiGenerate()
      return
    }
    if (engine === "cloudflare") {
      await handleCloudflareGenerate()
      return
    }
    await handlePollinationsGenerate()
  }

  // NOTE: the old pollForResults helper (which polled GET /api/generate/[id]
  // for the server-side Replicate path) was never called — both live
  // engines generate in the browser — so it was removed rather than wired.

  // Cancel the run in progress. The in-flight engine loops check
  // pollCancelledRef and stop; this resets the UI immediately so the page
  // does not sit on "Generating... 0%" after a cancel.
  const handleCancel = () => {
    pollCancelledRef.current = true
    // Abort the in-flight SDXL request too. The server may still finish
    // that run in the background — if it does, the images appear in
    // History; nothing is charged until a run actually succeeds.
    sdxlAbortRef.current?.abort()
    setIsGenerating(false)
    setProgress(0)
    setGenerationStatus("Generation cancelled.")
  }

  const handleDownload = async (url: string) => {
    try {
      let blob: Blob
      if (url.startsWith("data:")) {
        const [meta, base64] = url.split(",", 2)
        const mime = /data:([^;]+)/.exec(meta)?.[1] ?? "image/png"
        const bytes = atob(base64)
        const arr = new Uint8Array(bytes.length)
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i)
        blob = new Blob([arr], { type: mime })
      } else {
        const response = await fetch(url)
        if (!response.ok) throw new Error("Download failed")
        blob = await response.blob()
      }
      const ext = blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png"
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = objectUrl
      a.download = `productshot-${Date.now()}.${ext}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(objectUrl), 4000)
      toast({ title: "Downloaded!", description: "Image saved to your device" })
    } catch {
      window.open(url, "_blank", "noopener,noreferrer")
    }
  }

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast({ title: "Copied!", description: "Image URL copied to clipboard" })
    } catch {
      toast({ title: "Failed", description: "Could not copy to clipboard", variant: "destructive" })
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Generate Product Photos</h1>
          <p className="text-muted-foreground">
            Describe your product and let AI create studio photos from text
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">
            {engine === "perchance" && perchanceEnabled ? (
              <>
                {settings.numImages} {settings.numImages === 1 ? "image" : "images"} · no credits used (Perchance bridge)
              </>
            ) : engine === "cloudflare" ? (
              <>
                {Math.min(4, settings.numImages)} {Math.min(4, settings.numImages) === 1 ? "image" : "images"} · Cloudflare FLUX · free · uses your photo
              </>
            ) : engine === "gemini" ? (
              <>
                {Math.min(4, settings.numImages)} {Math.min(4, settings.numImages) === 1 ? "image" : "images"} · Gemini Nano Banana · uses your photo
              </>
            ) : engine === "sdxl" ? (
              <>
                {Math.min(4, settings.numImages)} {Math.min(4, settings.numImages) === 1 ? "image" : "images"} · SDXL ControlNet · uses your photo
              </>
            ) : engine === "flux-schnell" ? (
              <>
                {Math.min(4, settings.numImages)} {Math.min(4, settings.numImages) === 1 ? "image" : "images"} · FLUX Schnell · fast, no watermark
              </>
            ) : (
              <>
                {settings.numImages} {settings.numImages === 1 ? "image" : "images"} · no credits used (Pollinations, free)
              </>
            )}
          </span>
        </div>
      </div>

      {engine === "perchance" && perchanceEnabled ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <p className="font-medium">Perchance bridge engine.</p>
          <p className="text-muted-foreground mt-1">
            Images are generated from your text prompt. Your uploaded photo is not used as the
            image input yet, so describe your product in the prompt below. The bridge only
            generates while its browser tabs are open.
          </p>
        </div>
      ) : engine === "cloudflare" ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <p className="font-medium">Cloudflare FLUX — free · uses your photo · no watermark.</p>
          <p className="text-muted-foreground mt-1">
            Upload your product photo and FLUX re-shoots it in the scene from your prompt.
            Free tier covers about 90 photo edits a day and resets daily; each image takes
            a few seconds. Up to 4 images per run, 1 credit each. Fine text on the product
            may shift — for label-perfect results use Gemini.
          </p>
        </div>
      ) : engine === "gemini" ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <p className="font-medium">Gemini Nano Banana — uses your photo · needs Gemini key.</p>
          <p className="text-muted-foreground mt-1">
            Upload your product photo and Gemini re-shoots the exact product in the scene
            from your prompt — studio quality at 2K, no visible watermark, about $0.05 per
            image. Up to 4 images per run, 1 credit each. If no Gemini key is set,
            generation will tell you to add one in Admin → API Keys instead of failing
            silently.
          </p>
        </div>
      ) : engine === "sdxl" ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <p className="font-medium">SDXL ControlNet — uses your photo · needs Replicate key + UploadThing token.</p>
          <p className="text-muted-foreground mt-1">
            Your uploaded photo is the input: SDXL re-shoots it in the scene from your prompt.
            Up to 4 images per run, about 30–60 seconds. Use &ldquo;More variations&rdquo; below the
            results for extra sets. 1 credit per image; the Free plan includes 10 per month.
            If a key is missing, generation will tell you to add it in Admin → API Keys instead
            of failing silently.
          </p>
        </div>
      ) : engine === "flux-schnell" ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <p className="font-medium">FLUX Schnell — fast · no watermark · needs Replicate key.</p>
          <p className="text-muted-foreground mt-1">
            Images are generated from your text prompt. Your uploaded photo is not used as the
            image input yet, so describe your product in the prompt below. About $0.003 per
            image, up to 4 images per run. If no Replicate key is set, generation will tell
            you to add one in Admin → API Keys (or set REPLICATE_API_TOKEN) instead of
            failing silently — Pollinations stays the free fallback.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <p className="font-medium">Powered by Pollinations.ai — free, no sign-up, no extra setup.</p>
          <p className="text-muted-foreground mt-1">
            Images are generated from your text prompt. Your uploaded photo is not used as the
            image input yet, so describe your product in the prompt below. The free tier makes
            about one image every 45 seconds, so a set of 4 takes a couple of minutes — and
            free images include a small Pollinations logo in the corner.
          </p>
        </div>
      )}

      {generationError && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm" role="alert">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">Generation failed</p>
              <p className="text-muted-foreground mt-1">{generationError}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setGenerationError(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {engine === "perchance" && perchanceDiagnostics && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bridge connection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              Broker: {perchanceDiagnostics.brokerHost ?? "not connected yet"}
              {perchanceDiagnostics.stage ? ` · ${perchanceDiagnostics.stage}` : ""}
            </p>
            <p>
              Subscribed: {perchanceDiagnostics.subscribed ? "yes" : "no"} · Job sent:{" "}
              {perchanceDiagnostics.published ? "yes" : "no"} · Bridge answered:{" "}
              {perchanceDiagnostics.sawAck ? "yes" : "no"} · Images received: {perchanceDiagnostics.receivedCount}
            </p>
            {perchanceDiagnostics.droppedEvents > 0 && (
              <p>
                Ignored {perchanceDiagnostics.droppedEvents} bridge event
                {perchanceDiagnostics.droppedEvents === 1 ? "" : "s"} meant for another job.
              </p>
            )}
            {perchanceDiagnostics.lastEventKind && (
              <p>
                Last bridge event: {perchanceDiagnostics.lastEventKind}
                {perchanceDiagnostics.lastEventAt
                  ? ` at ${new Date(perchanceDiagnostics.lastEventAt).toLocaleTimeString()}`
                  : ""}
              </p>
            )}
            {perchanceDiagnostics.brokerAttempts.length > 0 && (
              <div className="pt-1">
                {perchanceDiagnostics.brokerAttempts.map((attempt) => (
                  <p key={attempt.broker} className="text-muted-foreground">
                    {attempt.broker.replace("wss://", "")} — {attempt.result}
                    {attempt.detail ? ` (${attempt.detail})` : ""}
                  </p>
                ))}
              </div>
            )}
            {perchanceDiagnostics.lastEventSummary && (
              <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2 text-xs text-muted-foreground">
                {perchanceDiagnostics.lastEventSummary}
              </pre>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>
                {engine === "sdxl" ? "Product Photo (required for SDXL)" : engine === "gemini" ? "Product Photo (Gemini re-shoots this)" : engine === "cloudflare" ? "Product Photo (FLUX re-shoots this)" : "Product Photo (optional reference)"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div {...getRootProps()} className={`
                relative border-2 rounded-xl p-8 text-center transition-colors cursor-pointer
                ${isDragActive ? "border-primary bg-primary/5" : "border-dashed border-muted-foreground/25 hover:border-primary/50"}
              `}>
                <input {...getInputProps()} />
                {previewUrl ? (
                  <div className="relative max-w-md mx-auto">
                    <img
                      src={previewUrl}
                      alt="Preview"
                      className="w-full h-auto rounded-lg shadow-lg"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute top-2 right-2 text-destructive hover:bg-destructive/10"
                      onClick={(e) => {
                        e.stopPropagation()
                        clearImage()
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div>
                    <Image className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-lg font-medium">Drag & drop your product image</p>
                    <p className="text-sm text-muted-foreground mt-1">or click to browse (JPG, PNG, WebP up to 4MB)</p>
                  </div>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-3">
                {engine === "sdxl"
                  ? "Required for SDXL — this photo is the input image. SDXL re-shoots it in the scene from your prompt."
                  : engine === "cloudflare"
                    ? "This photo is the input — Cloudflare FLUX re-shoots your exact product in the scene from your prompt."
                    : engine === "gemini"
                      ? "This photo is the input — Gemini re-shoots your exact product in the scene from your prompt."
                      : "Optional reference only — this engine generates from text, so describe your product in the prompt. Pick Cloudflare FLUX or Gemini above to generate from your photo."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Background Style</CardTitle>
            </CardHeader>
            <CardContent>
              <MagicBentoGrid
                columns={4}
                rowHeight={104}
                gap={12}
                enableStars={false}
                items={BACKGROUND_STYLES.map((style) => ({
                  content: (
                    <button
                      key={style.id}
                      onClick={() => handleStyleClick(style)}
                      className={`
                        relative h-full w-full rounded-lg transition-all
                        ${settings.backgroundStyle === style.id
                          ? "ring-2 ring-primary ring-offset-2"
                          : ""
                        }
                      `}
                    >
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-center px-2 text-sm font-medium">{style.name}</span>
                      </div>
                      {settings.backgroundStyle === style.id && (
                        <Sparkles className="absolute top-1 right-1 h-4 w-4 text-primary" />
                      )}
                    </button>
                  ),
                }))}
              />
              <p className="text-sm text-muted-foreground mt-3">
                Click a style to add its scene to your prompt — switch styles to swap the scene.
              </p>
            </CardContent>
          </Card>

          <Card ref={promptCardRef}>
            <CardHeader>
              <CardTitle>Product Prompt</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="prompt">Product Prompt</Label>
                <textarea
                  id="prompt"
                  className="mt-1 w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder="Describe your product and the scene — e.g. 'a matte black water bottle on a white studio background, soft shadows'"
                  value={settings.prompt}
                  onChange={(e) => {
                    const value = e.target.value
                    // If the user deleted the scene text the style click
                    // put in, forget it so the next style click appends
                    // cleanly instead of trying to strip missing text.
                    if (embeddedStylePromptRef.current && !value.includes(embeddedStylePromptRef.current)) {
                      embeddedStylePromptRef.current = ""
                    }
                    setSettings(prev => ({ ...prev, prompt: value }))
                  }}
                />
              </div>
              <div className={!advancedSettingsSupported ? "opacity-60" : undefined}>
                <Label htmlFor="negativePrompt">Negative Prompt</Label>
                <textarea
                  id="negativePrompt"
                  disabled={!advancedSettingsSupported}
                  className="mt-1 w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed"
                  placeholder="What to avoid..."
                  value={settings.negativePrompt}
                  onChange={(e) => setSettings(prev => ({ ...prev, negativePrompt: e.target.value }))}
                />
                {!advancedSettingsSupported && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Not supported by this engine — it only applies on SDXL ControlNet and the Perchance bridge.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Generation Engine</Label>
                <Select value={engine} onValueChange={(v) => { engineChosenRef.current = true; setEngine(v as "pollinations" | "perchance" | "flux-schnell" | "sdxl" | "gemini" | "cloudflare") }}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pollinations">Pollinations (free, no setup)</SelectItem>
                    <SelectItem value="flux-schnell">FLUX Schnell (fast, no watermark)</SelectItem>
                    <SelectItem value="cloudflare">Cloudflare FLUX (free, uses your photo)</SelectItem>
                    <SelectItem value="gemini">Gemini Nano Banana (uses your photo, best quality)</SelectItem>
                    <SelectItem value="sdxl">SDXL ControlNet (uses your photo)</SelectItem>
                    <SelectItem value="perchance" disabled={!perchanceEnabled}>
                      Perchance bridge{perchanceEnabled ? "" : " (not configured)"}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-2">
                  {engine === "cloudflare"
                    ? "Cloudflare Workers AI FLUX.2 — free photo re-shoots, about 90 edits/day, no watermark. Needs a free Cloudflare account ID + API token (Admin → API Keys). Up to 4 images per run."
                    : engine === "gemini"
                    ? "Gemini Nano Banana 3 — re-shoots your uploaded photo in the scene at 2K, no visible watermark. Needs a Gemini key (Admin → API Keys or GEMINI_API_KEY) with billing enabled. About $0.05/image, up to 4 per run."
                    : engine === "flux-schnell"
                    ? "FLUX Schnell — fast · no watermark · needs Replicate key (Admin → API Keys or REPLICATE_API_TOKEN). About $0.003/image, up to 4 per run."
                    : engine === "sdxl"
                      ? "SDXL ControlNet — re-shoots your uploaded photo in the scene. Needs a photo, a Replicate key and an UploadThing token. Up to 4 images per run, 1 credit each."
                      : engine === "perchance"
                        ? "Perchance bridge — free · needs the bridge tabs open to generate."
                        : "Pollinations — free · slow · watermarked. No key needed; this is the default when no Replicate key is set."}
                </p>
                {cloudflareAvailable === false && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Cloudflare free engine is not set up yet — add the account ID and API
                    token in Admin → API Keys.
                  </p>
                )}
                {geminiAvailable === false && (
                  <p className="text-xs text-muted-foreground mt-1">
                    No Gemini key is set yet — add one in Admin → API Keys to enable the
                    Nano Banana engine.
                  </p>
                )}
                {fluxAvailable === false && (
                  <p className="text-xs text-muted-foreground mt-1">
                    No Replicate key is set, so FLUX Schnell and SDXL ControlNet will ask you
                    to add one in Admin → API Keys. Pollinations is the working fallback.
                  </p>
                )}
                {!perchanceEnabled && (
                  <p className="text-xs text-muted-foreground mt-1">
                    The Perchance bridge isn&apos;t configured on this deployment — set the
                    NEXT_PUBLIC_PERCHANCE_* variables and redeploy to enable it.
                  </p>
                )}
              </div>

              <div>
                <Label>Aspect Ratio</Label>
                <Select value={settings.aspectRatio} onValueChange={(v) => setSettings(prev => ({ ...prev, aspectRatio: v as any }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1:1">Square (1:1)</SelectItem>
                    <SelectItem value="3:4">Portrait (3:4)</SelectItem>
                    <SelectItem value="4:3">Landscape (4:3)</SelectItem>
                    <SelectItem value="9:16">Reels/Stories (9:16)</SelectItem>
                    <SelectItem value="16:9">Wide (16:9)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Number of Images</Label>
                <Select value={settings.numImages.toString()} onValueChange={(v) => setSettings(prev => ({ ...prev, numImages: parseInt(v) }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 6, 8, 10, 12, 16, 20].map(n => (
                      <SelectItem key={n} value={n.toString()}>{n} images</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(engine === "sdxl" || engine === "flux-schnell" || engine === "gemini" || engine === "cloudflare") && (
                  <p className="text-xs text-muted-foreground mt-1">
                    This engine makes at most 4 images per run — pick more than 4 and the run is capped at 4.
                    {engine === "sdxl" ? " Use “More variations” below the results for extra sets." : ""}
                  </p>
                )}
              </div>

              <div className={!advancedSettingsSupported ? "opacity-60" : undefined}>
                <Label>Guidance Scale: {settings.guidanceScale}</Label>
                <input
                  type="range"
                  min="1"
                  max="20"
                  step="0.5"
                  value={settings.guidanceScale}
                  disabled={!advancedSettingsSupported}
                  onChange={(e) => setSettings(prev => ({ ...prev, guidanceScale: parseFloat(e.target.value) }))}
                  className="w-full h-2 bg-muted rounded-lg appearance-none accent-primary disabled:cursor-not-allowed"
                />
                {!advancedSettingsSupported && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Not supported by this engine — it only applies on SDXL ControlNet and the Perchance bridge.
                  </p>
                )}
              </div>

              <div className={!advancedSettingsSupported ? "opacity-60" : undefined}>
                <Label>Inference Steps: {settings.numInferenceSteps}</Label>
                <input
                  type="range"
                  min="10"
                  max="50"
                  step="5"
                  value={settings.numInferenceSteps}
                  disabled={!advancedSettingsSupported}
                  onChange={(e) => setSettings(prev => ({ ...prev, numInferenceSteps: parseInt(e.target.value) }))}
                  className="w-full h-2 bg-muted rounded-lg appearance-none accent-primary disabled:cursor-not-allowed"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {advancedSettingsSupported
                    ? "Applies on SDXL ControlNet — more steps is slower but more detailed."
                    : "Not supported by this engine — it only applies on SDXL ControlNet and the Perchance bridge."}
                </p>
              </div>

              <div>
                <Label>Seed (optional, -1 for random)</Label>
                <Input
                  type="number"
                  value={settings.seed}
                  onChange={(e) => setSettings(prev => ({ ...prev, seed: parseInt(e.target.value) || -1 }))}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-primary text-primary-foreground">
            <CardContent className="pt-6">
              <Button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="w-full py-4 text-lg"
                size="lg"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Generating... {progress}%
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-5 w-5" />
                    Generate {(engine === "flux-schnell" || engine === "sdxl") ? Math.min(4, settings.numImages) : settings.numImages} Images
                  </>
                )}
              </Button>
              {isGenerating && (
                <Button
                  onClick={handleCancel}
                  variant="secondary"
                  className="w-full mt-3"
                  size="lg"
                >
                  Cancel
                </Button>
              )}
              <p className="text-center text-sm text-primary-foreground/70 mt-3">
                {engine === "perchance" && perchanceEnabled
                  ? `Estimated time: ~${settings.numImages * 10}-${settings.numImages * 20} seconds via the Perchance bridge`
                  : engine === "flux-schnell"
                    ? `Estimated time: a few seconds for up to ${Math.min(4, settings.numImages)} images via FLUX Schnell`
                    : engine === "sdxl"
                      ? `Estimated time: ~30–60 seconds for up to ${Math.min(4, settings.numImages)} images via SDXL ControlNet`
                      : `Estimated time: ~${settings.numImages * 15}-${settings.numImages * 45} seconds (free API — about 1 image per 45 seconds)`}
              </p>
              {generationStatus && (
                <p className="text-center text-sm text-primary-foreground/90 mt-1">
                  {generationStatus}
                  {engine === "sdxl" && isGenerating && elapsedSeconds > 0
                    ? ` (${elapsedSeconds}s — usually 30–60s)`
                    : ""}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {isGenerating && (
        <Card>
          <CardContent className="flex justify-center py-8">
            <CrystalLoader
              size={210}
              label={`Creating your product photos… ${progress}%`}
              sublabel={generationStatus || "The crystal ball is working its magic — hang tight."}
            />
          </CardContent>
        </Card>
      )}

      {results.length > 0 && (
        <Card ref={resultsRef}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Generated Results</CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setCurrentResultIndex(prev => Math.max(0, prev - 1))} disabled={currentResultIndex === 0}>
                  <span className="h-4 w-4">‹</span>
                </Button>
                <span className="text-sm font-medium w-20 text-center">
                  {currentResultIndex + 1} / {results.length}
                </span>
                <Button variant="outline" size="sm" onClick={() => setCurrentResultIndex(prev => Math.min(results.length - 1, prev + 1))} disabled={currentResultIndex === results.length - 1}>
                  <span className="h-4 w-4">›</span>
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="relative max-w-3xl mx-auto rounded-xl overflow-hidden bg-muted">
              <LiquidDrag
                key={results.join("|").slice(0, 64)}
                items={results.map((src, index) => ({
                  title: "",
                  image: src,
                  alt: `Generated result ${index + 1}`,
                  imageScale: 1.45,
                  background: index % 2 === 0 ? "#F6F1EA" : "#141110",
                  color: index % 2 === 0 ? "#1C1712" : "#F6F1EA",
                }))}
                initialIndex={currentResultIndex}
                onIndexChange={setCurrentResultIndex}
                showArrows
                keyboard
                ariaLabel="Generated results — drag to browse"
                style={{ height: 520 }}
              />
              <div className="absolute bottom-4 left-4 right-4 flex justify-between pointer-events-none [&>button]:pointer-events-auto">
                <Button variant="default" size="icon" onClick={() => handleDownload(results[currentResultIndex])}>
                  <Download className="h-4 w-4" />
                </Button>
                <Button variant="default" size="icon" onClick={() => handleCopy(results[currentResultIndex])}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="mt-4 flex justify-center gap-2">
              {results.map((_, index) => (
                <button
                  key={index}
                  onClick={() => setCurrentResultIndex(index)}
                  className={`
                    w-2 h-2 rounded-full transition-all
                    ${index === currentResultIndex
                      ? "bg-primary w-6"
                      : "bg-muted-foreground/30 hover:bg-muted-foreground/50"
                    }
                  `}
                />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {lastEngine === "sdxl" && lastGenerationId && (
                <Button
                  variant="outline"
                  onClick={handleMoreVariations}
                  disabled={isLoadingMore || isGenerating}
                >
                  {isLoadingMore ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 h-4 w-4" />
                  )}
                  More variations (up to 4)
                </Button>
              )}
              <div className="flex items-center gap-2">
                <Select value={String(upscaleScale)} onValueChange={(v) => setUpscaleScale(v === "4" ? 4 : 2)}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">Upscale 2× (HD)</SelectItem>
                    <SelectItem value="4">Upscale 4× (4K)</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  onClick={handleUpscale}
                  disabled={isUpscaling || isGenerating || results[currentResultIndex]?.startsWith("blob:")}
                >
                  {isUpscaling ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="mr-2 h-4 w-4" />
                  )}
                  Upscale / download HD
                </Button>
              </div>
            </div>
            {results[currentResultIndex]?.startsWith("blob:") && (
              <p className="text-center text-xs text-muted-foreground mt-2">
                Upscaling needs a public image URL — Pollinations images live only in your
                browser, so download one first. SDXL and FLUX images upscale directly.
              </p>
            )}
            {upscaleInfo && (
              <p className="text-center text-sm mt-2">{upscaleInfo}</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}