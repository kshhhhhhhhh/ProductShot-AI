import { auth } from "@clerk/nextjs/server"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { BarChart3, Image as ImageIcon, CheckCircle2, XCircle, Coins } from "lucide-react"
import { prisma } from "@/lib/db"

export const dynamic = "force-dynamic"

/**
 * Analytics — real counts from the Generation table only. No invented
 * numbers: with no generations every figure is zero and the empty state
 * shows. The "chart" is a plain bar list built from actual per-day
 * counts (last 14 days), not a chart library fed with sample data.
 */
export default async function AnalyticsPage() {
  const { userId } = await auth()
  if (!userId) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">Please sign in to view analytics.</p>
      </div>
    )
  }

  const dbConfigured = Boolean(process.env.DATABASE_URL)
  let totals = { total: 0, completed: 0, failed: 0, pending: 0, images: 0, credits: 0 }
  let perDay: { key: string; label: string; count: number }[] = []
  let byEngine: { engine: string; count: number }[] = []
  let dbError = false

  if (dbConfigured) {
    try {
      const user = await prisma.user.findUnique({ where: { clerkId: userId } })
      if (user) {
        const rows = await prisma.generation.findMany({
          where: { userId: user.id },
          select: { status: true, settings: true, outputImageUrls: true, creditsUsed: true, createdAt: true },
        })
        totals.total = rows.length
        totals.completed = rows.filter((r) => r.status === "COMPLETED").length
        totals.failed = rows.filter((r) => r.status === "FAILED").length
        totals.pending = rows.filter((r) => r.status === "PENDING" || r.status === "PROCESSING").length
        totals.images = rows.reduce((sum, r) => sum + r.outputImageUrls.length, 0)
        totals.credits = rows.reduce((sum, r) => sum + r.creditsUsed, 0)

        // Generations per day, last 14 days (UTC date buckets).
        const days: { key: string; label: string; count: number }[] = []
        const now = new Date()
        for (let i = 13; i >= 0; i--) {
          const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i))
          days.push({
            key: d.toISOString().slice(0, 10),
            label: d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
            count: 0,
          })
        }
        const byKey = new Map(days.map((d) => [d.key, d]))
        for (const r of rows) {
          const key = r.createdAt.toISOString().slice(0, 10)
          const day = byKey.get(key)
          if (day) day.count += 1
        }
        perDay = days

        // Generations by engine, from the settings JSON the engine worker stores.
        const engineCounts = new Map<string, number>()
        for (const r of rows) {
          const s = r.settings as Record<string, unknown> | null
          const engine = s && typeof s.engine === "string" && s.engine ? s.engine : "unknown"
          engineCounts.set(engine, (engineCounts.get(engine) ?? 0) + 1)
        }
        byEngine = [...engineCounts.entries()]
          .map(([engine, count]) => ({ engine, count }))
          .sort((a, b) => b.count - a.count)
      }
    } catch (error) {
      console.error("Analytics load error:", error)
      dbError = true
    }
  }

  const maxDay = Math.max(1, ...perDay.map((d) => d.count))
  const stats = [
    { name: "Total generations", value: totals.total, icon: ImageIcon },
    { name: "Completed", value: totals.completed, icon: CheckCircle2 },
    { name: "Failed", value: totals.failed, icon: XCircle },
    { name: "Images produced", value: totals.images, icon: BarChart3 },
    { name: "Credits used (all time)", value: totals.credits, icon: Coins },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Analytics</h1>
        <p className="text-muted-foreground mt-1">
          How your generations are being used — counted from your saved generations only.
        </p>
      </div>

      {!dbConfigured && (
        <p className="text-sm text-destructive">
          No database is connected, so there&apos;s nothing to count yet. Analytics will appear
          here once a database is configured and generations are saved.
        </p>
      )}
      {dbError && (
        <p className="text-sm text-destructive">Couldn&apos;t load analytics — please try again.</p>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        {stats.map((stat) => (
          <Card key={stat.name}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.name}</CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {totals.total === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Usage Analytics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8">
              <BarChart3 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No analytics yet.</p>
              <p className="text-sm text-muted-foreground mt-1">
                Charts and usage breakdowns will appear here once you have generations — these
                numbers are counted from your saved generations, never estimated.
              </p>
              <Button asChild className="mt-4">
                <Link href="/dashboard/generate">Generate Now</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-7">
          <Card className="col-span-4">
            <CardHeader>
              <CardTitle>Generations per day — last 14 days</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {perDay.map((d) => (
                  <li key={d.key} className="flex items-center gap-3 text-sm">
                    <span className="w-16 shrink-0 text-muted-foreground">{d.label}</span>
                    <span
                      className="h-5 rounded bg-primary/80"
                      style={{ width: `${Math.max(d.count > 0 ? 4 : 0, (d.count / maxDay) * 100)}%` }}
                    />
                    <span className="font-medium">{d.count}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground mt-4">
                {totals.pending > 0
                  ? `${totals.pending} generation${totals.pending === 1 ? " is" : "s are"} still pending or processing.`
                  : "No generations are pending or processing."}
              </p>
            </CardContent>
          </Card>
          <Card className="col-span-3">
            <CardHeader>
              <CardTitle>Generations by engine</CardTitle>
            </CardHeader>
            <CardContent>
              {byEngine.length === 0 ? (
                <p className="text-sm text-muted-foreground">No engine data recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {byEngine.map((row) => (
                    <li key={row.engine} className="flex items-center justify-between text-sm">
                      <span>{row.engine}</span>
                      <span className="font-medium">
                        {row.count} ({Math.round((row.count / totals.total) * 100)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground mt-4">
                Engine is read from each generation&apos;s saved settings; rows without one are
                counted as &ldquo;unknown&rdquo;.
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
