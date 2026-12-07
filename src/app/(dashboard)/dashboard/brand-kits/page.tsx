"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Package, Star, Trash2, Pencil } from "lucide-react"
import { BRAND_KIT_STYLE_PRESETS } from "@/lib/plans"

interface BrandKit {
  id: string
  name: string
  colors: string[]
  logoUrl: string | null
  stylePreset: string | null
  isDefault: boolean
  createdAt: string
}

/**
 * Brand kits — full CRUD against /api/brand-kits (BrandKit model).
 * The default kit is exposed to the Generate page through
 * GET /api/brand-kits?default=true so the engine worker can apply its
 * stylePreset + colors without this page touching the Generate page.
 */
export default function BrandKitsPage() {
  const [kits, setKits] = useState<BrandKit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  // Create / edit form state.
  const [name, setName] = useState("")
  const [colorsText, setColorsText] = useState("")
  const [stylePreset, setStylePreset] = useState("")
  const [logoUrl, setLogoUrl] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/brand-kits")
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Couldn't load brand kits.")
      setKits(data.brandKits ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load brand kits.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function startEdit(kit: BrandKit) {
    setEditingId(kit.id)
    setName(kit.name)
    setColorsText(kit.colors.join(", "))
    setStylePreset(kit.stylePreset ?? "")
    setLogoUrl(kit.logoUrl ?? "")
    setNotice(null)
  }

  function resetForm() {
    setEditingId(null)
    setName("")
    setColorsText("")
    setStylePreset("")
    setLogoUrl("")
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    const colors = colorsText
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
    try {
      const res = await fetch("/api/brand-kits", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          name,
          colors,
          stylePreset: stylePreset || null,
          logoUrl: logoUrl.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Couldn't save the brand kit.")
      setNotice(editingId ? "Brand kit updated." : "Brand kit created.")
      resetForm()
      await load()
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "Couldn't save the brand kit.")
    } finally {
      setSaving(false)
    }
  }

  async function setDefault(id: string) {
    setError(null)
    try {
      const res = await fetch("/api/brand-kits", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isDefault: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Couldn't set the default kit.")
      setNotice("Default brand kit updated.")
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't set the default kit.")
    }
  }

  async function remove(id: string, kitName: string) {
    if (!window.confirm(`Delete the "${kitName}" brand kit? This can't be undone.`)) return
    setError(null)
    try {
      const res = await fetch(`/api/brand-kits?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Couldn't delete the brand kit.")
      setNotice("Brand kit deleted.")
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete the brand kit.")
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Brand Kits</h1>
        <p className="text-muted-foreground mt-1">
          Save your brand colors, logos, and style presets for consistent catalog imagery. The
          default kit is offered to the Generate page via the brand-kits API.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm">
          {notice}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{editingId ? "Edit Brand Kit" : "New Brand Kit"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="kit-name">Name</Label>
              <Input
                id="kit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Summer Collection"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="kit-colors">Colors (hex, comma-separated)</Label>
              <Input
                id="kit-colors"
                value={colorsText}
                onChange={(e) => setColorsText(e.target.value)}
                placeholder="#111827, #F59E0B, #FFFFFF"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="kit-style">Style preset</Label>
              <select
                id="kit-style"
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              >
                <option value="">No preset</option>
                {BRAND_KIT_STYLE_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="kit-logo">Logo URL (optional)</Label>
              <Input
                id="kit-logo"
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://…/logo.png"
              />
            </div>
            <div className="flex gap-2 md:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : editingId ? "Save Changes" : "Create Brand Kit"}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your Brand Kits</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-muted-foreground">Loading brand kits…</p>
          ) : kits.length === 0 ? (
            <div className="text-center py-8">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">You haven&apos;t created a brand kit yet.</p>
              <p className="text-sm text-muted-foreground mt-1">
                Create your first kit above — your first kit becomes the default automatically.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {kits.map((kit) => (
                <li key={kit.id} className="flex flex-wrap items-start gap-4 rounded-lg border p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{kit.name}</p>
                      {kit.isDefault && (
                        <Badge variant="success">
                          <Star className="mr-1 h-3 w-3" /> Default
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {kit.colors.map((color) => (
                        <span key={color} className="flex items-center gap-1 text-xs">
                          <span
                            className="inline-block h-5 w-5 rounded-full border"
                            style={{ backgroundColor: color }}
                            title={color}
                          />
                          {color}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {kit.stylePreset ? `Style: ${kit.stylePreset}` : "No style preset"}
                      {kit.logoUrl ? (
                        <>
                          {" · Logo: "}
                          <a
                            href={kit.logoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline"
                          >
                            view
                          </a>
                        </>
                      ) : (
                        " · No logo"
                      )}
                      {` · Created ${new Date(kit.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!kit.isDefault && (
                      <Button variant="outline" size="sm" onClick={() => setDefault(kit.id)}>
                        Set default
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => startEdit(kit)}>
                      <Pencil className="mr-1 h-3 w-3" /> Edit
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => remove(kit.id, kit.name)}>
                      <Trash2 className="mr-1 h-3 w-3" /> Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground mt-4">
            For the engine: the default kit is available at{" "}
            <code className="rounded bg-muted px-1 py-0.5">GET /api/brand-kits?default=true</code>{" "}
            — it returns <code className="rounded bg-muted px-1 py-0.5">{"{ brandKit }"}</code> with
            the kit&apos;s colors and stylePreset. See also{" "}
            <Link href="/dashboard/generate" className="text-primary hover:underline">
              Generate
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
