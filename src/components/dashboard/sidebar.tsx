"use client"

import Link from "next/link"
import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@clerk/nextjs"
import { DashboardNavLinks } from "./nav-links"
import GlassSurface from "@/components/glass-surface"

export function Sidebar({ showApiKeys = false }: { showApiKeys?: boolean }) {
  const { signOut } = useAuth()

  return (
    <aside className="fixed left-3 top-3 z-40 hidden lg:block">
      <GlassSurface renderer="svg" mixBlendMode="normal" width={256} height="calc(100vh - 24px)" borderRadius={24} backgroundOpacity={0.04} saturation={2.1} blur={3} displace={9} distortionScale={-320} brightness={88} opacity={0.3} borderWidth={0.14}>
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-center">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold text-xl text-primary">
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </span>
            ProductShot AI
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Main navigation">
          <DashboardNavLinks showApiKeys={showApiKeys} />
        </nav>

        <div className="p-4">
          <GlassSurface renderer="svg" mixBlendMode="normal" width="100%" height={50} borderRadius={16} backgroundOpacity={0.04} saturation={2.1} blur={3} displace={7} distortionScale={-300} brightness={88} opacity={0.32} borderWidth={0.16} className="transition-transform duration-200 hover:scale-[1.03]">
            <Button
              variant="ghost"
              className="h-full w-full justify-start gap-3 px-4 font-semibold text-foreground/80 hover:bg-transparent hover:text-destructive"
              onClick={() => signOut()}
            >
              <LogOut className="h-5 w-5" />
              Sign Out
            </Button>
          </GlassSurface>
        </div>
      </div>
      </GlassSurface>
    </aside>
  )
}
