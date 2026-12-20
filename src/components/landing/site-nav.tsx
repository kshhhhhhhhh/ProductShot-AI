import Link from "next/link"
import { auth } from "@clerk/nextjs/server"
import { UserButton } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"

export async function SiteNav() {
  const { userId } = await auth()

  return (
    <nav className="fixed top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-display font-extrabold tracking-tight text-[22px] bg-gradient-to-r from-[#a84a1d] via-[#c75b26] to-[#e67e45] bg-clip-text text-transparent">
          <img src="/logo.png" alt="ProductShot AI logo" className="h-9 w-9 rounded-lg" />
          ProductShot AI
        </Link>
        <div className="flex items-center gap-4">
          <Link href="/pricing" className="hidden sm:block text-sm font-medium text-muted-foreground hover:text-foreground">
            Pricing
          </Link>
          <Link href="/demo" className="hidden sm:block text-sm font-medium text-muted-foreground hover:text-foreground">
            Demo
          </Link>
          <a href="/showcase.html" className="hidden sm:block text-sm font-medium text-muted-foreground hover:text-foreground">
            Showcase
          </a>
          {userId ? (
            <>
              <Link href="/dashboard">
                <Button size="sm">Dashboard</Button>
              </Link>
              <UserButton />
            </>
          ) : (
            <>
              <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground">
                Sign In
              </Link>
              <Link href="/sign-up">
                <Button size="sm">Get Started Free</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
