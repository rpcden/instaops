export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <div className="h-8 w-48 rounded-md bg-secondary" />
      <div className="h-24 rounded-xl bg-secondary" />
      <div className="h-24 rounded-xl bg-secondary" />
      <div className="h-24 rounded-xl bg-secondary" />
    </div>
  );
}
