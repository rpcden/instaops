"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h1 className="text-xl font-semibold">That screen could not be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The request failed. If you were opening a credential, it was not shown.
      </p>
      <button
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
        onClick={reset}
        type="button"
      >
        Try again
      </button>
    </div>
  );
}
