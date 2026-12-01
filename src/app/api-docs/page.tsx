import { SimplePage } from "@/components/landing/simple-page"

export default function ApiDocsPage() {
  return (
    <SimplePage
      title="API Reference"
      intro="API access is available on Business plans. These are the endpoints the app itself uses."
    >
      <div>
        <h2 className="font-semibold text-foreground">Create a generation — POST /api/generate</h2>
        <p>Multipart form data with an <code>image</code> file and a <code>settings</code> JSON string. Returns <code>{`{ "generationId": "clx..." }`}</code>.</p>
      </div>
      <div>
        <h2 className="font-semibold text-foreground">Check generation status — GET /api/generate/:id</h2>
        <p>Returns the generation status (<code>PENDING</code>, <code>PROCESSING</code>, <code>COMPLETED</code> or <code>FAILED</code>), the output image URLs when complete, and the prompt and settings used.</p>
      </div>
      <p>API keys and usage limits are managed from your account. Contact support if you need help getting started.</p>
    </SimplePage>
  )
}
