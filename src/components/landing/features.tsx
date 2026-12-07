"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Zap, Image, Palette, Layers, Globe, Cpu, Download, Key } from "lucide-react"

const features = [
  {
    icon: Image,
    title: "Photo-Based Generation",
    description: "Upload your product photo — SDXL ControlNet re-shoots it in the scene you describe: studio, lifestyle, outdoor, seasonal, or custom. Needs your Replicate and UploadThing keys (Admin → API Keys).",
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
    description: "Upscale generated images to 4K (4096px) with Real-ESRGAN — output dimensions are measured, so 4K means 4K. Free-engine images come out around 768px with a small watermark.",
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
    title: "FLUX Schnell — Fast, No Watermark",
    description: "The fast FLUX Schnell engine generates from your prompt with no watermark. Needs your Replicate key (Admin → API Keys) — Pollinations stays the free fallback.",
  },
  {
    icon: Zap,
    title: "Free Fallback, No Setup",
    description: "No keys? The free Pollinations engine generates from your text prompt — about one image every 45 seconds, around 768px, with a small watermark. Your uploaded photo isn't used on this path.",
  },
]

export function Features() {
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((feature, index) => (
            <Card key={index} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <feature.icon className="h-10 w-10 text-primary mb-4" />
                <CardTitle>{feature.title}</CardTitle>
                <CardDescription>{feature.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
