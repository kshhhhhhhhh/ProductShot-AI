import { SimplePage } from "@/components/landing/simple-page"

export default function AffiliatePage() {
  return (
    <SimplePage
      title="Affiliate Program"
      intro="There is no affiliate program yet."
    >
      <p>
        If you&apos;d like to partner with ProductShot AI, write to{" "}
        <a href="mailto:support@productshot.ai" className="text-primary hover:underline">
          support@productshot.ai
        </a>
        .
      </p>
    </SimplePage>
  )
}
