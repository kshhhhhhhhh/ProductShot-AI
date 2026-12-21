import { Hero } from "@/components/landing/hero"
import { Features } from "@/components/landing/features"
import { Demo } from "@/components/landing/demo"
import { Pricing } from "@/components/landing/pricing"
import { SiteNav } from "@/components/landing/site-nav"
import { SiteFooter } from "@/components/landing/site-footer"

export default function HomePage() {
  return (
    <main className="page-enter min-h-screen">
      <SiteNav />
      <Hero />
      <Demo />
      <Features />
      <Pricing />
      <SiteFooter />
    </main>
  )
}
