"use client"

import { useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { X, LogOut } from "lucide-react"
import { Sidebar } from "@/components/dashboard/sidebar"
import { Header } from "@/components/dashboard/header"
import { DashboardNavLinks } from "@/components/dashboard/nav-links"
import { Button } from "@/components/ui/button"
import { useAuth } from "@clerk/nextjs"

export function DashboardClientLayout({
  children,
  isOwner = false,
}: {
  children: React.ReactNode
  /** True only for the owner — controls the API Keys sidebar link. */
  isOwner?: boolean
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const pathname = usePathname()
  const { signOut } = useAuth()

  return (
    <div className="relative min-h-screen">
      <div aria-hidden className="pointer-events-none fixed -left-24 top-1/4 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none fixed -left-10 bottom-0 h-72 w-72 rounded-full bg-orange-300/20 blur-3xl" />
      <Sidebar showApiKeys={isOwner} />
      <div className="relative lg:pl-[280px]">
        <Header onMenuClick={() => setMobileNavOpen(true)} />
        <main className="p-4 lg:p-8">
          <div key={pathname} className="page-enter">{children}</div>
        </main>
      </div>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="absolute left-3 top-3 bottom-3">
            <div className="liquid-glass h-full w-64 overflow-hidden rounded-3xl">
            <div className="flex h-full flex-col">
              <div className="flex h-16 items-center justify-between border-b px-4">
                <Link
                  href="/dashboard"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center gap-2 font-display font-bold tracking-tight text-xl text-foreground"
                >
                  <img src="/logo.png" alt="ProductShot AI logo" className="h-9 w-9 rounded-lg" />
                  ProductShot AI
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <nav className="flex-1 space-y-1 p-4" aria-label="Main navigation">
                <DashboardNavLinks
                  onNavigate={() => setMobileNavOpen(false)}
                  showApiKeys={isOwner}
                />
              </nav>
              <div className="border-t p-4">
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-3 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  onClick={() => signOut()}
                >
                  <LogOut className="h-5 w-5" />
                  Sign Out
                </Button>
              </div>
            </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
