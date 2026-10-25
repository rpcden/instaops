import { requireActor } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { vaultConfigured } from "@/lib/vault/keys";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const actor = await requireActor();
  const vaultReady = actor.role === "admin" ? vaultConfigured() : null;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="font-medium">Signed in</h2>
        <p className="mt-2">{actor.fullName}</p>
        <p className="text-muted-foreground">{actor.email}</p>
        <p className="mt-1">{ROLE_LABELS[actor.role]}</p>
      </section>
      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="font-medium">Instagram</h2>
        <p className="mt-2 text-muted-foreground">
          InstaOps stores inventory entered by your team. It does not call Instagram, publish ads, or change account settings.
        </p>
      </section>
      <section className="rounded-xl border border-border bg-card p-4 text-sm">
        <h2 className="font-medium">Credential vault</h2>
        <p className="mt-2 text-muted-foreground">
          Passwords, authenticator secrets, manual codes, and recovery information are encrypted with AES-256-GCM before storage. The key is a server environment variable and is not stored in the database or the browser.
        </p>
        {actor.role === "admin" ? (
          <p className="mt-3">Vault key configured: {vaultReady ? "yes" : "no"}.</p>
        ) : null}
        {actor.role === "admin" ? (
          <div className="mt-3 space-y-2 text-muted-foreground">
            <p>Rotation: set the current key aside as a previous key, install a new 32-byte key and a higher version, then run the rotation script. Each payload names the key version used to encrypt it.</p>
            <p>Backup: keep the key in a password manager or a key-management service. A database backup cannot decrypt credentials without it.</p>
            <p>Recovery: if the key and every previous key are lost, stored credentials cannot be restored. There is no plaintext copy.</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
