import { createUploadthing } from "uploadthing/server"
import { UTApi } from "uploadthing/server"

/**
 * Build a UTApi bound to an explicitly resolved token.
 *
 * UploadThing v7 needs the UPLOADTHING_TOKEN (a base64 JSON token
 * { apiKey, appId, regions }) — the old v6 UPLOADTHING_SECRET is NOT
 * accepted by its parser. Resolve the token per request with
 * getApiKey("UPLOADTHING_TOKEN") first, falling back to
 * getApiKey("UPLOADTHING_SECRET") for backwards compatibility, and
 * pass it here. A token stored in the admin panel under the old
 * UPLOADTHING_SECRET name will fail with "Invalid token" — that error
 * is surfaced to the user as a 503 telling them to paste the v7 token.
 */
export function getUtapi(token?: string): UTApi {
  return token ? new UTApi({ token }) : utapi
}

/**
 * Default client, reading UPLOADTHING_TOKEN from the environment at
 * call time (the UTApi constructor does not resolve the token — it is
 * only read when a request is made, so constructing this at import
 * time is safe even with no token set).
 */
export const utapi = new UTApi()
