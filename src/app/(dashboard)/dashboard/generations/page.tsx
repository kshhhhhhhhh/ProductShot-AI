import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Image } from "lucide-react"

export default function GenerationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">My Generations</h1>
        <p className="text-muted-foreground mt-1">All of your AI-generated product photos in one place.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Generations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <Image className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No generations yet.</p>
            <p className="text-sm text-muted-foreground mt-1">
              Generated images will appear here once you create your first set. Generations run
              in your browser and aren&apos;t saved yet — saving history needs a connected
              database.
            </p>
            <Button asChild className="mt-4">
              <Link href="/dashboard/generate">Generate Now</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
