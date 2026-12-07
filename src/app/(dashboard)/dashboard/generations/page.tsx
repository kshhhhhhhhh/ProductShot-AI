import { auth } from "@clerk/nextjs/server"
import { revalidatePath } from "next/cache"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Image as ImageIcon, Download, RotateCcw, Trash2 } from "lucide-react"
import { prisma } from "@/lib/db"
import { CopyButtonClient } from "./copy-button"

export const dynamic = "force-dynamic"

/**
 * Generation history — real rows from the Generation table, newest first.
 * Delete is a server action in this file (ownership-checked: the row must
 * belong to the signed-in user's DB row). Retry links to the Generate page:
 * that page does not read a ?prompt= parameter, so the prompt is shown
 * with a copy button instead of a silent prefill that would do nothing.
 */
async function deleteGeneration(formData: FormData) {
  "use server"
  const { userId } = await auth()
  if (!userId) return
  const id = String(formData.get("id") ?? "")
  if (!id || !process.env.DATABASE_URL) return
  const user = await prisma.user.findUnique({ where: { clerkId: userId } })
  if (!user) return
  const existing = await prisma.generation.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  })
  if (!existing) return
  await prisma.generation.delete({ where: { id } })
  revalidatePath("/dashboard/generations")
  revalidatePath("/dashboard")
  revalidatePath("/dashboard/analytics")
}

function engineFromSettings(settings: unknown): string | null {
  if (!settings || typeof settings !== "object") return null
  const s = settings as Record<string, unknown>
  return typeof s.engine === "string" && s.engine.trim() !== "" ? s.engine : null
}

function CopyPromptButton({ prompt }: { prompt: string }) {
  return <CopyButtonClient prompt={prompt} />
}

export default async function GenerationsPage() {
  const { userId } = await auth()
  if (!userId) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">Please sign in to view your generations.</p>
      </div>
    )
  }

  let generations: {
    id: string
    prompt: string
    settings: unknown
    inputImageUrl: string
    outputImageUrls: string[]
    status: string
    errorMessage: string | null
    creditsUsed: number
    createdAt: Date
  }[] = []
  let dbConfigured = Boolean(process.env.DATABASE_URL)
  let dbError = false

  if (dbConfigured) {
    try {
      const user = await prisma.user.findUnique({ where: { clerkId: userId } })
      if (user) {
        generations = await prisma.generation.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            prompt: true,
            settings: true,
            inputImageUrl: true,
            outputImageUrls: true,
            status: true,
            errorMessage: true,
            creditsUsed: true,
            createdAt: true,
          },
        })
      }
    } catch (error) {
      console.error("Generations load error:", error)
      dbError = true
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">My Generations</h1>
          <p className="text-muted-foreground mt-1">All of your AI-generated product photos in one place.</p>
        </div>
        <Button asChild>
          <Link href="/dashboard/generate">Generate New</Link>
        </Button>
      </div>

      {!dbConfigured && (
        <p className="text-sm text-destructive">
          No database is connected, so generations aren&apos;t saved yet. History will appear
          here once a database is configured.
        </p>
      )}
      {dbError && (
        <p className="text-sm text-destructive">Couldn&apos;t load your generations — please try again.</p>
      )}

      {generations.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Generations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8">
              <ImageIcon className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No generations yet.</p>
              <p className="text-sm text-muted-foreground mt-1">
                Generated images will appear here once you create your first set.
              </p>
              <Button asChild className="mt-4">
                <Link href="/dashboard/generate">Generate Now</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {generations.map((g) => {
            const engine = engineFromSettings(g.settings)
            return (
              <Card key={g.id} className="flex flex-col overflow-hidden">
                <div className="relative aspect-square bg-muted">
                  {g.outputImageUrls[0] ? (
                    // Plain <img>: outputs live on external hosts with no
                    // remotePatterns configured in next.config.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={g.outputImageUrls[0]}
                      alt={g.prompt}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <ImageIcon className="h-10 w-10 text-muted-foreground" />
                    </div>
                  )}
                  <span className="absolute left-2 top-2">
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
                  </span>
                </div>
                <CardContent className="flex flex-1 flex-col gap-2 pt-4">
                  <p className="line-clamp-2 text-sm font-medium">{g.prompt}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(g.createdAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                    {engine ? ` · ${engine}` : ""}
                    {` · ${g.outputImageUrls.length} image${g.outputImageUrls.length === 1 ? "" : "s"}`}
                    {` · ${g.creditsUsed} credit${g.creditsUsed === 1 ? "" : "s"}`}
                  </p>
                  {g.status === "FAILED" && g.errorMessage && (
                    <p className="text-xs text-destructive">Failed: {g.errorMessage}</p>
                  )}
                  {g.outputImageUrls.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {g.outputImageUrls.slice(1).map((url) => (
                        <a key={url} href={url} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="" className="h-12 w-12 rounded object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    {g.outputImageUrls.map((url, i) => (
                      <Button key={url} variant="outline" size="sm" asChild>
                        <a href={url} download target="_blank" rel="noreferrer">
                          <Download className="mr-1 h-3 w-3" />
                          {g.outputImageUrls.length > 1 ? `Image ${i + 1}` : "Download"}
                        </a>
                      </Button>
                    ))}
                    {g.status === "FAILED" && (
                      <Button variant="outline" size="sm" asChild>
                        <Link href="/dashboard/generate">
                          <RotateCcw className="mr-1 h-3 w-3" />
                          Retry
                        </Link>
                      </Button>
                    )}
                    {g.status === "FAILED" && <CopyPromptButton prompt={g.prompt} />}
                    <form action={deleteGeneration} className="ml-auto">
                      <input type="hidden" name="id" value={g.id} />
                      <Button variant="ghost" size="sm" type="submit" className="text-destructive hover:text-destructive">
                        <Trash2 className="mr-1 h-3 w-3" />
                        Delete
                      </Button>
                    </form>
                  </div>
                  {g.status === "FAILED" && (
                    <p className="text-xs text-muted-foreground">
                      Retry opens the Generate page — copy the prompt above and paste it there.
                      The Generate page doesn&apos;t accept a prefilled prompt from a link yet.
                    </p>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
