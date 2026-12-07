"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArrowRight } from "lucide-react"

// Illustrative examples: stock photos showing the look each style aims
// for, with the prompt you would use to generate it. These photos are
// NOT AI-generated. In the app you can upload your product photo and
// SDXL ControlNet re-shoots it in the style (needs your Replicate and
// UploadThing keys); the free Pollinations engine generates from your
// text prompt instead — about one image every 45 seconds, at around
// 768px with a small watermark. Nothing here is labelled as an AI result.
const demoCategories = [
  {
    id: "studio",
    label: "Clean Studio",
    prompt: "professional product photography, clean white studio background, soft even lighting, subtle shadows",
    image: "https://images.unsplash.com/photo-1581594744767-1d6c9f43af62?w=800",
  },
  {
    id: "lifestyle",
    label: "Lifestyle",
    prompt: "lifestyle product photography, natural home setting, warm ambient lighting, cozy atmosphere",
    image: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=800",
  },
  {
    id: "outdoor",
    label: "Outdoor",
    prompt: "outdoor product photography, natural sunlight, beautiful bokeh background, golden hour lighting",
    image: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=800",
  },
  {
    id: "dark",
    label: "Dark Moody",
    prompt: "dark moody product photography, dramatic rim lighting, black background, luxury premium feel",
    image: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800",
  },
]

export function Demo() {
  return (
    <section className="py-20 lg:py-32 bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            See what a <span className="text-primary">prompt</span> can do
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Each style below is a prompt you can try, shown with an illustrative
            stock photo of the look it aims for. Upload your product photo and
            SDXL ControlNet re-shoots it in the style — or try the free engine,
            which generates from your words, about 45 seconds per image, with a
            small watermark.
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
                      <div className="relative aspect-square">
                        <img
                          src={cat.image}
                          alt={`${cat.label} style — illustrative example`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
                        <div className="absolute bottom-4 left-4 right-4">
                          <span className="bg-background/90 text-foreground px-3 py-1 rounded-full text-sm font-medium">
                            Illustrative example — stock photo, not AI-generated
                          </span>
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
