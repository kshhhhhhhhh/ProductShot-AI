import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ClerkProvider } from "@clerk/nextjs"
import { ThemeProvider } from "next-themes"
import { Toaster } from "@/components/ui/toaster"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })

export const metadata: Metadata = {
  title: "ProductShot AI - Professional Product Photos in Seconds",
  description: "Generate studio-quality product photos using AI. Upload one image, get dozens of professional variations with perfect backgrounds, lighting, and shadows.",
  keywords: ["AI product photography", "product photos", "e-commerce images", "AI background generator", "product photography SaaS"],
  authors: [{ name: "ProductShot AI" }],
  creator: "ProductShot AI",
  publisher: "ProductShot AI",
  robots: "index, follow",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://productshot.ai",
    title: "ProductShot AI - Professional Product Photos in Seconds",
    description: "Generate studio-quality product photos using AI. Upload one image, get dozens of professional variations.",
    siteName: "ProductShot AI",
  },
  twitter: {
    card: "summary_large_image",
    title: "ProductShot AI",
    description: "Generate studio-quality product photos using AI.",
  },
  verification: {
    google: "google-site-verification-code",
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const clerkPublishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  if (!clerkPublishableKey) {
    console.warn(
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not set — sign-in and protected pages will not work until it is configured."
    )
  }

  const app = (
    <>
      {children}
      <Toaster />
    </>
  )

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {clerkPublishableKey ? (
            <ClerkProvider publishableKey={clerkPublishableKey}>{app}</ClerkProvider>
          ) : (
            app
          )}
        </ThemeProvider>
      </body>
    </html>
  )
}
