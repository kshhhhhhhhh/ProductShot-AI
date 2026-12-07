import { SimplePage } from "@/components/landing/simple-page"

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ enterprise?: string }>
}) {
  const { enterprise } = await searchParams
  const isEnterprise = enterprise === "true"

  const enterpriseMailto =
    "mailto:support@productshot.ai?subject=Enterprise%20plan%20enquiry&body=" +
    encodeURIComponent(
      "Hi ProductShot AI team,\n\nWe're interested in an Enterprise plan. A few details:\n\n- How many images do you generate per month?\n- Do you need SSO/SAML, a custom SLA, or on-premise deployment?\n- Anything else we should know?\n\nThanks!"
    )

  return (
    <SimplePage
      title="Contact"
      intro="Questions about the product, a subscription, or buying the source code? Write to us."
    >
      {isEnterprise && (
        <p className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <span className="font-semibold">Enterprise enquiry.</span> Tell us about your
          volume, SLA needs, and timeline — for example, how many images you generate per
          month, and whether you need SSO/SAML or on-premise deployment.
        </p>
      )}
      <p>
        Email:{" "}
        <a
          href={isEnterprise ? enterpriseMailto : "mailto:support@productshot.ai"}
          className="text-primary hover:underline"
        >
          support@productshot.ai
        </a>
        {isEnterprise && " (opens with an Enterprise subject line)"}
      </p>
      <p>For enterprise and custom plans, mention &ldquo;Enterprise&rdquo; in your message and what you need.</p>
    </SimplePage>
  )
}
