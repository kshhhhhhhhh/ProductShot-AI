"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArrowRight, Sparkles, Image as ImageIcon } from "lucide-react"

const demoCategories = [
  {
    id: "studio",
    label: "Clean Studio",
    prompt: "professional product photography, clean white studio background, soft even lighting, subtle shadows",
    before: "https://images.unsplash.com/photo-1560472354-b33ff0c44a43?w=800",
    after: "https://images.unsplash.com/photo-1581594744767-1d6c9f43af62?w=800",
  },
  {
    id: "lifestyle",
    label: "Lifestyle",
    prompt: "lifestyle product photography, natural home setting, warm ambient lighting, cozy atmosphere",
    before: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800",
    after: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=800",
  },
  {
    id: "outdoor",
    label: "Outdoor",
    prompt: "outdoor product photography, natural sunlight, beautiful bokeh background, golden hour lighting",
    before: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800",
    after: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=800",
  },
  {
    id: "dark",
    label: "Dark Moody",
    prompt: "dark moody product photography, dramatic rim lighting, black background, luxury premium feel",
    before: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800",
    after: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800",
  },
]

export function Demo() {
  // Which category is currently showing its original ("before") image.
  // Hover on desktop, tap on mobile.
  const [showingBefore, setShowingBefore] = useState<string | null>(null)

  return (
    <section className="py-20 lg:py-32 bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            See the <span className="text-primary">magic</span> in action
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Real examples of AI-generated backgrounds. Hover or tap an image to see the original.
          </p>
        </div>

        <Tabs defaultValue="studio" className="w-full">
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 mb-8">
            {demoCategories.map((cat) => (
              <TabsTrigger key={cat.id} value={cat.id}>
                {cat.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {demoCategories.map((cat) => (
            <TabsContent key={cat.id} value={cat.id} className="space-y-6">
              <div className="grid lg:grid-cols-2 gap-8 items-center">
                <div>
                  <h3 className="text-2xl font-bold mb-2">{cat.label} Background</h3>
                  <p className="text-muted-foreground mb-4">
                    Prompt: <span className="font-mono text-sm bg-muted px-2 py-1 rounded">{cat.prompt}</span>
                  </p>
                  <a href="/sign-up">
                    <Button size="lg" className="gap-2">
                      Try This Style Free
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </a>
                </div>
                <div className="relative">
                  <Card className="overflow-hidden">
                    <CardContent className="p-0">
                      <div
                        className="relative aspect-square cursor-pointer"
                        onMouseEnter={() => setShowingBefore(cat.id)}
                        onMouseLeave={() => setShowingBefore(null)}
                        onClick={() =>
                          setShowingBefore((prev) => (prev === cat.id ? null : cat.id))
                        }
                      >
                        <img
                          src={showingBefore === cat.id ? cat.before : cat.after}
                          alt={`${cat.label} ${showingBefore === cat.id ? "original" : "AI generated"}`}
                          className="w-full h-full object-cover transition-opacity duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
                        <div className="absolute bottom-4 left-4 right-4 flex justify-between">
                          <span className="bg-primary/90 text-primary-foreground px-3 py-1 rounded-full text-sm font-medium">
                            {showingBefore === cat.id ? "Original" : "AI Generated"}
                          </span>
                          <Sparkles className="h-5 w-5 text-primary" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  )
}