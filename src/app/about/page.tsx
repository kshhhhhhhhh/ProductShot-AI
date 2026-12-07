import { SimplePage } from "@/components/landing/simple-page"

export default function AboutPage() {
  return (
    <SimplePage
      title="About ProductShot AI"
      intro="ProductShot AI turns your product photo into studio-style product photos — upload one shot, pick a background style, and SDXL ControlNet re-shoots it in the scene you describe. Generate up to 4 images per run, more variations any time (up to 50 per product), and upscale to 4K."
    >
      <p>
        It is built for e-commerce sellers and brands who need professional product imagery at
        scale, without a photography studio. The photo-using engines need your own Replicate
        and UploadThing keys, added in the app&apos;s admin panel. The fast FLUX Schnell engine
        generates from a text prompt with no watermark, also with your Replicate key.
      </p>
      <p>
        No keys? The free Pollinations engine still works from a text prompt — about 45 seconds
        per image, around 768px, with a small watermark — and your uploaded photo isn&apos;t used
        on that path.
      </p>
      <p>
        The product is available as a hosted subscription, and the source code is also
        available to buy for teams that want to run it themselves.
      </p>
    </SimplePage>
  )
}
