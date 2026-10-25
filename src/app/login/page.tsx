import { BoundForm, FieldError } from "@/components/forms/bound-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn } from "@/app/login/actions";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();
  const notice =
    params.notice === "inactive"
      ? "This profile is deactivated. Ask an admin to restore access."
      : params.notice === "config" || !configured
        ? "Add the Supabase URL and publishable key before signing in."
        : null;

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden bg-sidebar px-12 py-16 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal-200/80">InstaOps Manager</p>
          <h1 className="mt-6 max-w-md text-5xl font-semibold leading-tight">
            Inventory, assignment, and a locked credential vault.
          </h1>
        </div>
        <p className="max-w-sm text-sm text-teal-50/70">
          The app records account status for your team. It does not connect to Instagram or change account settings.
        </p>
      </section>
      <section className="flex items-center px-6 py-16">
        <div className="mx-auto w-full max-w-sm">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-primary lg:hidden">InstaOps</p>
          <h2 className="mt-2 text-2xl font-semibold">Sign in</h2>
          <p className="mt-2 text-sm text-muted-foreground">Access is by invitation. There is no public registration.</p>
          {notice ? (
            <p role="status" className="mt-4 rounded-md border border-border bg-secondary px-3 py-2 text-sm">
              {notice}
            </p>
          ) : null}
          {configured ? (
            <BoundForm action={signIn} submitLabel="Sign in" className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" autoComplete="username" required />
                <FieldError name="email" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" name="password" type="password" autoComplete="current-password" required />
                <FieldError name="password" />
              </div>
            </BoundForm>
          ) : null}
        </div>
      </section>
    </main>
  );
}
