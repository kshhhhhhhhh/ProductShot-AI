import { Pricing } from "@/components/landing/pricing"
import { SiteNav } from "@/components/landing/site-nav"
import { SiteFooter } from "@/components/landing/site-footer"

export default function PricingPage() {
  return (
    <main className="min-h-screen">
      <SiteNav />
      <div className="pt-16">
        <Pricing />
      </div>
      <SiteFooter />
    </main>
  )
}
