"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Zap, Image, Palette, Layers, Globe, Cpu, Download, Key } from "lucide-react"

const features = [
  {
    icon: Image,
    title: "Background Generation",
    description: "Describe your product and the scene in words — studio, lifestyle, outdoor, seasonal, or custom — and the free engine generates the image.",
  },
  {
    icon: Palette,
    title: "Brand Consistency",
    description: "Coming soon: save brand colors, logos, and style presets to apply consistently across your entire product catalog.",
  },
  {
    icon: Layers,
    title: "Batch Processing",
    description: "Generate up to 20 images in one run. The free engine makes about one image every 45 seconds, so a batch takes a few minutes.",
  },
  {
    icon: Cpu,
    title: "Ready-to-Use Images",
    description: "Images come out at around 768px on the free engine — good for listings and social — with a small watermark in the corner.",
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
    title: "Text-to-Image, Free",
    description: "Generation starts from your written prompt — your uploaded photo isn't used as an input yet. Photo-based generation is planned for a future engine.",
  },
  {
    icon: Zap,
    title: "About a Minute Per Image",
    description: "The free engine makes roughly one image every 45 seconds, so a set of 4 takes a few minutes. Faster engines are planned.",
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
