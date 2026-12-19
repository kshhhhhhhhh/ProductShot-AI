"use client"

import { useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Check } from "lucide-react"
import { PLAN_CONFIG, type PlanType } from "@/lib/stripe"
import { CheckoutButton } from "@/components/billing/checkout-button"
import { MagicBentoGrid } from "@/components/magic-bento-grid"
import ElectricBorder from "@/components/electric-border"

const plans: PlanType[] = ["FREE", "PRO", "BUSINESS"]

export function Pricing() {
  const { isSignedIn } = useAuth()
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly")

  return (
    <section className="py-20 lg:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Simple, transparent{" "}
            <span className="text-primary">pricing</span>
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Start free. Upgrade when you're ready. No hidden fees.
          </p>
          <div className="mt-6 inline-flex rounded-lg border p-1" role="group" aria-label="Billing period">
            <Button
              variant={billing === "monthly" ? "default" : "ghost"}
              size="sm"
              onClick={() => setBilling("monthly")}
              aria-pressed={billing === "monthly"}
            >
              Monthly
            </Button>
            <Button
              variant={billing === "annual" ? "default" : "ghost"}
              size="sm"
              onClick={() => setBilling("annual")}
              aria-pressed={billing === "annual"}
            >
              Annual (save ~17%)
            </Button>
          </div>
        </div>
        <div className="max-w-5xl mx-auto">
          <MagicBentoGrid
            columns={3}
            rowHeight={700}
            gap={24}
            items={plans.map((plan) => {
            const config = PLAN_CONFIG[plan]
            const isFree = plan === "FREE"
            const isPro = plan === "PRO"
            const priceMonthly = "priceMonthly" in config ? config.priceMonthly : 0
            const priceAnnual = "priceAnnual" in config ? config.priceAnnual : 0

            return {
              content: (
              <ElectricBorder
                color="#FF8A3D"
                glowColor="#FFA25E"
                speed={isPro ? 1.8 : 1.2}
                chaos={0.85}
                spread={0.22}
                offset={1}
                thickness={2.5}
                strands={3}
                arcs={10}
                flicker={0.6}
                intensity={1.9}
                glow={0.35}
                borderRadius={24}
                className="h-full"
                style={{ height: "calc(100% + 40px)", margin: -20 }}
              >
              <Card key={plan} className={`relative h-full rounded-3xl border-2 text-[#241611] shadow-[0_0_28px_-6px_rgba(255,106,0,0.65)] ${isPro ? "border-[#FF6A00] bg-[#FFF3E6]" : "border-[#E85D10]/70 bg-white/85"}`}>
                {isPro && (
                  <div className="absolute top-3 left-1/2 z-20 -translate-x-1/2">
                    <span className="bg-primary text-primary-foreground text-xs font-medium px-3 py-1 rounded-full">
                      Most Popular
                    </span>
                  </div>
                )}
                <CardHeader className={`text-center ${isPro ? "pt-12" : ""}`}>
                  <CardTitle>{config.name}</CardTitle>
                  <CardDescription>
                    {isFree
                      ? "Perfect for trying it out"
                      : `Ideal for ${plan === "PRO" ? "growing brands" : "high-volume sellers"}`
                    }
                  </CardDescription>
                  <div className="mt-4">
                    <span className="text-4xl font-bold">
                      {isFree ? "Free" : billing === "annual" ? `$${priceAnnual}` : `$${priceMonthly}`}
                    </span>
                    {isFree ? (
                      <span className="text-muted-foreground"> forever</span>
                    ) : billing === "annual" ? (
                      <span className="text-muted-foreground">/year</span>
                    ) : (
                      <span className="text-muted-foreground">/month</span>
                    )}
                    {!isFree && (
                      <p className="text-sm text-muted-foreground mt-1">
                        {billing === "annual"
                          ? `$${Math.round(priceAnnual / 12)}/month, billed annually (save ~17%)`
                          : `$${priceAnnual || priceMonthly * 10}/year (save ~17%)`}
                      </p>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-3">
                    {config.features.map((feature, index) => (
                      <li key={index} className="flex items-start gap-3">
                        <Check className="h-5 w-5 text-green-500 shrink-0 mt-0.5" />
                        <span className="text-sm text-foreground">{feature}</span>
                      </li>
                    ))}
                    {!isFree && (
                      <li className="flex items-start gap-3">
                        <Check className="h-5 w-5 text-green-500 shrink-0 mt-0.5" />
                        <span className="text-sm">No setup fees or contracts</span>
                      </li>
                    )}
                  </ul>
                </CardContent>
                <CardFooter className="flex flex-col gap-2">
                  {isFree ? (
                    <a href="/sign-up" className="block w-full">
                      <Button variant="secondary" className="w-full" size="lg">
                        Start Free
                      </Button>
                    </a>
                  ) : isSignedIn ? (
                    <CheckoutButton
                      plan={plan as "PRO" | "BUSINESS"}
                      billing={billing}
                      variant={isPro ? "default" : "secondary"}
                      size="lg"
                      className="w-full"
                    >
                      {`Get ${config.name}`}
                    </CheckoutButton>
                  ) : (
                    <a href={`/sign-up?plan=${plan.toLowerCase()}`} className="block w-full">
                      <Button
                        variant={isPro ? "default" : "secondary"}
                        className="w-full"
                        size="lg"
                      >
                        {`Get ${config.name}`}
                      </Button>
                    </a>
                  )}
                  {isFree && (
                    <p className="text-center text-xs text-muted-foreground">
                      10 generations/month • No credit card
                    </p>
                  )}
                </CardFooter>
              </Card>
              </ElectricBorder>
              ),
            }
          })}
          />
        </div>

        <div className="mt-16 text-center">
          <h3 className="text-xl font-semibold mb-4">Need a custom solution?</h3>
          <p className="text-muted-foreground mb-6 max-w-xl mx-auto">
            Enterprise plans with unlimited generations, custom models, SSO, dedicated support, and on-premise deployment.
          </p>
          <a href="/contact?enterprise=true">
            <Button variant="outline" size="lg">Contact Sales</Button>
          </a>
        </div>
      </div>
    </section>
  )
}
