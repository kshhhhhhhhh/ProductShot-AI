import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params

    // No database configured (e.g. a deployment without DATABASE_URL):
    // generation history lives in the database, so say so with a clean
    // 503 instead of crashing in Prisma, which throws "Environment
    // variable not found: DATABASE_URL".
    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        { error: "Generation history isn't available — no database is configured on this deployment." },
        { status: 503 }
      )
    }

    const generation = await prisma.generation.findUnique({
      where: { id },
      include: { user: true },
    })

    if (!generation) {
      return NextResponse.json({ error: "Generation not found" }, { status: 404 })
    }

    if (generation.user.clerkId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    return NextResponse.json({
      id: generation.id,
      status: generation.status,
      outputImageUrls: generation.outputImageUrls,
      errorMessage: generation.errorMessage,
      prompt: generation.prompt,
      settings: generation.settings,
      createdAt: generation.createdAt,
      completedAt: generation.completedAt,
    })
  } catch (error) {
    console.error("Generation status error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}