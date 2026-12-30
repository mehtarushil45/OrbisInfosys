export default function ClientsLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading clients">
      <div className="flex flex-col gap-3 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-28 rounded-lg bg-neutral-200" />
          <div className="h-4 w-48 rounded bg-neutral-200/80" />
        </div>
        <div className="h-10 w-32 rounded-lg bg-neutral-200" />
      </div>

      <div className="h-10 w-full rounded-lg bg-neutral-200/80 sm:max-w-md" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="h-5 w-2/3 rounded bg-neutral-200" />
              <div className="h-5 w-16 rounded-full bg-neutral-200/70" />
            </div>
            <div className="h-3.5 w-1/2 rounded bg-neutral-200/70" />
            <div className="h-3.5 w-3/5 rounded bg-neutral-200/70" />
            <div className="flex gap-2 pt-2">
              <div className="h-9 flex-1 rounded-lg bg-neutral-200/70" />
              <div className="h-9 w-24 rounded-lg bg-neutral-200" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
