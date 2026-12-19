"use client"

import { useState } from "react"
import Link from "next/link"
import { X, LogOut } from "lucide-react"
import { Sidebar } from "@/components/dashboard/sidebar"
import { Header } from "@/components/dashboard/header"
import { DashboardNavLinks } from "@/components/dashboard/nav-links"
import { Button } from "@/components/ui/button"
import { useAuth } from "@clerk/nextjs"
import GlassSurface from "@/components/glass-surface"

export function DashboardClientLayout({
  children,
  isOwner = false,
}: {
  children: React.ReactNode
  /** True only for the owner — controls the API Keys sidebar link. */
  isOwner?: boolean
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const { signOut } = useAuth()

  return (
    <div className="relative min-h-screen">
      <div aria-hidden className="pointer-events-none fixed -left-24 top-1/4 h-96 w-96 rounded-full bg-primary/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none fixed -left-10 bottom-0 h-72 w-72 rounded-full bg-orange-300/30 blur-3xl" />
      <Sidebar showApiKeys={isOwner} />
      <div className="relative lg:pl-[280px]">
        <Header onMenuClick={() => setMobileNavOpen(true)} />
        <main className="p-4 lg:p-8">{children}</main>
      </div>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="absolute left-3 top-3 bottom-3">
            <GlassSurface renderer="svg" mixBlendMode="normal" width={256} height="100%" borderRadius={24} backgroundOpacity={0.04} saturation={2.1} blur={3} displace={9} distortionScale={-320} brightness={88} opacity={0.3} borderWidth={0.14}>
            <div className="flex h-full flex-col">
              <div className="flex h-16 items-center justify-between border-b px-4">
                <Link
                  href="/dashboard"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center gap-2 font-bold text-xl text-primary"
                >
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
            </GlassSurface>
          </aside>
        </div>
      )}
    </div>
  )
}
