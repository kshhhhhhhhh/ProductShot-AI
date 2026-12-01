import { SimplePage } from "@/components/landing/simple-page"

export default function TermsPage() {
  return (
    <SimplePage
      title="Terms of Service"
      intro="A short summary of the terms for using ProductShot AI."
    >
      <p>
        By using ProductShot AI you agree to use it only for images you have the right to use,
        and not to generate misleading, unlawful, or infringing content. Generations are
        limited by your plan; unused generations do not roll over unless your plan says so.
      </p>
      <p>
        The service is provided as-is, and the source code — where purchased — is licensed
        for your own use and may not be redistributed or resold. Subscriptions can be
        cancelled at any time and remain active until the end of the paid period.
      </p>
      <p>This page is a summary, not legal advice. Full terms will replace it before launch.</p>
    </SimplePage>
  )
}
