import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import Stripe from "stripe"
import { getApiKey } from "@/lib/apiKeys"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Stripe customer billing portal (manage/cancel subscription).
 * POST returns { url } for the portal session. 503 when Stripe isn't
 * configured; 400 when the user has no Stripe customer yet (nothing to
 * manage — they haven't completed a checkout).
 */
export async function POST(request: Request) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const secretKey = await getApiKey("STRIPE_SECRET_KEY")
    if (!secretKey) {
      return NextResponse.json(
        {
          error:
            "Paid billing isn't set up yet — no Stripe secret key is configured. Add one in the admin panel (Settings → API Keys) or set STRIPE_SECRET_KEY.",
        },
        { status: 503 }
      )
    }

    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        { error: "Billing isn't available — no database is configured on this deployment." },
        { status: 503 }
      )
    }

    const { prisma } = await import("@/lib/db")
    const user = await prisma.user.findUnique({ where: { clerkId: userId } })
    if (!user?.stripeCustomerId) {
      return NextResponse.json(
        { error: "No Stripe customer yet — complete a checkout first, then you can manage it here." },
        { status: 400 }
      )
    }

    const stripe = new Stripe(secretKey, {
      apiVersion: "2026-11-18.endive",
      typescript: true,
    })

    const origin = new URL(request.url).origin
    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${origin}/dashboard/billing`,
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error("POST /api/billing-portal error:", error)
    return NextResponse.json(
      { error: "Couldn't open the billing portal. Please try again." },
      { status: 500 }
    )
  }
}
