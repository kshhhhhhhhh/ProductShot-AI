// Single source of truth for plan allowances and prices.
//
// The numbers come from PLAN_CONFIG in "@/lib/stripe" — that is the
// canonical definition (it also drives checkout price IDs). This module
// only re-presents it in a form the dashboard can use without importing
// Stripe-specific config. Do NOT hardcode a second set of allowances
// anywhere else in the dashboard.
//
// NOTE on the Free allowance: the phase-2 brief suggested 20
// generations/month for FREE, but PLAN_CONFIG already defines FREE as
// 10/month (and the pricing page, billing page and dashboard all render
// from it). Per the brief's own rule ("if existing PLAN_CONFIG/pricing
// code already defines a different number, use that"), FREE stays at 10.
// To change it, change PLAN_CONFIG.monthlyGenerations in src/lib/stripe.ts
// and every dashboard surface updates together.
import { PLAN_CONFIG, type PlanType } from "./stripe"

export type { PlanType }

export type PlanId = PlanType

export interface PlanInfo {
  id: PlanType
  name: string
  /** Monthly generation allowance. -1 means unlimited. */
  monthlyGenerations: number
  priceMonthly: number
  priceAnnual?: number
  features: readonly string[]
}

/** All plans, derived from PLAN_CONFIG — never hand-written numbers. */
export const PLANS: Record<PlanType, PlanInfo> = {
  FREE: {
    id: "FREE",
    name: PLAN_CONFIG.FREE.name,
    monthlyGenerations: PLAN_CONFIG.FREE.monthlyGenerations,
    priceMonthly: PLAN_CONFIG.FREE.price,
    features: PLAN_CONFIG.FREE.features,
  },
  PRO: {
    id: "PRO",
    name: PLAN_CONFIG.PRO.name,
    monthlyGenerations: PLAN_CONFIG.PRO.monthlyGenerations,
    priceMonthly: PLAN_CONFIG.PRO.priceMonthly,
    priceAnnual: PLAN_CONFIG.PRO.priceAnnual,
    features: PLAN_CONFIG.PRO.features,
  },
  BUSINESS: {
    id: "BUSINESS",
    name: PLAN_CONFIG.BUSINESS.name,
    monthlyGenerations: PLAN_CONFIG.BUSINESS.monthlyGenerations,
    priceMonthly: PLAN_CONFIG.BUSINESS.priceMonthly,
    priceAnnual: PLAN_CONFIG.BUSINESS.priceAnnual,
    features: PLAN_CONFIG.BUSINESS.features,
  },
  ENTERPRISE: {
    id: "ENTERPRISE",
    name: PLAN_CONFIG.ENTERPRISE.name,
    monthlyGenerations: PLAN_CONFIG.ENTERPRISE.monthlyGenerations,
    priceMonthly: PLAN_CONFIG.ENTERPRISE.priceMonthly,
    features: PLAN_CONFIG.ENTERPRISE.features,
  },
}

export const PLAN_IDS = Object.keys(PLANS) as PlanType[]

export function isValidPlan(plan: unknown): plan is PlanType {
  return typeof plan === "string" && (plan as string) in PLANS
}

export function safePlan(plan: unknown): PlanType {
  return isValidPlan(plan) ? plan : "FREE"
}

/** Monthly generation allowance for a plan. -1 = unlimited. */
export function getPlanAllowance(plan: PlanType): number {
  return PLANS[plan].monthlyGenerations
}

export function isUnlimited(plan: PlanType): boolean {
  return getPlanAllowance(plan) === -1
}

export function getPlanPriceMonthly(plan: PlanType): number {
  return PLANS[plan].priceMonthly
}

/** Human-readable allowance, e.g. "10/month" or "Unlimited". */
export function formatAllowance(plan: PlanType): string {
  const allowance = getPlanAllowance(plan)
  return allowance === -1 ? "Unlimited" : `${allowance.toLocaleString("en-US")}/month`
}

/**
 * Style presets a brand kit can carry. These are the background-style ids
 * the Generate page understands (see BACKGROUND_STYLES in src/lib/replicate.ts)
 * plus the legacy preset names stored on older BrandKit rows. The engine
 * worker maps a default kit's stylePreset to a Generate-page style.
 */
export const BRAND_KIT_STYLE_PRESETS = [
  "studio",
  "lifestyle",
  "outdoor",
  "minimal",
  "seasonal_christmas",
  "seasonal_summer",
  "dark_moody",
  "gradient",
  "seasonal",
] as const

export type BrandKitStylePreset = (typeof BRAND_KIT_STYLE_PRESETS)[number]

export function isValidStylePreset(value: unknown): value is BrandKitStylePreset {
  return (
    typeof value === "string" &&
    (BRAND_KIT_STYLE_PRESETS as readonly string[]).includes(value)
  )
}
