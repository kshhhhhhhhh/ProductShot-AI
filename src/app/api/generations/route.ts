// GET /api/generations — the signed-in user's generation history.
//
// Read-only, scoped to the current Clerk user: a user can only ever
// see their own Generation rows. Newest first. The dashboard history
// page reads this; no other page needs to query the Generation table
// directly.
import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const user = await prisma.user.findUnique({ where: { clerkId: userId } })
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const url = new URL(request.url)
  const limitRaw = parseInt(url.searchParams.get("limit") ?? "20", 10)
  const limit = Number.isFinite(limitRaw)
    ? Math.min(100, Math.max(1, limitRaw))
    : 20

  const rows = await prisma.generation.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      prompt: true,
      negativePrompt: true,
      settings: true,
      inputImageUrl: true,
      outputImageUrls: true,
      status: true,
      replicatePredictionId: true,
      errorMessage: true,
      creditsUsed: true,
      createdAt: true,
      completedAt: true,
    },
  })

  return NextResponse.json({ generations: rows })
}
