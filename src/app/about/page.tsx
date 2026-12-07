import { SimplePage } from "@/components/landing/simple-page"

export default function AboutPage() {
  return (
    <SimplePage
      title="About ProductShot AI"
      intro="ProductShot AI generates studio-style product photos from a text prompt — describe your product, pick a background style, and get images back."
    >
      <p>
        It is built for e-commerce sellers and brands who need professional product imagery at
        scale, without a photography studio. The free engine takes about 45 seconds per image
        and adds a small watermark.
      </p>
      <p>
        The product is available as a hosted subscription, and the source code is also
        available to buy for teams that want to run it themselves.
      </p>
    </SimplePage>
  )
}
