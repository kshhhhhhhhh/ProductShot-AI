"use client"

// ProductShot AI custom loader: React Bits Crystalized Ball in the
// app's burnt-orange palette. Used for route loading and while
// images are generating.
import { useTheme } from "next-themes"

import CrystalizedBall from "@/components/crystalized-ball"

export function CrystalLoader({
  size = 200,
  label,
  sublabel,
}: {
  /** Ball container size in px (square). */
  size?: number
  label?: string
  sublabel?: string
}) {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === "dark"
  return (
    <div
      role="status"
      aria-label={label ?? "Loading"}
      className="flex flex-col items-center justify-center gap-2"
    >
      <div
        className="relative shrink-0"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <CrystalizedBall
          preset="ember"
          theme={dark ? "dark" : "light"}
          color={dark ? "#E67E45" : "#C75B26"}
          size={0.92}
          glow={0.9}
          haze={0.6}
          strands={6}
          crackle={0.85}
          flares={0.6}
          sparks={0.6}
          particleCount={7000}
          fill={0.55}
          motion="rise"
          particleShape="round"
          depth={0.6}
          twinkle={0.5}
          speed={1.1}
          dustSpeed={1}
          sway={0.5}
          interactive={false}
          intro
        />
      </div>
      {label && (
        <p className="text-center font-display text-base font-semibold text-foreground">
          {label}
        </p>
      )}
      {sublabel && (
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          {sublabel}
        </p>
      )}
    </div>
  )
}
