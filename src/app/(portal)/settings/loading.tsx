export default function SettingsLoading() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 animate-pulse" aria-busy="true" aria-label="Loading settings">
      <div className="space-y-2 border-b border-neutral-200 pb-5">
        <div className="h-7 w-44 rounded-lg bg-neutral-200" />
        <div className="h-4 w-64 rounded bg-neutral-200/80" />
      </div>

      <div className="h-48 rounded-xl border border-neutral-200 bg-white p-5" />
      <div className="h-40 rounded-xl border border-neutral-200 bg-white p-5" />
      <div className="h-36 rounded-xl border border-neutral-200 bg-white p-5" />
    </div>
  );
}
