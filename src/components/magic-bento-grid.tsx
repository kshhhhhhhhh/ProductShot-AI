"use client"

// ProductShot wrapper around the React Bits Magic Bento grid:
// orange spotlight/border glow matching the landing palette, theme
// follows the app's light/dark mode. Tilt/magnetism stay off so
// cards containing forms and buttons remain steady to use.
import { useTheme } from "next-themes"

import MagicBento, { type MagicBentoItem } from "@/components/magic-bento"

export type { MagicBentoItem }

export function MagicBentoGrid({
  items,
  columns = 4,
  rowHeight = 200,
  gap = 16,
  enableStars = false,
  className,
}: {
  items: MagicBentoItem[]
  columns?: number
  rowHeight?: number
  gap?: number
  enableStars?: boolean
  className?: string
}) {
  const { resolvedTheme } = useTheme()
  return (
    <MagicBento
      items={items}
      columns={columns}
      rowHeight={rowHeight}
      gap={gap}
      radius={20}
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      glowColor={resolvedTheme === "dark" ? "#E67E45" : "#B44E1F"}
      enableBorderGlow
      enableSpotlight
      spotlightRadius={320}
      enableStars={enableStars}
      particleCount={8}
      enableTilt={false}
      enableMagnetism={false}
      clickEffect
      intro
      textAutoHide={false}
      className={className}
    />
  )
}
