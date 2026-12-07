import { BillingClient } from "@/components/billing/billing-client"

const PLAN_NAMES: Record<string, string> = {
  pro: "PRO",
  business: "BUSINESS",
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; checkout?: string }>
}) {
  const params = await searchParams
  // A plan carried through sign-up (or picked on /pricing) is shown as a
  // pre-selected checkout, not silently dropped.
  const planParam =
    params.plan && params.plan.toLowerCase() in PLAN_NAMES
      ? (PLAN_NAMES[params.plan.toLowerCase()] as "PRO" | "BUSINESS")
      : null
  const checkoutSuccess = params.checkout === "success"

  return <BillingClient planParam={planParam} checkoutSuccess={checkoutSuccess} />
}
