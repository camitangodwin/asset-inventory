/** Shown instantly while a page's data loads, so clicks feel immediate. The sidebar stays put. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Loading…</span>
      <div className="mb-5 flex items-end justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-2">
          <div className="h-5 w-44 rounded bg-surface-2" />
          <div className="h-3 w-64 rounded bg-surface-2" />
        </div>
        <div className="h-9 w-28 rounded-md bg-surface-2" />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-20 rounded-lg border border-border bg-surface" />
        ))}
      </div>
      <div className="rounded-lg border border-border bg-surface">
        <div className="h-10 border-b border-border bg-surface-2" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex gap-4 border-b border-border px-4 py-3 last:border-0">
            <div className="h-3 w-24 rounded bg-surface-2" />
            <div className="h-3 w-40 rounded bg-surface-2" />
            <div className="h-3 w-32 rounded bg-surface-2" />
            <div className="ml-auto h-3 w-16 rounded bg-surface-2" />
          </div>
        ))}
      </div>
    </div>
  );
}
