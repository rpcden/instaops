"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { VaultField } from "@/lib/domain/constants";
import type { VaultPresence } from "@/lib/vault/types";

const FIELDS: { field: VaultField; label: string; hint: string }[] = [
  { field: "password", label: "Password", hint: "Stored as authenticated ciphertext." },
  {
    field: "totp_secret",
    label: "Authenticator secret",
    hint: "Base32 secret. A current code can be generated from it.",
  },
  {
    field: "totp_code",
    label: "Current code",
    hint: "Generated from the secret when one is stored. Otherwise the manual six-digit value.",
  },
  { field: "recovery", label: "Recovery information", hint: "Optional. Leave unused unless an admin requires it." },
];

export function CredentialPanel({
  accountId,
  presence,
}: {
  accountId: string;
  presence: VaultPresence;
}) {
  const [revealed, setRevealed] = useState<Record<string, { value: string; note?: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function openField(field: VaultField, action: "view" | "copy") {
    setPending(`${field}:${action}`);
    setError(null);
    try {
      const response = await fetch(`/api/credentials/${accountId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ field, action }),
      });
      const body = (await response.json()) as { value?: string; expiresIn?: number; error?: string; generated?: boolean };
      if (!response.ok || !body.value) {
        setError(body.error ?? "The credential could not be opened.");
        return;
      }
      if (action === "copy") await navigator.clipboard.writeText(body.value);
      const note = body.generated && body.expiresIn
        ? `Generated code. Refreshes in ${body.expiresIn}s.`
        : action === "copy"
          ? "Copied. Clear your clipboard when you are done."
          : "Hidden again after 30 seconds.";
      setRevealed((current) => ({ ...current, [field]: { value: body.value ?? "", note } }));
      window.setTimeout(() => {
        setRevealed((current) => {
          const next = { ...current };
          delete next[field];
          return next;
        });
      }, 30_000);
    } catch {
      setError("The credential could not be opened.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="text-base font-semibold">Credential vault</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Values stay encrypted until you reveal one field. Reveals are written to the audit log.
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-4 space-y-4">
        {FIELDS.map((item) => (
          <div key={item.field} className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">{item.label}</p>
                <p className="text-sm text-muted-foreground">{item.hint}</p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {presence[item.field] ? "Stored" : "Not stored"}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending !== null}
                  onClick={() => openField(item.field, "view")}
                >
                  {pending === `${item.field}:view` ? "Opening…" : "Reveal"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={pending !== null}
                  onClick={() => openField(item.field, "copy")}
                >
                  Copy
                </Button>
              </div>
            </div>
            {revealed[item.field] ? (
              <div className="mt-3">
                <p className="break-all font-mono text-sm">{revealed[item.field]?.value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{revealed[item.field]?.note}</p>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
