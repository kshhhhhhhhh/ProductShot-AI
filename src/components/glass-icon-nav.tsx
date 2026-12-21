"use client"

// Dashboard quick actions as React Bits Glass Icons (liquid glass
// tiles) in the app's burnt-orange palette.
import { useTheme } from "next-themes"
import {
  BarChart3,
  CreditCard,
  Image as ImageIcon,
  Package,
  Settings,
  Sparkles,
} from "lucide-react"

import GlassIcons from "@/components/glass-icons"

const ACTIONS = [
  { label: "Generate", href: "/dashboard/generate", icon: Sparkles, color: "#C75B26" },
  { label: "My Generations", href: "/dashboard/generations", icon: ImageIcon, color: "#E67E45" },
  { label: "Brand Kits", href: "/dashboard/brand-kits", icon: Package, color: "#B44E1F" },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3, color: "#D96F35" },
  { label: "Billing", href: "/dashboard/billing", icon: CreditCard, color: "#A84A1D" },
  { label: "Settings", href: "/dashboard/settings", icon: Settings, color: "#F08A4B" },
]

export function GlassIconNav() {
  const { resolvedTheme } = useTheme()
  return (
    <nav aria-label="Quick actions" className="py-2">
      <GlassIcons
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        size={72}
        gap={44}
        columns={6}
        roundness={0.55}
        refraction={0.8}
        bevel={0.6}
        frost={0.2}
        shine={0.85}
        plate="tilt"
        tilt={30}
        hover="lift"
        labels="always"
        items={ACTIONS.map((action) => ({
          label: action.label,
          href: action.href,
          color: action.color,
          icon: <action.icon className="h-7 w-7 text-white" aria-hidden="true" />,
        }))}
      />
    </nav>
  )
}
