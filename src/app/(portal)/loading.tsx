export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-col gap-3 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-36 rounded-lg bg-neutral-200" />
          <div className="h-4 w-64 max-w-full rounded bg-neutral-200/80" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <div className="h-11 w-full rounded-xl bg-neutral-200 sm:h-10 sm:w-28" />
          <div className="h-11 w-full rounded-xl bg-neutral-200 sm:h-10 sm:w-32" />
        </div>
      </div>

      <div className="h-11 w-full rounded-xl bg-neutral-200/80" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="h-3.5 w-20 rounded bg-neutral-200" />
            <div className="mt-4 h-7 w-12 rounded bg-neutral-200" />
          </div>
        ))}
      </div>

      <div className="space-y-2.5">
        <div className="h-5 w-44 rounded bg-neutral-200" />
        <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2 p-4">
              <div className="h-4 w-3/4 rounded bg-neutral-200" />
              <div className="h-3 w-1/2 rounded bg-neutral-200/70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
