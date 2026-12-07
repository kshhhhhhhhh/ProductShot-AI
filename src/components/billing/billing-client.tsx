"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PLAN_CONFIG, type PlanType } from "@/lib/stripe"
import { PLAN_LABELS } from "@/lib/utils"
import { CheckoutButton, ManageSubscriptionButton } from "@/components/billing/checkout-button"

interface MeResponse {
  plan: PlanType
  generationsUsed: number
  totalGenerations: number
  generationsReset: string | null
  stripeCurrentPeriodEnd: string | null
  hasStripeCustomer: boolean
}

function safePlan(plan: unknown): PlanType {
  return plan && typeof plan === "string" && plan in PLAN_CONFIG
    ? (plan as PlanType)
    : "FREE"
}

export function BillingClient({
  planParam,
  checkoutSuccess,
}: {
  planParam: "PRO" | "BUSINESS" | null
  checkoutSuccess: boolean
}) {
  const [me, setMe] = useState<MeResponse | null>(null)
  const [meError, setMeError] = useState(false)
  const [stripeConfigured, setStripeConfigured] = useState<boolean | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: MeResponse) => {
        if (!cancelled) setMe(data)
      })
      .catch(() => {
        if (!cancelled) setMeError(true)
      })
    fetch("/api/checkout")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: { stripeConfigured?: boolean }) => {
        if (!cancelled) setStripeConfigured(data.stripeConfigured ?? false)
      })
      .catch(() => {
        if (!cancelled) setStripeConfigured(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const plan = safePlan(me?.plan)
  const planConfig = PLAN_CONFIG[plan] ?? PLAN_CONFIG.FREE
  const monthlyGenerations = planConfig.monthlyGenerations
  // Only offer checkout for a plan above the current one.
  const upgradeTarget: "PRO" | "BUSINESS" | null =
    planParam && (plan === "FREE" || (plan === "PRO" && planParam === "BUSINESS"))
      ? planParam
      : plan === "FREE"
        ? "PRO"
        : plan === "PRO"
          ? "BUSINESS"
          : null

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Billing</h1>
        <p className="text-muted-foreground mt-1">Your subscription and payment details.</p>
      </div>

      {checkoutSuccess && (
        <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm" role="status">
          <p className="font-medium">Checkout complete — thank you.</p>
          <p className="text-muted-foreground mt-1">
            Your subscription is being activated. If your plan hasn&apos;t changed here in a few
            minutes, refresh the page.
          </p>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Subscription</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {meError ? (
            <p className="text-muted-foreground">
              Couldn&apos;t load your plan — showing the Free plan defaults. Paid checkout status
              is below.
            </p>
          ) : !me ? (
            <p className="text-muted-foreground">Loading your plan…</p>
          ) : (
            <div className="space-y-1">
              <p>
                You&apos;re on the <span className="font-semibold">{PLAN_LABELS[plan] ?? plan}</span>{" "}
                plan
                {monthlyGenerations === -1
                  ? " (unlimited generations)"
                  : ` (${monthlyGenerations} generations per month, ${me.generationsUsed} used)`}
                .
              </p>
              <p className="text-sm text-muted-foreground">
                {me.totalGenerations} generation{me.totalGenerations === 1 ? "" : "s"} in total.
              </p>
              {me.stripeCurrentPeriodEnd && (
                <p className="text-sm text-muted-foreground">
                  Current billing period ends{" "}
                  {new Date(me.stripeCurrentPeriodEnd).toLocaleDateString("en-US", {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                  .
                </p>
              )}
              {plan !== "FREE" && !me.hasStripeCustomer && (
                <p className="text-sm text-muted-foreground">
                  No Stripe customer is linked to this account yet, so there&apos;s no
                  subscription to manage — complete a checkout first.
                </p>
              )}
            </div>
          )}

          {stripeConfigured === false && (
            <p className="text-sm text-muted-foreground">
              Paid checkout isn&apos;t set up yet — Stripe isn&apos;t configured on this deployment.
            </p>
          )}

          {planParam && upgradeTarget === planParam && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
              <p className="font-medium">You picked the {PLAN_CONFIG[planParam].name} plan.</p>
              <p className="text-muted-foreground mt-1">
                ${PLAN_CONFIG[planParam].priceMonthly}/month
                {PLAN_CONFIG[planParam].priceAnnual
                  ? ` or $${PLAN_CONFIG[planParam].priceAnnual}/year`
                  : ""}{" "}
                — start checkout below, or pick a different plan on the pricing page.
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            {upgradeTarget && (
              <CheckoutButton plan={upgradeTarget} variant="default" wrapperClassName="sm:w-auto">
                {`Upgrade to ${PLAN_CONFIG[upgradeTarget].name}`}
              </CheckoutButton>
            )}
            {plan !== "FREE" && me?.hasStripeCustomer && (
              <ManageSubscriptionButton wrapperClassName="sm:w-auto">
                Manage Subscription
              </ManageSubscriptionButton>
            )}
            <Button variant="outline" asChild>
              <Link href="/pricing">View Plans</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/dashboard">Back to Dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
