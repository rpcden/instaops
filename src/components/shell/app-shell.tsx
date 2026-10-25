import Link from "next/link";
import type { Actor } from "@/lib/authz/types";
import {
  canCreateAccounts,
  canExport,
  canViewEmployeeDirectory,
  canViewReports,
} from "@/lib/authz/permissions";
import { ROLE_LABELS } from "@/lib/domain/labels";
import { signOut } from "@/app/login/actions";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/accounts", label: "Accounts" },
  { href: "/reports", label: "Reports" },
  { href: "/audit", label: "Audit" },
  { href: "/users", label: "People" },
  { href: "/settings", label: "Settings" },
];

function visible(actor: Actor, href: string) {
  if (href === "/reports") return canViewReports(actor);
  if (href === "/audit") {
    return actor.role === "admin" || Boolean(actor.manager?.canViewActivity);
  }
  if (href === "/users") return canViewEmployeeDirectory(actor);
  return true;
}

export function AppShell({
  actor,
  children,
}: {
  actor: Actor;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-white/10 bg-sidebar text-sidebar-foreground lg:min-h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-4 lg:block">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-teal-200/80">
              Internal
            </p>
            <p className="text-lg font-semibold">InstaOps</p>
          </div>
          <p className="text-xs text-teal-100/70 lg:mt-3">
            {actor.fullName}
            <span className="mt-1 block">{ROLE_LABELS[actor.role]}</span>
          </p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-1 lg:px-3">
          {links.filter((link) => visible(actor, link.href)).map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="block rounded-md px-3 py-2 text-sm text-teal-50/90 hover:bg-white/10"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6">
          <p className="text-sm text-muted-foreground">
            Account inventory only. This app does not sign in to Instagram.
          </p>
          <form action={signOut}>
            <button className="text-sm font-medium text-primary" type="submit">
              Sign out
            </button>
          </form>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}

export function canShowCreate(actor: Actor) {
  return canCreateAccounts(actor);
}

export function canShowExport(actor: Actor) {
  return canExport(actor);
}
