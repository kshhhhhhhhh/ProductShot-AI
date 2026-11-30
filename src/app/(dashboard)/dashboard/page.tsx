"use client"

import { useUser } from "@clerk/nextjs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Sparkles, Image, TrendingUp, Clock, DollarSign } from "lucide-react"
import { formatNumber, PLAN_LABELS, PLAN_COLORS } from "@/lib/utils"
import { PLAN_CONFIG } from "@/lib/stripe"

export default function DashboardPage() {
  const { user, isLoaded } = useUser()

  if (!isLoaded) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-muted-foreground">Please sign in to access the dashboard.</p>
      </div>
    )
  }

  const planConfig = PLAN_CONFIG[user.plan as keyof typeof PLAN_CONFIG]
  const remainingGenerations = planConfig.monthlyGenerations === -1
    ? "Unlimited"
    : Math.max(0, planConfig.monthlyGenerations - 0)

  const stats = [
    {
      name: "Total Generations",
      value: "0",
      icon: Image,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
    {
      name: "This Month",
      value: "0",
      icon: Sparkles,
      color: "text-purple-500",
      bg: "bg-purple-500/10",
    },
    {
      name: "Remaining",
      value: remainingGenerations,
      icon: TrendingUp,
      color: "text-green-500",
      bg: "bg-green-500/10",
    },
    {
      name: "Plan",
      value: PLAN_LABELS[user.plan],
      icon: DollarSign,
      color: "text-amber-500",
      bg: "bg-amber-500/10",
    },
  ]

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Welcome back, {user.firstName || "there"}! 👋</h1>
          <p className="text-muted-foreground mt-1">Here's what's happening with your generations.</p>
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
            <div className={`p-4 rounded-lg border ${PLAN_COLORS[user.plan]}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">{PLAN_LABELS[user.plan]}</p>
                  <p className="text-sm text-muted-foreground">
                    {planConfig.monthlyGenerations === -1
                      ? "Unlimited generations"
                      : `${planConfig.monthlyGenerations} generations/month`}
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
                  0 / {planConfig.monthlyGenerations === -1 ? "∞" : planConfig.monthlyGenerations}
                </span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: "0%" }} />
              </div>
            </div>

            {user.plan === "FREE" && (
              <Button asChild className="w-full">
                <Link href="/pricing">Upgrade to Pro</Link>
              </Button>
            )}

            {user.plan !== "ENTERPRISE" && user.plan !== "FREE" && (
              <Button variant="outline" asChild className="w-full">
                <Link href="/dashboard/billing">Manage Subscription</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}