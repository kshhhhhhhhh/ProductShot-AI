import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Package } from "lucide-react"

export default function BrandKitsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Brand Kits</h1>
        <p className="text-muted-foreground mt-1">
          Save your brand colors, logos, and style presets for consistent catalog imagery.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Your Brand Kits</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">You haven&apos;t created a brand kit yet.</p>
            <p className="text-sm text-muted-foreground mt-1">
              Brand kit creation isn&apos;t available in this version yet. To enable it, the app
              needs a connected database — then you&apos;ll be able to save brand colors, logos,
              and style presets here and apply them to every generation.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
