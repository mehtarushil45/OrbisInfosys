export default function NewHardwareLoading() {
  return (
    <div className="mx-auto max-w-3xl space-y-5 animate-pulse" aria-busy="true" aria-label="Loading form">
      <div className="space-y-2 border-b border-neutral-200 pb-5">
        <div className="h-7 w-52 rounded-lg bg-neutral-200" />
        <div className="h-4 w-72 max-w-full rounded bg-neutral-200/80" />
      </div>

      <div className="h-36 rounded-xl border border-neutral-200 bg-white p-5" />
      <div className="h-64 rounded-xl border border-neutral-200 bg-white p-5" />
      <div className="h-56 rounded-xl border border-neutral-200 bg-white p-5" />
    </div>
  );
}
