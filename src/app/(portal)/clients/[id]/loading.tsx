export default function ClientDetailLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading client details">
      <div className="space-y-2 border-b border-neutral-200 pb-5">
        <div className="h-4 w-28 rounded bg-neutral-200/70" />
        <div className="h-7 w-56 rounded-lg bg-neutral-200" />
        <div className="h-4 w-44 rounded bg-neutral-200/70" />
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-xl border border-neutral-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="space-y-1.5">
            <div className="h-3 w-20 rounded bg-neutral-200/70" />
            <div className="h-4 w-32 rounded bg-neutral-200" />
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex gap-4 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="h-20 w-24 shrink-0 rounded-lg bg-neutral-200/70" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 rounded bg-neutral-200" />
              <div className="h-3 w-1/2 rounded bg-neutral-200/70" />
              <div className="h-3 w-2/5 rounded bg-neutral-200/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
