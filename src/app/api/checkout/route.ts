import { auth, currentUser } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import Stripe from "stripe"
import { PLAN_CONFIG, type PlanType } from "@/lib/stripe"
import { getApiKey } from "@/lib/apiKeys"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const CHECKOUTABLE_PLANS: PlanType[] = ["PRO", "BUSINESS"]

function stripePriceId(plan: PlanType, billing: "monthly" | "annual"): string | undefined {
  const config = PLAN_CONFIG[plan]
  if (!("stripePriceIdMonthly" in config)) return undefined
  return billing === "annual" ? config.stripePriceIdAnnual : config.stripePriceIdMonthly
}

/**
 * Whether paid checkout is configured (a Stripe secret key is available
 * via the admin panel or env). The billing page reads this so it can say
 * honestly, in one line, when checkout isn't set up yet.
 */
export async function GET() {
  const secretKey = await getApiKey("STRIPE_SECRET_KEY")
  return NextResponse.json({ stripeConfigured: Boolean(secretKey) })
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const plan = typeof body.plan === "string" ? (body.plan.toUpperCase() as PlanType) : null
    const billing = body.billing === "annual" ? "annual" : "monthly"

    if (!plan || !CHECKOUTABLE_PLANS.includes(plan)) {
      return NextResponse.json(
        { error: "Choose a paid plan to check out — Pro or Business." },
        { status: 400 }
      )
    }

    // Stripe secret key: admin panel (DB) first, env var second.
    // Never crash when it is missing — checkout simply isn't set up.
    const secretKey = await getApiKey("STRIPE_SECRET_KEY")
    if (!secretKey) {
      return NextResponse.json(
        {
          error:
            "Paid checkout isn't set up yet — no Stripe secret key is configured. Add one in the admin panel (Settings → API Keys) or set STRIPE_SECRET_KEY.",
        },
        { status: 503 }
      )
    }

    const priceId = stripePriceId(plan, billing)
    if (!priceId) {
      return NextResponse.json(
        {
          error: `No Stripe price is configured for the ${PLAN_CONFIG[plan].name} ${billing} plan yet — set STRIPE_PRICE_${plan}_${billing.toUpperCase()} in the admin panel or environment.`,
        },
        { status: 503 }
      )
    }

    // The Stripe webhook handler upgrades the plan by the Prisma user id
    // stored in the session metadata, so checkout needs a database row
    // for this user. Without a database a paid subscription could not be
    // linked back to the account — refuse honestly instead of taking payment.
    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        {
          error:
            "Paid checkout isn't set up yet — no database is configured, so a subscription couldn't be linked to your account.",
        },
        { status: 503 }
      )
    }

    const { prisma } = await import("@/lib/db")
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

    const stripe = new Stripe(secretKey, {
      apiVersion: "2026-11-18.endive",
      typescript: true,
    })

    const origin = new URL(request.url).origin
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${origin}/dashboard/billing?checkout=success&plan=${plan.toLowerCase()}`,
      cancel_url: `${origin}/pricing?checkout=cancelled`,
      metadata: {
        userId: user.id,
        clerkId: userId,
        plan,
        billing,
      },
      ...(user.stripeCustomerId
        ? { customer: user.stripeCustomerId }
        : { customer_email: user.email }),
    })

    if (!session.url) {
      return NextResponse.json(
        { error: "Stripe didn't return a checkout link. Please try again." },
        { status: 502 }
      )
    }

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error("POST /api/checkout error:", error)
    return NextResponse.json(
      { error: "Checkout couldn't start. Please try again." },
      { status: 500 }
    )
  }
}
