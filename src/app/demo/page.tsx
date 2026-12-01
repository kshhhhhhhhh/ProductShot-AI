import { Demo } from "@/components/landing/demo"
import { SiteNav } from "@/components/landing/site-nav"
import { SiteFooter } from "@/components/landing/site-footer"

export default function DemoPage() {
  return (
    <main className="min-h-screen">
      <SiteNav />
      <div className="pt-16">
        <Demo />
      </div>
      <SiteFooter />
    </main>
  )
}
