import type { Metadata, Viewport } from "next"
import { Archivo, Bricolage_Grotesque } from "next/font/google"
import "./globals.css"
import { ClerkProvider } from "@clerk/nextjs"
import { ThemeProvider } from "next-themes"
import { Toaster } from "@/components/ui/toaster"
import { DitherBackground } from "@/components/dither-background"

const archivo = Archivo({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800", "900"], variable: "--font-archivo" })
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-display" })

export const metadata: Metadata = {
  title: "ProductShot AI - Professional Product Photos with AI",
  description: "Generate studio-style product photos with AI from a text prompt. Free to try — no API key, no setup. About one image every 45 seconds on the free engine.",
  keywords: ["AI product photography", "product photos", "e-commerce images", "AI background generator", "product photography SaaS"],
  authors: [{ name: "ProductShot AI" }],
  creator: "ProductShot AI",
  publisher: "ProductShot AI",
  robots: "index, follow",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://productshot-ai-keshavsharmaksh-7587.vercel.app/",
    title: "ProductShot AI - Professional Product Photos with AI",
    description: "Generate studio-style product photos with AI from a text prompt.",
    siteName: "ProductShot AI",
  },
  twitter: {
    card: "summary_large_image",
    title: "ProductShot AI",
    description: "Generate studio-style product photos with AI from a text prompt.",
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F1EA" },
    { media: "(prefers-color-scheme: dark)", color: "#141110" },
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
      <DitherBackground />
      {children}
      <Toaster />
    </>
  )

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${archivo.variable} ${bricolage.variable} font-sans antialiased`}>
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
