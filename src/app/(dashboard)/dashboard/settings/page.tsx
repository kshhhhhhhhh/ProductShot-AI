"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useAuth, useUser } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { KeyRound, Copy, Check } from "lucide-react"
import { PLANS, formatAllowance, safePlan } from "@/lib/plans"
import type { PlanType } from "@/lib/plans"

interface MeResponse {
  plan: PlanType
  generationsUsed: number
  totalGenerations: number
  generationsReset: string | null
}

interface UserApiKey {
  id: string
  name: string
  keyPrefix: string
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
}

/**
 * Settings — profile (Clerk), plan + usage (Prisma via /api/me), and
 * per-user ProductShot API keys (ApiKey model via /api/user-api-keys).
 * A new key's full value is shown exactly once at creation; only its
 * bcrypt hash is stored. Owner provider keys (Stripe, Replicate, …)
 * live in the admin API-keys panel — linked, not duplicated, here.
 */
export default function SettingsPage() {
  const { user, isLoaded } = useUser()
  const { signOut } = useAuth()
  const [me, setMe] = useState<MeResponse | null>(null)
  const [meError, setMeError] = useState(false)
  const [keys, setKeys] = useState<UserApiKey[]>([])
  const [keysError, setKeysError] = useState<string | null>(null)
  const [keyName, setKeyName] = useState("")
  const [creating, setCreating] = useState(false)
  const [newKey, setNewKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  useEffect(() => {
    if (!isLoaded || !user) return
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: MeResponse) => setMe(data))
      .catch(() => setMeError(true))
  }, [isLoaded, user])

  const loadKeys = useCallback(async () => {
    setKeysError(null)
    try {
      const res = await fetch("/api/user-api-keys")
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Couldn't load API keys.")
      setKeys(data.apiKeys ?? [])
    } catch (e) {
      setKeysError(e instanceof Error ? e.message : "Couldn't load API keys.")
    }
  }, [])

  useEffect(() => {
    if (!isLoaded || !user) return
    loadKeys()
  }, [isLoaded, user, loadKeys])

  async function createKey(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    setKeysError(null)
    setNewKey(null)
    try {
      const res = await fetch("/api/user-api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: keyName.trim() || undefined }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Couldn't create the API key.")
      // Shown ONCE — the server stores only a bcrypt hash.
      setNewKey(data.key as string)
      setKeyName("")
      await loadKeys()
    } catch (e2) {
      setKeysError(e2 instanceof Error ? e2.message : "Couldn't create the API key.")
    } finally {
      setCreating(false)
    }
  }

  async function revokeKey(id: string) {
    if (!window.confirm("Revoke this API key? Any integration using it will stop working.")) return
    setRevokingId(id)
    setKeysError(null)
    try {
      const res = await fetch(`/api/user-api-keys?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Couldn't revoke the API key.")
      await loadKeys()
    } catch (e) {
      setKeysError(e instanceof Error ? e.message : "Couldn't revoke the API key.")
    } finally {
      setRevokingId(null)
    }
  }

  const plan = safePlan(me?.plan)
  const planInfo = PLANS[plan]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">Your account details.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isLoaded ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="settings-name">Name</Label>
                <Input id="settings-name" value={user?.fullName ?? ""} disabled readOnly />
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-email">Email</Label>
                <Input
                  id="settings-email"
                  value={user?.primaryEmailAddress?.emailAddress ?? ""}
                  disabled
                  readOnly
                />
              </div>
              <p className="text-sm text-muted-foreground">
                Account details are managed through your sign-in provider (Clerk). To change
                your name or email, update them in your Clerk account — use the profile menu
                in the top right, or your Clerk account page.
              </p>
              <Button variant="outline" onClick={() => signOut()}>
                Sign Out
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Plan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {meError ? (
            <p className="text-muted-foreground">Couldn&apos;t load your plan — showing Free defaults.</p>
          ) : !me ? (
            <p className="text-muted-foreground">Loading your plan…</p>
          ) : (
            <>
              <p>
                You&apos;re on the <span className="font-semibold">{planInfo.name}</span> plan —{" "}
                {formatAllowance(plan)} generations
                {planInfo.priceMonthly > 0 ? `, $${planInfo.priceMonthly}/month` : ", free"}.
              </p>
              <p className="text-sm text-muted-foreground">
                {me.generationsUsed} generations used this period · {me.totalGenerations} in total
                {me.generationsReset
                  ? ` · usage resets ${nextResetLabel(me.generationsReset)}`
                  : ""}
                .
              </p>
              <div className="flex gap-2 pt-1">
                <Button variant="outline" asChild>
                  <Link href="/dashboard/billing">Billing &amp; Upgrade</Link>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your ProductShot API Keys</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Keys for calling the ProductShot API as your account. A new key&apos;s full value is
            shown once when you create it — copy it immediately; only a hash is stored and it
            can never be shown again.
          </p>

          {newKey && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm" role="status">
              <p className="font-medium">Your new key — copy it now, it won&apos;t be shown again:</p>
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded bg-background px-2 py-1 font-mono text-xs">
                  {newKey}
                </code>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(newKey)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 2000)
                    } catch {
                      // Clipboard unavailable — the key is still visible above.
                    }
                  }}
                >
                  {copied ? <Check className="mr-1 h-3 w-3" /> : <Copy className="mr-1 h-3 w-3" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setNewKey(null)}>
                I&apos;ve copied it — hide
              </Button>
            </div>
          )}

          <form onSubmit={createKey} className="flex flex-wrap gap-2">
            <Input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Key name (e.g. My store integration)"
              className="min-w-56 flex-1"
            />
            <Button type="submit" disabled={creating}>
              <KeyRound className="mr-2 h-4 w-4" />
              {creating ? "Creating…" : "Create API Key"}
            </Button>
          </form>

          {keysError && (
            <p role="alert" className="text-sm text-destructive">
              {keysError}
            </p>
          )}

          {keys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No API keys yet.</p>
          ) : (
            <ul className="space-y-3">
              {keys.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{k.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{k.keyPrefix}</p>
                    <p className="text-xs text-muted-foreground">
                      Created {new Date(k.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      {k.lastUsedAt
                        ? ` · Last used ${new Date(k.lastUsedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                        : " · Never used"}
                    </p>
                  </div>
                  {k.revokedAt ? (
                    <Badge variant="destructive">Revoked</Badge>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={revokingId === k.id}
                      onClick={() => revokeKey(k.id)}
                    >
                      {revokingId === k.id ? "Revoking…" : "Revoke"}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <p className="text-sm text-muted-foreground">
            Provider API keys (Stripe, Replicate, UploadThing, Inngest) are managed in the{" "}
            <Link href="/dashboard/settings/api-keys" className="text-primary hover:underline">
              API Keys admin area
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function nextResetLabel(periodStart: string): string {
  const next = new Date(periodStart)
  next.setMonth(next.getMonth() + 1)
  const now = new Date()
  while (next <= now) next.setMonth(next.getMonth() + 1)
  return next.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
}
