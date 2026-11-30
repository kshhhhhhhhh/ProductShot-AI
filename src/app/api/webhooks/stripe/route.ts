import { headers } from "next/headers"
import { NextResponse } from "next/server"

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// This route must be deployed to a server to work
// During build, we just return a placeholder

export async function POST(request: Request) {
  // Check if we have required env vars at runtime
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    console.warn("Stripe environment variables not configured")
    return NextResponse.json(
      { error: "Webhook not configured" },
      { status: 503 }
    )
  }

  // Dynamic imports to avoid build-time issues
  const Stripe = (await import("stripe")).default
  const { inngest } = await import("@/lib/inngest-client")

  const body = await request.text()
  const headersList = await headers()
  const signature = headersList.get("stripe-signature")

  if (!signature) {
    return NextResponse.json({ error: "Missing stripe signature" }, { status: 400 })
  }

  let event

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: "2025-02-24.acacia",
      typescript: true,
    })

    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch (err) {
    console.error("Webhook signature verification failed:", err)
    return NextResponse.json({ error: "Webhook signature verification failed" }, { status: 400 })
  }

  try {
    const { inngest } = await import("@/lib/inngest-client")

    await inngest.send({
      name: "stripe/webhook",
      data: {
        type: event.type,
        data: event.data.object,
      },
    })

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error("Webhook processing error:", error)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}