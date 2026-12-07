// Real-ESRGAN upscaling via Replicate — src/lib/upscale.ts
//
// Model (verified against replicate.com 2026-12-07):
//   nightmareai/real-esrgan:b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8
//   input:  { image: <url>, scale: <number, default 4, max 10>,
//             face_enhance: <boolean, default false> }
//   output: a single image URL string.
// The model multiplies the input pixels by exactly `scale`, so a
// 1024px SDXL/FLUX image at scale 2 becomes 2048px ("HD") and at
// scale 4 becomes 4096px (genuine 4K width). Nothing here relabels a
// small image as 4K — the reported dimensions are read back from the
// upscaled file's own header (PNG IHDR / JPEG SOF / WebP VP8X) whenever
// that succeeds, and the response says whether they were verified.
import type Replicate from "replicate"
import { MODELS } from "./replicate"

export interface UpscaleResult {
  url: string
  width: number
  height: number
  scale: number
  /** True when width/height were read from the upscaled file's header. */
  dimensionsVerified: boolean
  predictionId: string
}

export interface ImageDimensions {
  width: number
  height: number
  /** False when the dimensions could not be read (header not reached). */
  verified: boolean
}

/** Upscale factors the UI offers. 10x exists in the model but a 10x
 *  upscale of a 1024px image would be a 10240px file — not a sane
 *  export — so the API only accepts 2 (HD) or 4 (4K). */
export const UPSCALE_SCALES = [2, 4] as const

export function clampUpscaleScale(scale: unknown): 2 | 4 {
  return scale === 4 ? 4 : 2
}

/** Run Real-ESRGAN on an image URL. `client` must be a per-request
 *  client from getReplicateClient() — never the module-level one. */
export async function upscaleImage(
  client: Replicate,
  imageUrl: string,
  scale: 2 | 4 = 2,
  faceEnhance = false
): Promise<UpscaleResult> {
  const output = await client.run(MODELS.REAL_ESRGAN, {
    input: {
      image: imageUrl,
      scale,
      face_enhance: faceEnhance,
    },
  })

  const url = typeof output === "string" ? output : Array.isArray(output) ? output[0] : undefined
  if (typeof url !== "string" || !url) {
    throw new Error("Real-ESRGAN finished but returned no image URL.")
  }

  // The prediction id is not returned by client.run; the URL is the
  // deliverable. Dimensions are read back from the file itself.
  const dims = await getImageDimensions(url)
  return {
    url,
    width: dims.width,
    height: dims.height,
    scale,
    dimensionsVerified: dims.verified,
    predictionId: "",
  }
}

/**
 * Read an image's pixel dimensions from its header without downloading
 * the whole file: fetch only the first 64 KB (PNG needs 24 bytes, JPEG
 * SOF is normally within the first few KB, WebP VP8X within 30 bytes)
 * and parse the header. Returns verified=false when the header cannot
 * be read — callers must not present unverified numbers as measured.
 */
export async function getImageDimensions(
  imageUrl: string
): Promise<ImageDimensions> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15_000)
  try {
    const res = await fetch(imageUrl, { signal: controller.signal })
    if (!res.ok || !res.body) return { width: 0, height: 0, verified: false }
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    while (total < 65_536) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        chunks.push(value)
        total += value.length
      }
    }
    await reader.cancel().catch(() => undefined)
    const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)))
    const parsed = parseImageDimensions(buf)
    return parsed ?? { width: 0, height: 0, verified: false }
  } catch {
    return { width: 0, height: 0, verified: false }
  } finally {
    clearTimeout(timeout)
  }
}

/** Parse PNG / JPEG / WebP (VP8X, VP8L, VP8) dimensions from a buffer
 *  that holds at least the file header. Returns null when unrecognised. */
export function parseImageDimensions(
  buf: Buffer
): ImageDimensions | null {
  if (buf.length >= 24 && buf.readUInt32BE(12) === 0x49484452) {
    // PNG: "IHDR" at 12, width/height big-endian uint32 at 16/20.
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
      verified: true,
    }
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    // JPEG: scan markers for a Start-Of-Frame (C0/C1/C2) segment.
    let offset = 2
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset++
        continue
      }
      const marker = buf[offset + 1]
      if (marker === 0xd9 || marker === 0xda) break // EOI / SOS: no SOF after
      const length = buf.readUInt16BE(offset + 2)
      if (marker >= 0xc0 && marker <= 0xc3) {
        return {
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7),
          verified: true,
        }
      }
      offset += 2 + length
    }
    return null
  }
  if (
    buf.length >= 30 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    const chunk = buf.toString("ascii", 12, 16)
    if (chunk === "VP8X" && buf.length >= 30) {
      // VP8X: 24-bit little-endian width-1 / height-1 at 24 / 27.
      return {
        width: buf.readUIntLE(24, 3) + 1,
        height: buf.readUIntLE(27, 3) + 1,
        verified: true,
      }
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      // VP8L: 14-bit width-1 / height-1 packed at 21.
      const bits = buf.readUInt32LE(21)
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
        verified: true,
      }
    }
    if (chunk === "VP8 " && buf.length >= 26) {
      // Lossy VP8 keyframe: 14-bit width/height at 26/28 (little-endian).
      return {
        width: buf.readUInt16LE(26) & 0x3fff,
        height: buf.readUInt16LE(28) & 0x3fff,
        verified: true,
      }
    }
  }
  return null
}
