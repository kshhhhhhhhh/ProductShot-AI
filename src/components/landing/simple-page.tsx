import type { ReactNode } from "react"
import { SiteNav } from "./site-nav"
import { SiteFooter } from "./site-footer"

/** Minimal honest page shell for legal/docs/info pages. */
export function SimplePage({
  title,
  intro,
  children,
}: {
  title: string
  intro?: string
  children?: ReactNode
}) {
  return (
    <main className="min-h-screen">
      <SiteNav />
      <div className="pt-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-16">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          {intro && <p className="mt-4 text-lg text-muted-foreground">{intro}</p>}
          {children && <div className="mt-8 space-y-4 text-muted-foreground">{children}</div>}
        </div>
      </div>
      <SiteFooter />
    </main>
  )
}
