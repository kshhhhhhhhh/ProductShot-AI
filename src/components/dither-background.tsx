"use client"

// App-wide Dither background (React Bits), tinted to the orange
// landing palette and following light/dark theme. Fixed behind all
// content; mouse interaction off so it never steals clicks.
import { useTheme } from "next-themes"

import Dither from "@/components/dither"

export function DitherBackground() {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === "dark"
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <Dither
        waveColor={dark ? [0.9, 0.49, 0.27] : [0.78, 0.36, 0.15]}
        backgroundColor={dark ? [0.08, 0.07, 0.06] : [0.96, 0.95, 0.92]}
        waveSpeed={0.02}
        waveFrequency={2.2}
        waveAmplitude={0.22}
        colorNum={4}
        pixelSize={4}
        dpr={1}
        enableMouseInteraction={false}
        style={{ width: "100%", height: "100%", opacity: dark ? 0.55 : 0.6 }}
      />
    </div>
  )
}
