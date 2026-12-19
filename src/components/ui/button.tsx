"use client"

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import MagnetLines from "@/components/magnet-lines"

const buttonVariants = cva(
  "relative inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 overflow-hidden",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-full px-3",
        lg: "h-11 rounded-full px-8",
        xl: "h-12 rounded-full px-10",
        icon: "h-10 w-10 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** Magnet Lines animated background (default on; off for left panel). */
  magnetLines?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, magnetLines = true, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    const showMagnet = magnetLines && !asChild && variant !== "link"
    const onDark = variant === "default" || variant === "destructive"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      >
        {showMagnet ? (
          <>
            <span aria-hidden className={`pointer-events-none absolute inset-0 ${onDark ? "opacity-80" : "opacity-50"}`}>
              <MagnetLines
                rows={4}
                columns={10}
                spacing={14}
                lineWidth={2.5}
                lineHeight={12}
                baseAngle={-18}
                lineColor={onDark ? "#FFF6E8" : "#C75B26"}
                accentColor={onDark ? "#FFFFFF" : "#E67E45"}
                radius={90}
                fade={0}
                edgeFade={0}
                clickPulse
                intro={false}
                style={{ width: "100%", height: "100%" }}
              />
            </span>
            <span className="relative z-10 inline-flex items-center justify-center gap-2">
              {children}
            </span>
          </>
        ) : (
          children
        )}
      </Comp>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
