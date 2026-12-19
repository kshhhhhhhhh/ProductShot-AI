"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import GlassSurface from "@/components/glass-surface"
import {
  LayoutDashboard,
  Image,
  Settings,
  Package,
  CreditCard,
  BarChart3,
  Sparkles,
  KeyRound,
  type LucideIcon,
} from "lucide-react"

export interface DashboardNavItem {
  name: string
  href: string
  icon: LucideIcon
  /** Match this path exactly instead of by prefix (for parent pages). */
  exact?: boolean
  /** Only rendered for the owner (the dashboard layout decides). */
  ownerOnly?: boolean
}

export const dashboardNavigation: DashboardNavItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Generate", href: "/dashboard/generate", icon: Sparkles },
  { name: "My Generations", href: "/dashboard/generations", icon: Image },
  { name: "Brand Kits", href: "/dashboard/brand-kits", icon: Package },
  { name: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { name: "Billing", href: "/dashboard/billing", icon: CreditCard },
  { name: "Settings", href: "/dashboard/settings", icon: Settings, exact: true },
  { name: "API Keys", href: "/dashboard/settings/api-keys", icon: KeyRound, ownerOnly: true },
]

export function DashboardNavLinks({
  onNavigate,
  showApiKeys = false,
}: {
  onNavigate?: () => void
  /** True only for the owner — hides the API Keys link from everyone else. */
  showApiKeys?: boolean
}) {
  const pathname = usePathname()
  return (
    <>
      {dashboardNavigation
        .filter((item) => !item.ownerOnly || showApiKeys)
        .map((item) => {
        // "/dashboard" must match exactly: every sub-page path starts with
        // "/dashboard/", so a prefix match would highlight Dashboard too.
        // Settings is also exact, so its sub-page API Keys does not light
        // up Settings as well.
        const isActive =
          item.href === "/dashboard" || item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(item.href + "/")
        return (
          <GlassSurface
            renderer="svg" mixBlendMode="normal"
            key={item.name}
            width="100%"
            height={50}
            borderRadius={16}
            backgroundOpacity={isActive ? 0.28 : 0.04}
            saturation={1.9}
            blur={3}
            displace={7}
            distortionScale={-300}
            brightness={isActive ? 92 : 88}
            opacity={0.32}
            borderWidth={0.16}
            className="mb-2.5 transition-transform duration-200 hover:scale-[1.03]"
          >
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex h-full w-full items-center gap-3 px-4 text-sm font-semibold transition-colors",
                isActive
                  ? "text-primary"
                  : "text-foreground/80 hover:text-primary"
              )}
            >
              <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {item.name}
            </Link>
          </GlassSurface>
        )
      })}
    </>
  )
}
