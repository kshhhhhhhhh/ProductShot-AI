import { auth, currentUser } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Returns the signed-in user's plan and usage from the database.
 * Creates the DB user on first sight (Clerk is the source of identity;
 * the DB row is the source of plan/usage). Never trusts a plan value
 * from the client or from the Clerk user object, which has no `plan`.
 */
export async function GET() {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    let user = await prisma.user.findUnique({ where: { clerkId: userId } })

    if (!user) {
      const clerkUser = await currentUser()
      const email =
        clerkUser?.primaryEmailAddress?.emailAddress ??
        clerkUser?.emailAddresses?.[0]?.emailAddress
      if (!email) {
        return NextResponse.json({ error: "User not found" }, { status: 404 })
      }
      user = await prisma.user.create({
        data: {
          clerkId: userId,
          email,
          name: clerkUser?.fullName ?? clerkUser?.firstName ?? null,
          imageUrl: clerkUser?.imageUrl ?? null,
        },
      })
    }

    const totalGenerations = await prisma.generation.count({
      where: { userId: user.id },
    })

    return NextResponse.json({
      plan: user.plan,
      generationsUsed: user.generationsUsed,
      totalGenerations,
      generationsReset: user.generationsReset,
    })
  } catch (error) {
    console.error("GET /api/me error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
