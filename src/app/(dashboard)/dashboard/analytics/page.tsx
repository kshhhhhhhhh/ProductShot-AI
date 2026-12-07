import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart3 } from "lucide-react"

export default function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Analytics</h1>
        <p className="text-muted-foreground mt-1">How your generations are being used.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Usage Analytics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <BarChart3 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No analytics yet.</p>
            <p className="text-sm text-muted-foreground mt-1">
              Charts and usage breakdowns will appear here once you have generations — generations
              over time, images per style, and usage against your plan.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
