export default function HardwareLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading hardware">
      <div className="flex flex-col gap-3 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-40 rounded-lg bg-neutral-200" />
          <div className="h-4 w-56 rounded bg-neutral-200/80" />
        </div>
        <div className="h-10 w-36 rounded-lg bg-neutral-200" />
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="h-10 rounded-lg bg-neutral-200/70 sm:col-span-2" />
        <div className="h-10 rounded-lg bg-neutral-200/70" />
        <div className="h-10 rounded-lg bg-neutral-200/70" />
        <div className="h-10 rounded-lg bg-neutral-200/70" />
      </div>

      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-2 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="h-4 w-3/4 rounded bg-neutral-200" />
            <div className="h-3 w-1/2 rounded bg-neutral-200/70" />
            <div className="flex gap-2">
              <div className="h-5 w-20 rounded-full bg-neutral-200/60" />
              <div className="h-5 w-16 rounded-full bg-neutral-200/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
