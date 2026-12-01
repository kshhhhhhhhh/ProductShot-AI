import { SimplePage } from "@/components/landing/simple-page"

export default function StatusPage() {
  return (
    <SimplePage
      title="System Status"
      intro="There is no automated status page yet."
    >
      <p>
        If the service is unavailable, it will be fixed as soon as possible. For outages or
        urgent issues, write to{" "}
        <a href="mailto:support@productshot.ai" className="text-primary hover:underline">
          support@productshot.ai
        </a>
        .
      </p>
    </SimplePage>
  )
}
