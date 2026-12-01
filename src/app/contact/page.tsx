import { SimplePage } from "@/components/landing/simple-page"

export default function ContactPage() {
  return (
    <SimplePage
      title="Contact"
      intro="Questions about the product, a subscription, or buying the source code? Write to us."
    >
      <p>
        Email:{" "}
        <a href="mailto:support@productshot.ai" className="text-primary hover:underline">
          support@productshot.ai
        </a>
      </p>
      <p>For enterprise and custom plans, mention &ldquo;Enterprise&rdquo; in your message and what you need.</p>
    </SimplePage>
  )
}
