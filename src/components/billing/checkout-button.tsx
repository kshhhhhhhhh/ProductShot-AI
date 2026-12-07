"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import type { PlanType } from "@/lib/stripe"

type ButtonVariant = React.ComponentProps<typeof Button>["variant"]
type ButtonSize = React.ComponentProps<typeof Button>["size"]

/**
 * Starts a Stripe Checkout session for a paid plan and redirects to it.
 * When checkout isn't configured (no Stripe key / price / database) the
 * API answers 503 and the reason is shown under the button — the user
 * never lands on a dead end.
 */
export function CheckoutButton({
  plan,
  billing = "monthly",
  variant,
  size,
  className,
  wrapperClassName = "w-full",
  children,
}: {
  plan: Extract<PlanType, "PRO" | "BUSINESS">
  billing?: "monthly" | "annual"
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
  wrapperClassName?: string
  children: React.ReactNode
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function startCheckout() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, billing }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "Checkout couldn't start. Please try again.")
        return
      }
      if (data.url) {
        window.location.href = data.url
      } else {
        setError("Checkout didn't return a link. Please try again.")
      }
    } catch {
      setError("Couldn't reach checkout. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={wrapperClassName}>
      <Button
        variant={variant}
        size={size}
        className={className}
        disabled={loading}
        onClick={startCheckout}
      >
        {loading ? "Starting checkout…" : children}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** Opens the Stripe customer portal for paid users to manage/cancel. */
export function ManageSubscriptionButton({
  variant = "outline",
  size,
  className,
  wrapperClassName = "w-full",
  children,
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
  wrapperClassName?: string
  children: React.ReactNode
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function openPortal() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/billing-portal", { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "Couldn't open the billing portal. Please try again.")
        return
      }
      if (data.url) {
        window.location.href = data.url
      } else {
        setError("The billing portal didn't return a link. Please try again.")
      }
    } catch {
      setError("Couldn't reach the billing portal. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={wrapperClassName}>
      <Button
        variant={variant}
        size={size}
        className={className}
        disabled={loading}
        onClick={openPortal}
      >
        {loading ? "Opening…" : children}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
