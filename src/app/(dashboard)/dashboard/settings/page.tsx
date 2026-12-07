"use client"

import Link from "next/link"
import { useAuth, useUser } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"

export default function SettingsPage() {
  const { user, isLoaded } = useUser()
  const { signOut } = useAuth()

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
              <p className="text-sm text-muted-foreground">
                Provider API keys (Stripe, Replicate, UploadThing, Inngest) are managed in the{" "}
                <Link href="/dashboard/settings/api-keys" className="text-primary hover:underline">
                  API Keys admin area
                </Link>
                .
              </p>
              <Button variant="outline" onClick={() => signOut()}>
                Sign Out
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
