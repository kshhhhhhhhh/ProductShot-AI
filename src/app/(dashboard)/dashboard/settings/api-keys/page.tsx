import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Database, Globe, KeyRound, LayoutDashboard, ShieldAlert } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getAdminEmail,
  getAdminKeySummaries,
  getDbStatus,
  isEncryptionConfigured,
  isOwner,
} from "@/lib/admin";
import { ApiKeyCard } from "./ApiKeyCard";
import { MagicBentoGrid } from "@/components/magic-bento-grid";

export const dynamic = "force-dynamic";

/**
 * Owner-only admin API-keys settings page.
 * - ADMIN_EMAIL unset: setup instructions instead of the panel.
 * - Signed-in non-owner: plain not-found (the panel's existence is not leaked).
 * - The dashboard layout already redirects signed-out visitors to /sign-in.
 * Never prerendered: dynamic, so the build never touches the database.
 */
export default async function ApiKeysSettingsPage() {
  const adminEmail = getAdminEmail();

  if (!adminEmail) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">API Keys</h1>
          <p className="mt-1 text-muted-foreground">
            Provider keys for ProductShot AI, stored encrypted.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <ShieldAlert className="h-5 w-5 text-amber-600" aria-hidden="true" />
              Admin access is not set up yet
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              This panel is restricted to the app owner. To enable it, add
              this env var in Vercel (Production) and redeploy:
            </p>
            <p>
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                ADMIN_EMAIL
              </code>{" "}
              — the owner&apos;s sign-in email address. Only that account will
              be able to open this page.
            </p>
            <p>
              You will also need a database (Neon Postgres) and a{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                SETTINGS_ENCRYPTION_KEY
              </code>{" "}
              (64 hex characters) before keys can be saved here.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!(await isOwner())) {
    notFound();
  }

  const [db, summaries] = await Promise.all([
    getDbStatus(),
    getAdminKeySummaries(),
  ]);
  const encryptionReady = isEncryptionConfigured();
  const canSave = db.reachable && encryptionReady;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/settings"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Settings
        </Link>
        <h1 className="mt-2 flex items-center gap-2 text-3xl font-bold">
          <KeyRound className="h-7 w-7 text-primary" aria-hidden="true" />
          API Keys
        </h1>
        <p className="mt-1 text-muted-foreground">
          Provider keys the app uses for image generation, payments, uploads
          and background jobs. Keys saved here are stored encrypted in the
          database and override the matching Vercel env var. Values are never
          shown in full.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Admin: {adminEmail}
          </span>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            Switch to user dashboard
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-input bg-background px-5 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            View website
          </Link>
        </div>
      </div>

      {!db.configured && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <Database className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Database not connected</p>
            <p className="mt-1">
              Database not connected — install Neon Postgres in Vercel to
              store keys here. Until then keys can only come from Vercel env
              vars.
            </p>
          </div>
        </div>
      )}

      {db.configured && !db.reachable && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Database configured but unreachable</p>
            <p className="mt-1">
              The database is configured but did not answer. Keys cannot be
              saved here until it is reachable — check the Neon database and
              the DATABASE_URL env var in Vercel.
            </p>
          </div>
        </div>
      )}

      {db.reachable && !encryptionReady && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Encryption key missing</p>
            <p className="mt-1">
              SETTINGS_ENCRYPTION_KEY is not set. Add a 64-hex-character key
              to your Vercel env vars (Production) and redeploy before keys
              can be saved here — keys are never stored unencrypted.
            </p>
          </div>
        </div>
      )}

      <MagicBentoGrid
        columns={2}
        rowHeight={240}
        enableStars={false}
        items={summaries.map((summary) => ({
          content: (
            <ApiKeyCard
              key={summary.env}
              summary={summary}
              canSave={canSave}
            />
          ),
        }))}
      />

      <p className="text-xs text-muted-foreground">
        Keys are read database-first, env var second. Removing a stored key
        returns that key to its Vercel env var value, if one is set.
      </p>
    </div>
  );
}
