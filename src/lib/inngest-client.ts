import { Inngest } from "inngest"

export const inngest = new Inngest({
  id: "ai-product-photo-saas",
  name: "AI Product Photo SaaS",
  eventKey: process.env.INNGEST_EVENT_KEY,
  signingKey: process.env.INNGEST_SIGNING_KEY,
})

export { processGeneration, handleStripeWebhook, resetMonthlyUsage } from "./inngest"