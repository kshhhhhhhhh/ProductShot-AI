import { auth, currentUser } from "@clerk/nextjs/server"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { MagicBentoGrid } from "@/components/magic-bento-grid"
import { GlassIconNav } from "@/components/glass-icon-nav"
import { Badge } from "@/components/ui/badge"
import { Sparkles, Image as ImageIcon, TrendingUp, DollarSign } from "lucide-react"
import { PLAN_LABELS, PLAN_COLORS } from "@/lib/utils"
import { PLANS, formatAllowance } from "@/lib/plans"
import { getUsage } from "@/lib/credits"
import { prisma } from "@/lib/db"
import { getApiKey } from "@/lib/apiKeys"
import {
  CheckoutButton,
  ManageSubscriptionButton,
} from "@/components/billing/checkout-button"

export const dynamic = "force-dynamic"

/**
 * Dashboard home — real data only.
 * Plan + usage come from the Prisma User row (created on first sight from
 * Clerk); recent generations come from the Generation table, newest first.
 * When no database is configured the page still renders with Free-plan
 * defaults and an honest note — it never shows invented numbers.
 */
export default async function DashboardPage() {
  const { userId } = await auth()
  const clerkUser = await currentUser()
  if (!userId || !clerkUser) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">Please sign in to access the dashboard.</p>
      </div>
    )
  }

  const dbConfigured = Boolean(process.env.DATABASE_URL)
  let usage = getUsage({ plan: "FREE", generationsUsed: 0 })
  let totalGenerations = 0
  let recent: {
    id: string
    prompt: string
    status: string
    outputImageUrls: string[]
    creditsUsed: number
    createdAt: Date
  }[] = []
  let dbError = false

  if (dbConfigured) {
    try {
      let user = await prisma.user.findUnique({ where: { clerkId: userId } })
      if (!user) {
        const email =
          clerkUser.primaryEmailAddress?.emailAddress ??
          clerkUser.emailAddresses?.[0]?.emailAddress
        if (email) {
          user = await prisma.user.create({
            data: {
              clerkId: userId,
              email,
              name: clerkUser.fullName ?? clerkUser.firstName ?? null,
              imageUrl: clerkUser.imageUrl ?? null,
            },
          })
        }
      }
      if (user) {
        usage = getUsage(user)
        totalGenerations = await prisma.generation.count({ where: { userId: user.id } })
        recent = await prisma.generation.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            prompt: true,
            status: true,
            outputImageUrls: true,
            creditsUsed: true,
            createdAt: true,
          },
        })
      }
    } catch (error) {
      console.error("Dashboard load error:", error)
      dbError = true
    }
  }

  const plan = usage.plan
  const planInfo = PLANS[plan]
  const stripeConfigured = Boolean(await getApiKey("STRIPE_SECRET_KEY").catch(() => null))
  const firstName = clerkUser.firstName || "there"

  const stats = [
    { name: "Total Generations", value: String(totalGenerations), icon: ImageIcon, color: "text-primary", bg: "bg-primary/10" },
    { name: "This Month", value: String(usage.used), icon: Sparkles, color: "text-orange-600", bg: "bg-orange-600/10" },
    {
      name: "Remaining",
      value: usage.allowance === -1 ? "Unlimited" : String(usage.remaining),
      icon: TrendingUp,
      color: "text-green-500",
      bg: "bg-green-500/10",
    },
    { name: "Plan", value: PLAN_LABELS[plan] ?? plan, icon: DollarSign, color: "text-amber-500", bg: "bg-amber-500/10" },
  ]

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Welcome back, {firstName}!</h1>
          <p className="text-muted-foreground mt-1">Here&apos;s what&apos;s happening with your generations.</p>
          {!dbConfigured && (
            <p className="text-sm text-destructive mt-1">
              No database is connected, so usage and history aren&apos;t saved yet — showing the
              Free plan defaults.
            </p>
          )}
          {dbError && (
            <p className="text-sm text-destructive mt-1">
              Couldn&apos;t load your plan and usage — showing the Free plan defaults.
            </p>
          )}
          {!usage.hasCredits && (
            <p className="text-sm text-amber-600 mt-1">
              You&apos;ve used all {usage.allowance} Free generations this month. Upgrade to keep
              generating.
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

      <GlassIconNav />

      <MagicBentoGrid
        columns={4}
        rowHeight={130}
        items={stats.map((stat) => ({
          content: (
            <div className="flex h-full flex-col justify-between p-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">{stat.name}</span>
                <stat.icon className={`h-5 w-5 ${stat.color}`} />
              </div>
              <div className="text-3xl font-bold">{stat.value}</div>
            </div>
          ),
        }))}
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Generations</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/generations">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <div className="text-center py-8">
                <Sparkles className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No generations yet. Create your first product photos!</p>
                <Button asChild className="mt-4">
                  <Link href="/dashboard/generate">Generate Now</Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-3">
                {recent.map((g) => (
                  <li key={g.id} className="flex items-center gap-3">
                    {g.outputImageUrls[0] ? (
                      // Plain <img>: outputs live on external hosts
                      // (Pollinations / Replicate / UploadThing) with no
                      // remotePatterns configured in next.config.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={g.outputImageUrls[0]}
                        alt=""
                        className="h-12 w-12 rounded-md object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-md bg-muted">
                        <ImageIcon className="h-5 w-5 text-muted-foreground" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{g.prompt}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(g.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}{" "}
                        · {g.creditsUsed} credit{g.creditsUsed === 1 ? "" : "s"}
                      </p>
                    </div>
                    <Badge
                      variant={
                        g.status === "COMPLETED"
                          ? "success"
                          : g.status === "FAILED"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {g.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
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
                  <p className="text-sm text-muted-foreground">{formatAllowance(plan)} generations</p>
                </div>
                <span className="text-2xl font-bold">
                  {planInfo.priceMonthly > 0 ? `$${planInfo.priceMonthly}/mo` : "Free"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Generations used this month</span>
                <span className="font-medium">
                  {usage.used} / {usage.allowance === -1 ? "∞" : usage.allowance}
                </span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${usage.usedPercent}%` }} />
              </div>
              {usage.resetDate && (
                <p className="text-xs text-muted-foreground">
                  Usage resets{" "}
                  {new Date(usage.resetDate).toLocaleDateString("en-US", {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              )}
            </div>

            {!stripeConfigured && plan !== "ENTERPRISE" && (
              <p className="text-sm text-muted-foreground">
                Paid checkout isn&apos;t set up yet — Stripe isn&apos;t configured on this deployment.
                Upgrades will be available once a Stripe key is added in the admin panel.
              </p>
            )}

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
            {plan === "ENTERPRISE" && (
              <p className="text-sm text-muted-foreground">
                Enterprise — unlimited generations. Contact support to change your plan.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
