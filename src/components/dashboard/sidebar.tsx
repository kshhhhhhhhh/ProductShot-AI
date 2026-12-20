"use client"

import Link from "next/link"
import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@clerk/nextjs"
import { DashboardNavLinks } from "./nav-links"

export function Sidebar({ showApiKeys = false }: { showApiKeys?: boolean }) {
  const { signOut } = useAuth()

  return (
    <aside className="fixed left-3 top-3 z-40 hidden lg:block">
      <div className="liquid-glass h-[calc(100vh-24px)] w-64 overflow-hidden rounded-3xl">
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-center">
          <Link href="/dashboard" className="flex items-center gap-2 font-display font-extrabold tracking-tight text-[22px] bg-gradient-to-r from-[#a84a1d] via-[#c75b26] to-[#e67e45] bg-clip-text text-transparent">
            <img src="/logo.png" alt="ProductShot AI logo" className="h-9 w-9 rounded-lg" />
            ProductShot AI
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Main navigation">
          <DashboardNavLinks showApiKeys={showApiKeys} />
        </nav>

        <div className="p-4">
          <div className="liquid-glass-slate h-[50px] rounded-2xl transition-transform duration-200 hover:scale-[1.03]">
            <Button
              variant="ghost"
              className="h-full w-full justify-start gap-3 px-4 font-semibold text-foreground/80 hover:bg-transparent hover:text-destructive"
              onClick={() => signOut()}
            >
              <LogOut className="h-5 w-5" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>
      </div>
    </aside>
  )
}
