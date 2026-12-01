import Stripe from "stripe"

let stripeInstance: Stripe | null = null

export function getStripeInstance() {
  if (!stripeInstance) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error("STRIPE_SECRET_KEY is not set")
    }
    stripeInstance = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: "2026-11-18.endive",
      typescript: true,
    })
  }
  return stripeInstance
}

export const PLAN_CONFIG = {
  FREE: {
    name: "Free",
    monthlyGenerations: 10,
    price: 0,
    features: [
      "10 generations/month",
      "Single image generation",
      "Basic backgrounds",
      "PNG/JPG export",
      "Watermarked images",
    ],
  },
  PRO: {
    name: "Pro",
    monthlyGenerations: 500,
    priceMonthly: 29,
    priceAnnual: 290,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_PRO_MONTHLY,
    stripePriceIdAnnual: process.env.STRIPE_PRICE_PRO_ANNUAL,
    features: [
      "500 generations/month",
      "Batch generation (up to 20)",
      "All background styles",
      "Brand kit (1)",
      "High-res export (4K)",
      "No watermark",
      "Priority queue",
    ],
  },
  BUSINESS: {
    name: "Business",
    monthlyGenerations: 2000,
    priceMonthly: 99,
    priceAnnual: 990,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_BUSINESS_MONTHLY,
    stripePriceIdAnnual: process.env.STRIPE_PRICE_BUSINESS_ANNUAL,
    features: [
      "2,000 generations/month",
      "Batch generation (up to 50)",
      "Custom model fine-tuning",
      "Unlimited brand kits",
      "API access",
      "4K + WebP export",
      "No watermark",
      "Dedicated queue",
      "White-label option",
    ],
  },
  ENTERPRISE: {
    name: "Enterprise",
    monthlyGenerations: -1, // unlimited
    priceMonthly: 0, // custom
    features: [
      "Unlimited generations",
      "Custom SLAs",
      "Dedicated support",
      "On-premise deployment",
      "Custom model training",
      "SSO/SAML",
      "Audit logs",
    ],
  },
} as const

export type PlanType = keyof typeof PLAN_CONFIG

export function getPlanLimits(plan: PlanType) {
  return PLAN_CONFIG[plan]
}

export function canGenerate(userPlan: PlanType, currentUsage: number): boolean {
  const limits = PLAN_CONFIG[userPlan]
  if (limits.monthlyGenerations === -1) return true
  return currentUsage < limits.monthlyGenerations
}