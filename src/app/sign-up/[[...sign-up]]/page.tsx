import { SignUp } from "@clerk/nextjs"

const PLAN_NAMES: Record<string, string> = {
  pro: "Pro",
  business: "Business",
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>
}) {
  const { plan } = await searchParams
  // A plan picked on /pricing is carried through sign-up instead of
  // being silently dropped: after creating the account the user lands
  // on billing with that plan pre-selected for checkout.
  const chosenPlan = plan && plan.toLowerCase() in PLAN_NAMES ? plan.toLowerCase() : null
  const fallbackRedirectUrl = chosenPlan
    ? `/dashboard/billing?plan=${chosenPlan}`
    : "/dashboard"

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-4">
        {chosenPlan && (
          <p className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-center text-sm">
            You picked the <span className="font-semibold">{PLAN_NAMES[chosenPlan]} plan</span> —
            create your account and you&apos;ll go straight to checkout.
          </p>
        )}
        <div className="flex justify-center">
          <SignUp
            routing="path"
            path="/sign-up"
            signInUrl="/sign-in"
            fallbackRedirectUrl={fallbackRedirectUrl}
            appearance={{
              elements: {
                formButtonPrimary: "bg-primary hover:bg-primary/90 text-primary-foreground",
                card: "shadow-lg",
              },
              variables: {
                colorPrimary: "#3b82f6",
              },
            }}
          />
        </div>
      </div>
    </div>
  )
}
