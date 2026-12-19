// Pure, read-only credit/usage helpers for the dashboard.
//
// The engine worker owns incrementing User.generationsUsed — nothing in
// this module writes to the database. These helpers only read a user
// record (or a /api/me-shaped object) and answer "how much is left".
// All allowance numbers come from src/lib/plans.ts, which derives them
// from PLAN_CONFIG in src/lib/stripe.ts.
import {
  getPlanAllowance,
  isUnlimited,
  safePlan,
  type PlanType,
} from "./plans"

export type { PlanType }

/** The fields a usage check needs — a Prisma User row or /api/me payload. */
export interface UsageSource {
  plan: unknown
  generationsUsed: number
  generationsReset?: Date | string | null
  stripeCurrentPeriodEnd?: Date | string | null
}

export interface Usage {
  plan: PlanType
  /** Monthly allowance. -1 = unlimited. */
  allowance: number
  used: number
  /** Remaining generations this period. Infinity when unlimited. */
  remaining: number
  /** 0–100, percentage of the allowance used (0 when unlimited). */
  usedPercent: number
  /** True when the user can still generate this period. */
  hasCredits: boolean
  /** Start of the current usage period (User.generationsReset). */
  resetDate: Date | null
  /** End of the current Stripe billing period, when on a paid plan. */
  periodEnd: Date | null
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}


/**
 * generationsReset stores the START of the current usage period (set to
 * "now" on rollover), so the next reset is one month after it — rolled
 * forward if that date has already passed.
 */
function nextResetDate(value: Date | string | null | undefined): Date | null {
  const start = toDate(value)
  if (!start) return null
  const next = new Date(start)
  next.setMonth(next.getMonth() + 1)
  const now = new Date()
  while (next <= now) next.setMonth(next.getMonth() + 1)
  return next
}

/** Full usage snapshot for a user record. Pure — no I/O. */
export function getUsage(user: UsageSource): Usage {
  const plan = safePlan(user.plan)
  const allowance = getPlanAllowance(plan)
  const used = Math.max(0, user.generationsUsed ?? 0)
  const unlimited = isUnlimited(plan)
  const remaining = unlimited ? Infinity : Math.max(0, allowance - used)
  const usedPercent = unlimited
    ? 0
    : allowance > 0
      ? Math.min(100, Math.round((used / allowance) * 100))
      : used > 0
        ? 100
        : 0
  return {
    plan,
    allowance,
    used,
    remaining,
    usedPercent,
    hasCredits: unlimited || used < allowance,
    resetDate: nextResetDate(user.generationsReset),
    periodEnd: toDate(user.stripeCurrentPeriodEnd),
  }
}

/** Monthly generation allowance for a plan. -1 = unlimited. */
export function getPlanAllowanceFor(plan: PlanType): number {
  return getPlanAllowance(plan)
}

/** True when the user can still generate this period. Pure — no I/O. */
export function hasCredits(user: UsageSource): boolean {
  return getUsage(user).hasCredits
}

/** Remaining generations this period. Infinity when unlimited. */
export function remainingCredits(user: UsageSource): number {
  return getUsage(user).remaining
}
