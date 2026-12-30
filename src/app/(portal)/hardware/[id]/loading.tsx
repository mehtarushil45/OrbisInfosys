export default function HardwareDetailLoading() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 animate-pulse" aria-busy="true" aria-label="Loading hardware details">
      <div className="space-y-2 border-b border-neutral-200 pb-5">
        <div className="h-4 w-32 rounded bg-neutral-200/70" />
        <div className="h-7 w-64 rounded-lg bg-neutral-200" />
        <div className="h-4 w-48 rounded bg-neutral-200/70" />
      </div>

      <div className="flex gap-2">
        <div className="h-6 w-24 rounded-full bg-neutral-200" />
        <div className="h-6 w-28 rounded-full bg-neutral-200/70" />
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-xl border border-neutral-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="space-y-1.5">
            <div className="h-3 w-20 rounded bg-neutral-200/70" />
            <div className="h-4 w-32 rounded bg-neutral-200" />
          </div>
        ))}
      </div>

      <div className="h-44 rounded-xl border border-neutral-200 bg-white p-5" />
    </div>
  );
}
