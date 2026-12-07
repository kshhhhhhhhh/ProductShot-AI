import { createRouteHandler } from "uploadthing/next"
import { ourFileRouter } from "../../../../uploadthing"

// Mounts the UploadThing file router defined at the repo root
// (uploadthing.ts). Without this route, uploads had nowhere to go.
export const { GET, POST } = createRouteHandler({
  router: ourFileRouter,
})
