import { SimplePage } from "@/components/landing/simple-page"

const templates = [
  { name: "Clean Studio", prompt: "professional product photography, clean white studio background, soft even lighting, subtle shadows" },
  { name: "Lifestyle", prompt: "lifestyle product photography, natural home setting, warm ambient lighting, cozy atmosphere" },
  { name: "Outdoor", prompt: "outdoor product photography, natural sunlight, beautiful bokeh background, golden hour lighting" },
  { name: "Dark Moody", prompt: "dark moody product photography, dramatic rim lighting, black background, luxury premium feel" },
]

export default function TemplatesPage() {
  return (
    <SimplePage
      title="Prompt Templates"
      intro="The prompts behind the background styles in the demo — use them as a starting point for your own generations."
    >
      <ul className="space-y-4">
        {templates.map((t) => (
          <li key={t.name}>
            <p className="font-semibold text-foreground">{t.name}</p>
            <p className="font-mono text-sm bg-muted px-2 py-1 rounded inline-block mt-1">{t.prompt}</p>
          </li>
        ))}
      </ul>
    </SimplePage>
  )
}
