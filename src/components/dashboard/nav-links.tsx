"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  LayoutDashboard,
  Image,
  Settings,
  Package,
  CreditCard,
  BarChart3,
  Sparkles,
  type LucideIcon,
} from "lucide-react"

export interface DashboardNavItem {
  name: string
  href: string
  icon: LucideIcon
}

export const dashboardNavigation: DashboardNavItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Generate", href: "/dashboard/generate", icon: Sparkles },
  { name: "My Generations", href: "/dashboard/generations", icon: Image },
  { name: "Brand Kits", href: "/dashboard/brand-kits", icon: Package },
  { name: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { name: "Billing", href: "/dashboard/billing", icon: CreditCard },
  { name: "Settings", href: "/dashboard/settings", icon: Settings },
]

export function DashboardNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <>
      {dashboardNavigation.map((item) => {
        // "/dashboard" must match exactly: every sub-page path starts with
        // "/dashboard/", so a prefix match would highlight Dashboard too.
        const isActive =
          item.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname === item.href || pathname.startsWith(item.href + "/")
        return (
          <Link
            key={item.name}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            {item.name}
          </Link>
        )
      })}
    </>
  )
}
