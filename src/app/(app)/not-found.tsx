import Link from "next/link";

export default function NotFound() {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h1 className="text-xl font-semibold">That record is not available</h1>
      <p className="mt-2 text-sm text-muted-foreground">It may be outside your access scope, or it may not exist.</p>
      <Link className="mt-4 inline-block text-sm text-primary" href="/accounts">Back to accounts</Link>
    </div>
  );
}
