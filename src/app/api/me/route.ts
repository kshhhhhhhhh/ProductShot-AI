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
 * When no database is configured (no DATABASE_URL) — or the database
 * cannot be reached — it returns the Free-plan defaults with 200
 * instead of failing, so the dashboard keeps rendering.
 */
export async function GET() {
  // Free-plan defaults served when there is no database to read from.
  // The dashboard renders from these values and already tolerates a
  // failed /api/me call, so the API must never 500 for a missing DB.
  const fallback = () =>
    NextResponse.json({
      plan: "FREE",
      generationsUsed: 0,
      totalGenerations: 0,
      generationsReset: null,
      stripeCurrentPeriodEnd: null,
      hasStripeCustomer: false,
    })

  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // No database configured (e.g. a deployment without DATABASE_URL):
    // serve the Free-plan defaults instead of crashing in Prisma,
    // which throws "Environment variable not found: DATABASE_URL".
    if (!process.env.DATABASE_URL) {
      return fallback()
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
      // Billing page: when the paid period ends, and whether there is a
      // Stripe customer to manage in the portal at all.
      stripeCurrentPeriodEnd: user.stripeCurrentPeriodEnd,
      hasStripeCustomer: Boolean(user.stripeCustomerId),
    })
  } catch (error) {
    // A database that is configured but unreachable (bad URL, Prisma
    // initialization failure) must not 500 the dashboard either — the
    // Free-plan defaults keep every dashboard page rendering.
    console.error("GET /api/me error:", error)
    return fallback()
  }
}
