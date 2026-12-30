import { notFound } from "next/navigation";
import { PrintActions } from "@/components/PrintActions";
import { COMPANY_PROFILE, getStatusMeta } from "@/lib/constants";
import { formatDisplayDate, formatInr, getTodayIsoDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Client, HardwareEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PrintClientSummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) notFound();

  const supabase = await createClient();
  const [clientRes, entriesRes] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).single(),
    supabase
      .from("hardware_entries")
      .select("*, category:categories(id, name)")
      .eq("client_id", id)
      .order("installed_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  if (clientRes.error || !clientRes.data) notFound();

  const client = clientRes.data as Client;
  const entries = ((entriesRes.data ?? []) as unknown[]).map((raw) => {
    const item = raw as HardwareEntry & {
      category: { id: string; name: string } | { id: string; name: string }[] | null;
    };
    return {
      ...item,
      category: Array.isArray(item.category)
        ? item.category[0] ?? null
        : item.category,
    };
  });

  const totalUnits = entries.reduce((sum, e) => sum + (Number(e.quantity) || 0), 0);
  const showAmountColumn = entries.some(
    (e) => e.amount_inr !== null && e.amount_inr !== undefined
  );
  const totalAmount = entries.reduce((sum, e) => sum + (Number(e.amount_inr) || 0), 0);

  return (
    <div className="mx-auto max-w-4xl">
      <PrintActions backHref={`/clients/${client.id}`} />

      <div className="rounded-xl border border-neutral-200 bg-white p-6 sm:p-8 print:rounded-none print:border-0 print:p-0">
        {/* Letterhead */}
        <header className="flex flex-col justify-between gap-4 border-b-2 border-neutral-950 pb-5 sm:flex-row">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#DC2626]">
              {COMPANY_PROFILE.name}
            </h1>
            <p className="mt-0.5 text-xs font-medium text-neutral-600">
              {COMPANY_PROFILE.tagline}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-neutral-700">
              {COMPANY_PROFILE.addressLine1}
              <br />
              {COMPANY_PROFILE.addressLine2}
              <br />
              {COMPANY_PROFILE.addressLine3}
            </p>
          </div>
          <div className="text-xs leading-relaxed text-neutral-700 sm:text-right">
            <p className="font-semibold text-neutral-950">Hardware Summary Report</p>
            <p>Generated: {formatDisplayDate(getTodayIsoDate())}</p>
            <p className="mt-2">Mobile: {COMPANY_PROFILE.phone}</p>
            <p>Email: {COMPANY_PROFILE.email}</p>
            <p>GSTIN: {COMPANY_PROFILE.gstin}</p>
          </div>
        </header>

        {/* Client Info */}
        <section className="my-5 grid grid-cols-1 gap-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-xs sm:grid-cols-2 print:bg-white">
          <div>
            <p className="font-semibold uppercase tracking-wide text-neutral-500">
              Client Company
            </p>
            <p className="mt-1 text-base font-bold text-neutral-950">{client.name}</p>
            {client.address && (
              <p className="mt-1 text-neutral-700 whitespace-pre-line">{client.address}</p>
            )}
            {client.city && <p className="text-neutral-700">{client.city}</p>}
          </div>
          <div className="space-y-1 text-neutral-800 sm:text-right">
            {client.contact_person && (
              <p>
                <span className="text-neutral-500">Contact: </span>
                <span className="font-medium">{client.contact_person}</span>
              </p>
            )}
            {client.phone && (
              <p>
                <span className="text-neutral-500">Phone: </span>
                <span className="font-medium">{client.phone}</span>
              </p>
            )}
            {client.email && (
              <p>
                <span className="text-neutral-500">Email: </span>
                <span className="font-medium">{client.email}</span>
              </p>
            )}
            {client.gstin && (
              <p>
                <span className="text-neutral-500">GSTIN: </span>
                <span className="font-mono font-medium">{client.gstin}</span>
              </p>
            )}
            <p className="pt-1 font-semibold text-neutral-950">
              {entries.length} {entries.length === 1 ? "record" : "records"} · {totalUnits} total units
            </p>
          </div>
        </section>

        {/* Table */}
        {entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">
            No hardware records logged for this client yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-neutral-950 bg-neutral-100 text-neutral-950 print:bg-white">
                  <th className="px-2.5 py-2 font-semibold">Date</th>
                  <th className="px-2.5 py-2 font-semibold">Item / Description</th>
                  <th className="px-2.5 py-2 font-semibold">Category</th>
                  <th className="px-2.5 py-2 text-center font-semibold">Qty</th>
                  <th className="px-2.5 py-2 font-semibold">Serial #</th>
                  <th className="px-2.5 py-2 font-semibold">Warranty</th>
                  <th className="px-2.5 py-2 font-semibold">Status</th>
                  {showAmountColumn && (
                    <th className="px-2.5 py-2 text-right font-semibold">Amount</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {entries.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {formatDisplayDate(item.installed_date)}
                    </td>
                    <td className="px-2.5 py-2.5">
                      <p className="font-semibold text-neutral-950">{item.title}</p>
                      {(item.brand || item.model) && (
                        <p className="text-neutral-600">
                          {[item.brand, item.model].filter(Boolean).join(" ")}
                        </p>
                      )}
                      {item.invoice_number && (
                        <p className="text-neutral-500">Inv: {item.invoice_number}</p>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5">{item.category?.name ?? "—"}</td>
                    <td className="px-2.5 py-2.5 text-center font-medium">
                      {item.quantity}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono text-[11px] text-neutral-700">
                      {item.serial_numbers || "—"}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {formatDisplayDate(item.warranty_expiry)}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {getStatusMeta(item.status).shortLabel}
                    </td>
                    {showAmountColumn && (
                      <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                        {formatInr(item.amount_inr)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              {showAmountColumn && (
                <tfoot>
                  <tr className="border-t-2 border-neutral-950 font-semibold text-neutral-950">
                    <td colSpan={7} className="px-2.5 py-2.5 text-right">
                      Total Recorded Amount
                    </td>
                    <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                      {formatInr(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        <footer className="mt-8 border-t border-neutral-200 pt-3 text-[11px] text-neutral-500">
          Internal record generated by {COMPANY_PROFILE.name} — {COMPANY_PROFILE.portalTitle}.
        </footer>
      </div>
    </div>
  );
}
