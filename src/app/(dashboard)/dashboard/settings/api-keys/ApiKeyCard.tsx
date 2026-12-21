// Client component: one provider key row in the admin API-keys panel.
// Full key values are never rendered here except what the owner types
// into the password input; saved values arrive only masked.
"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, Eye, EyeOff, Loader2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminKeySummary } from "@/lib/admin";
import {
  deleteApiKey,
  saveApiKey,
  testApiKey,
  type AdminActionState,
  type TestKeyResult,
} from "./actions";

const initialState: AdminActionState | null = null;

function SourceBadge({ source }: { source: AdminKeySummary["source"] }) {
  if (source === "db") {
    return <Badge variant="success" className="shrink-0 whitespace-nowrap">Set in admin panel</Badge>;
  }
  if (source === "env") {
    return <Badge variant="secondary" className="shrink-0 whitespace-nowrap">Set via environment</Badge>;
  }
  return <Badge variant="outline" className="shrink-0 whitespace-nowrap">Not set</Badge>;
}

export function ApiKeyCard({
  summary,
  canSave,
}: {
  summary: AdminKeySummary;
  /** False when the DB is unreachable or encryption is not configured. */
  canSave: boolean;
}) {
  const [saveState, saveAction, savePending] = useActionState(
    saveApiKey,
    initialState
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteApiKey,
    initialState
  );
  const [testResult, setTestResult] = useState<TestKeyResult | null>(null);
  const [testPending, startTest] = useTransition();
  const [showValue, setShowValue] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Clear the typed value after a successful save so it does not linger.
  useEffect(() => {
    if (saveState?.ok && inputRef.current) {
      inputRef.current.value = "";
    }
  }, [saveState]);

  const disabled = !canSave;

  return (
    <Card className="flex h-full min-w-0 flex-col">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-lg">{summary.label}</CardTitle>
            <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
              {summary.env}
            </p>
          </div>
          <SourceBadge source={summary.source} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{summary.hint}</p>

        {summary.source === "db" && summary.masked && (
          <p className="text-sm">
            Stored value:{" "}
            <code className="break-all rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {summary.masked}
            </code>{" "}
            <span className="text-muted-foreground">
              — overrides the env var. Enter a new value below to replace it.
            </span>
          </p>
        )}
        {summary.source === "db" && summary.storedUnreadable && (
          <p className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            The stored value could not be decrypted — it may have been saved
            with a different encryption key. Enter the key again to replace it.
          </p>
        )}
        {summary.source === "env" && (
          <p className="text-sm text-muted-foreground">
            Currently set as a Vercel env var. Saving a value here will
            override it for the app.
          </p>
        )}
        {summary.source === "missing" && (
          <p className="text-sm text-muted-foreground">
            Not set anywhere yet — this feature is unavailable until a value
            is saved here or added as a Vercel env var.
          </p>
        )}

        <form action={saveAction} className="space-y-3">
          <input type="hidden" name="env" value={summary.env} />
          <div className="space-y-2">
            <Label htmlFor={`value-${summary.env}`}>
              {summary.source === "db" ? "Replace value" : "Value"}
            </Label>
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                id={`value-${summary.env}`}
                name="value"
                type={showValue ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  summary.isPublic
                    ? "pk_…"
                    : "Paste the key — stored encrypted"
                }
                disabled={disabled || savePending}
                className="min-w-0 flex-1 font-mono"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                disabled={disabled}
                onClick={() => setShowValue((v) => !v)}
                aria-label={showValue ? "Hide value" : "Show value"}
                title={showValue ? "Hide value" : "Show value"}
              >
                {showValue ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={disabled || savePending}>
              {savePending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {summary.source === "db" ? "Update key" : "Save key"}
            </Button>
          </div>
          {disabled && (
            <p className="text-xs text-muted-foreground">
              Saving is disabled until the database is connected and the
              encryption key is set — see the notices at the top of the page.
            </p>
          )}
          {saveState && (
            <p
              role="status"
              className={
                saveState.ok
                  ? "flex items-start gap-2 text-sm text-green-700 dark:text-green-400"
                  : "flex items-start gap-2 text-sm text-destructive"
              }
            >
              {saveState.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              {saveState.message}
            </p>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {summary.testable && (
            <Button
              type="button"
              variant="outline"
              disabled={testPending}
              onClick={() =>
                startTest(async () => {
                  setTestResult(await testApiKey(summary.env));
                })
              }
            >
              {testPending && (
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
              )}
              Test / Verify
            </Button>
          )}
          {summary.source === "db" && (
            <form action={deleteAction}>
              <input type="hidden" name="env" value={summary.env} />
              <Button
                type="submit"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={disabled || deletePending}
              >
                {deletePending ? "Removing…" : "Remove stored key"}
              </Button>
            </form>
          )}
        </div>
        {deleteState && (
          <p
            role="status"
            className={
              deleteState.ok
                ? "flex items-start gap-2 text-sm text-green-700 dark:text-green-400"
                : "flex items-start gap-2 text-sm text-destructive"
            }
          >
            {deleteState.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {deleteState.message}
          </p>
        )}
        {testResult && (
          <p
            role="status"
            className={
              testResult.ok
                ? "flex items-start gap-2 text-sm text-green-700 dark:text-green-400"
                : "flex items-start gap-2 text-sm text-muted-foreground"
            }
          >
            {testResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {testResult.message}
          </p>
        )}
        {!summary.testable && (
          <p className="text-xs text-muted-foreground">
            No automatic check is available for this key — there is no
            cheap read-only way to verify it. It will be used when its
            feature runs.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
