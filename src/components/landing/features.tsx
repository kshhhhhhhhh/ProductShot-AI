"use client"

import { Zap, Image, Palette, Layers, Globe, Cpu, Download, Key } from "lucide-react"

import { useTheme } from "next-themes"

import { MagicBentoGrid } from "@/components/magic-bento-grid"
import GlassIcons from "@/components/glass-icons"

const features = [
  {
    icon: Image,
    title: "Photo-Based Generation",
    description: "Upload your product photo — the free Cloudflare FLUX engine re-shoots it in the scene you describe: studio, lifestyle, dark moody, seasonal, or custom. No watermark.",
  },
  {
    icon: Palette,
    title: "Brand Consistency",
    description: "Save brand colors, logos, and style presets in your dashboard and apply them consistently across your entire product catalog.",
  },
  {
    icon: Layers,
    title: "Variations",
    description: "Up to 4 images per run — generate more variations any time, up to 50 per product, in fresh batches of 4 with new seeds.",
  },
  {
    icon: Cpu,
    title: "4K Export",
    description: "Upscale generated images to 4K (4096px) with Real-ESRGAN — output dimensions are measured, so 4K means 4K.",
  },
  {
    icon: Globe,
    title: "Multi-Platform Export",
    description: "Download your generated images and upload them to Amazon, Shopify, Instagram, TikTok Shop, or anywhere else.",
  },
  {
    icon: Download,
    title: "API & Integrations",
    description: "REST API access is planned for Business plans. Webhooks, Zapier, Make, and a native Shopify app are not available yet.",
  },
  {
    icon: Key,
    title: "Gemini Nano Banana — Best Quality",
    description: "The premium Gemini engine re-shoots your exact product at 2K with label-perfect detail. Needs a Gemini key with billing enabled (Admin → API Keys).",
  },
  {
    icon: Zap,
    title: "Free Engine, No Card",
    description: "Cloudflare FLUX gives about 90 free photo edits a day with no watermark and no credit card. Pollinations stays as an extra free fallback.",
  },
]

export function Features() {
  const { resolvedTheme } = useTheme()
  return (
    <section className="py-20 lg:py-32 bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Everything you need for{" "}
            <span className="text-primary">perfect product photos</span>
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Built for e-commerce sellers, DTC brands, and agencies who need professional imagery at scale.
          </p>
        </div>
        <MagicBentoGrid
          columns={4}
          rowHeight={270}
          items={features.map((feature) => ({
            content: (
              <div className="flex h-full flex-col gap-3 p-1">
                <GlassIcons
                  theme={resolvedTheme === "dark" ? "dark" : "light"}
                  size={56}
                  gap={0}
                  columns={1}
                  roundness={0.55}
                  refraction={0.45}
                  bevel={0.6}
                  frost={0.2}
                  shine={0.85}
                  plate="tilt"
                  tilt={30}
                  hover="lift"
                  labels="none"
                  className="!mx-0"
                  items={[
                    {
                      label: feature.title,
                      color: "#C75B26",
                      icon: (
                        <feature.icon
                          className="h-6 w-6 text-white"
                          aria-hidden="true"
                        />
                      ),
                    },
                  ]}
                />
                <h3 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">
                  {feature.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            ),
          }))}
        />
      </div>
    </section>
  )
}
