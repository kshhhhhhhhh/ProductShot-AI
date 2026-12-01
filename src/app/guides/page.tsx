import { SimplePage } from "@/components/landing/simple-page"
import Link from "next/link"

export default function GuidesPage() {
  return (
    <SimplePage
      title="Guides"
      intro="Practical guides for getting good product photos with ProductShot AI."
    >
      <p>
        Start with the demo to see what each background style does, then upload a clean,
        well-lit product photo on a plain background for the best results.
      </p>
      <p>
        <Link href="/demo" className="text-primary hover:underline">See the demo</Link>
        {" — or "}
        <Link href="/templates" className="text-primary hover:underline">browse prompt templates</Link>
        .
      </p>
    </SimplePage>
  )
}
