"use client"

import { useEffect, useState } from "react"
import { useUser } from "@clerk/nextjs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Sparkles, Image, TrendingUp, DollarSign } from "lucide-react"
import { PLAN_LABELS, PLAN_COLORS } from "@/lib/utils"
import { PLAN_CONFIG, type PlanType } from "@/lib/stripe"
import { CheckoutButton, ManageSubscriptionButton } from "@/components/billing/checkout-button"

interface MeResponse {
  plan: PlanType
  generationsUsed: number
  totalGenerations: number
}

function safePlan(plan: unknown): PlanType {
  return plan && typeof plan === "string" && plan in PLAN_CONFIG
    ? (plan as PlanType)
    : "FREE"
}

export default function DashboardPage() {
  const { user, isLoaded } = useUser()
  const [me, setMe] = useState<MeResponse | null>(null)
  const [meError, setMeError] = useState(false)

  useEffect(() => {
    if (!isLoaded || !user) return
    let cancelled = false
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: MeResponse) => {
        if (!cancelled) setMe(data)
      })
      .catch(() => {
        if (!cancelled) setMeError(true)
      })
    return () => {
      cancelled = true
    }
  }, [isLoaded, user])

  if (!isLoaded) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">Please sign in to access the dashboard.</p>
      </div>
    )
  }

  // Safe FREE fallback while /api/me loads or if it fails — the page
  // must never crash on a missing/unknown plan.
  const plan = safePlan(me?.plan)
  const planConfig = PLAN_CONFIG[plan] ?? PLAN_CONFIG.FREE
  const generationsUsed = me?.generationsUsed ?? 0
  const totalGenerations = me?.totalGenerations ?? 0
  const monthlyGenerations = planConfig.monthlyGenerations
  const remainingGenerations =
    monthlyGenerations === -1 ? "Unlimited" : Math.max(0, monthlyGenerations - generationsUsed)
  const usedPercent =
    monthlyGenerations === -1
      ? 0
      : Math.min(100, Math.round((generationsUsed / monthlyGenerations) * 100))

  const stats = [
    {
      name: "Total Generations",
      value: String(totalGenerations),
      icon: Image,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
    {
      name: "This Month",
      value: String(generationsUsed),
      icon: Sparkles,
      color: "text-purple-500",
      bg: "bg-purple-500/10",
    },
    {
      name: "Remaining",
      value: String(remainingGenerations),
      icon: TrendingUp,
      color: "text-green-500",
      bg: "bg-green-500/10",
    },
    {
      name: "Plan",
      value: PLAN_LABELS[plan] ?? plan,
      icon: DollarSign,
      color: "text-amber-500",
      bg: "bg-amber-500/10",
    },
  ]

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Welcome back, {user.firstName || "there"}!</h1>
          <p className="text-muted-foreground mt-1">Here&apos;s what&apos;s happening with your generations.</p>
          {meError && (
            <p className="text-sm text-destructive mt-1">
              Couldn&apos;t load your plan and usage — showing the Free plan defaults.
            </p>
          )}
        </div>
        <Link href="/dashboard/generate">
          <Button size="lg">
            <Sparkles className="mr-2 h-4 w-4" />
            Generate New
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.name}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.name}</CardTitle>
              <stat.icon className={`h-4 w-4 ${stat.color} ${stat.bg} p-1 rounded-full`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Recent Generations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8">
              <Sparkles className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No generations yet. Create your first product photos!</p>
              <p className="text-sm text-muted-foreground mt-1">
                Generations run in your browser and aren&apos;t saved here yet — saving history
                needs a connected database.
              </p>
              <Button asChild className="mt-4">
                <Link href="/dashboard/generate">Generate Now</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="col-span-3">
          <CardHeader>
            <CardTitle>Your Plan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className={`p-4 rounded-lg border ${PLAN_COLORS[plan] ?? PLAN_COLORS.FREE}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">{PLAN_LABELS[plan] ?? plan}</p>
                  <p className="text-sm text-muted-foreground">
                    {monthlyGenerations === -1
                      ? "Unlimited generations"
                      : `${monthlyGenerations} generations/month`}
                  </p>
                </div>
                <span className="text-2xl font-bold">
                  {"priceMonthly" in planConfig ? `$${planConfig.priceMonthly}/mo` : "Free"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Generations used this month</span>
                <span className="font-medium">
                  {generationsUsed} / {monthlyGenerations === -1 ? "∞" : monthlyGenerations}
                </span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${usedPercent}%` }} />
              </div>
            </div>

            {plan === "FREE" && (
              <CheckoutButton plan="PRO" className="w-full">
                Upgrade to Pro
              </CheckoutButton>
            )}

            {plan === "PRO" && (
              <CheckoutButton plan="BUSINESS" variant="outline" className="w-full">
                Upgrade to Business
              </CheckoutButton>
            )}

            {plan !== "ENTERPRISE" && plan !== "FREE" && (
              <ManageSubscriptionButton className="w-full">
                Manage Subscription
              </ManageSubscriptionButton>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
