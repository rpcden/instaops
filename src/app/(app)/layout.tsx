import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getSessionState } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionState();
  if (session.status === "unconfigured") redirect("/login?notice=config");
  if (session.status !== "active") {
    redirect(session.status === "inactive" ? "/login?notice=inactive" : "/login");
  }
  return <AppShell actor={session.actor}>{children}</AppShell>;
}
