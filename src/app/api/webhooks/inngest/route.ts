import { serve } from "inngest/next"
import { inngest } from "@/lib/inngest-client"
import { processGeneration, handleStripeWebhook, resetMonthlyUsage } from "@/lib/inngest"

// Serves the Inngest functions (generation processing, Stripe webhook
// handling, monthly usage reset). Without this route the functions are
// defined but never run, so generations would stay PENDING forever.
// This is the endpoint the README documents as the Inngest endpoint.
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [processGeneration, handleStripeWebhook, resetMonthlyUsage],
})
