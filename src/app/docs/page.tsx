import { SimplePage } from "@/components/landing/simple-page"
import Link from "next/link"

export default function DocsPage() {
  return (
    <SimplePage
      title="Documentation"
      intro="How to use ProductShot AI, from your first upload to your first set of studio-quality photos."
    >
      <p>Full documentation is being written. For now, the quickest way to learn the product is the demo — it shows each background style with the prompt used.</p>
      <p>
        <Link href="/demo" className="text-primary hover:underline">See the demo</Link>
        {" — or "}
        <Link href="/pricing" className="text-primary hover:underline">see pricing</Link>
        .
      </p>
    </SimplePage>
  )
}
