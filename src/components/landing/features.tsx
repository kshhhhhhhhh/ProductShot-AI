"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Zap, Image, Palette, Layers, Globe, Cpu, Download, Key } from "lucide-react"

const features = [
  {
    icon: Image,
    title: "Background Generation",
    description: "Generate any background from text prompts - studio, lifestyle, outdoor, seasonal, or custom scenes.",
  },
  {
    icon: Palette,
    title: "Brand Consistency",
    description: "Save brand colors, logos, and style presets. Apply consistently across your entire product catalog.",
  },
  {
    icon: Layers,
    title: "Batch Processing",
    description: "Generate up to 50 variations per upload. Perfect for A/B testing and marketplace requirements.",
  },
  {
    icon: Cpu,
    title: "4K Resolution Output",
    description: "Production-ready 4K images with perfect lighting, shadows, and reflections. Print quality guaranteed.",
  },
  {
    icon: Globe,
    title: "Multi-Platform Export",
    description: "One-click exports optimized for Amazon, Shopify, Instagram, TikTok Shop, and custom dimensions.",
  },
  {
    icon: Download,
    title: "API & Integrations",
    description: "REST API for high-volume automation. Webhooks, Zapier, Make, and native Shopify app coming soon.",
  },
  {
    icon: Key,
    title: "Background Removal",
    description: "Automatic high-precision background removal with edge refinement. Transparent PNGs ready to use.",
  },
  {
    icon: Zap,
    title: "Lightning Fast",
    description: "Generations complete in 15-30 seconds. Priority queue for Pro and Business plans.",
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