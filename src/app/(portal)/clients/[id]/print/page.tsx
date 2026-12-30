"use client";

import { use, useEffect, useMemo } from "react";
import Link from "next/link";
import { PrintActions } from "@/components/PrintActions";
import { COMPANY_PROFILE } from "@/lib/constants";
import { formatDisplayDate, formatInr, getTodayIsoDate } from "@/lib/format";
import { usePortal } from "@/lib/portal-store";

export default function PrintClientSummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { clients, hardware, loading, refresh } = usePortal();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const client = useMemo(
    () => clients.find((c) => c.id === id) ?? null,
    [clients, id]
  );

  const entries = useMemo(
    () => hardware.filter((item) => item.client_id === id),
    [hardware, id]
  );

  const totalUnits = entries.reduce((sum, e) => sum + (Number(e.quantity) || 0), 0);
  const showAmountColumn = entries.some(
    (e) => e.amount_inr !== null && e.amount_inr !== undefined
  );
  const totalAmount = entries.reduce((sum, e) => sum + (Number(e.amount_inr) || 0), 0);

  if (loading) {
    return <div className="h-64 rounded-xl bg-neutral-100 animate-pulse" />;
  }

  if (!client) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-neutral-600">Client not found.</p>
        <Link href="/clients" className="mt-4 inline-block text-sm font-semibold underline">
          Back to Clients
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PrintActions backHref={`/clients/${client.id}`} />

      <div className="rounded-xl border border-neutral-200 bg-white p-6 sm:p-8 print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-col justify-between gap-2 border-b-2 border-neutral-950 pb-4 sm:flex-row sm:items-end">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#DC2626]">
            {COMPANY_PROFILE.name}
          </h1>
          <div className="text-xs text-neutral-700 sm:text-right">
            <p className="font-semibold text-neutral-950">Hardware Summary</p>
            <p>{formatDisplayDate(getTodayIsoDate())}</p>
          </div>
        </header>

        <section className="my-5 grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-xs sm:grid-cols-2 print:bg-white">
          <div>
            <p className="text-base font-bold text-neutral-950">{client.name}</p>
            {client.address && (
              <p className="mt-1 text-neutral-700 whitespace-pre-line">{client.address}</p>
            )}
            {client.city && <p className="text-neutral-700">{client.city}</p>}
          </div>
          <div className="space-y-1 text-neutral-800 sm:text-right">
            {client.contact_person && <p>{client.contact_person}</p>}
            {client.phone && <p>{client.phone}</p>}
            {client.email && <p>{client.email}</p>}
            {client.gstin && <p className="font-mono">GSTIN: {client.gstin}</p>}
            <p className="pt-1 font-semibold text-neutral-950">
              {entries.length} items · {totalUnits} units
            </p>
          </div>
        </section>

        {entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">
            No hardware recorded.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-neutral-950 bg-neutral-100 text-neutral-950 print:bg-white">
                  <th className="px-2.5 py-2 font-semibold">Date</th>
                  <th className="px-2.5 py-2 font-semibold">Item</th>
                  <th className="px-2.5 py-2 font-semibold">Category</th>
                  <th className="px-2.5 py-2 text-center font-semibold">Qty</th>
                  <th className="px-2.5 py-2 font-semibold">Serial #</th>
                  <th className="px-2.5 py-2 font-semibold">Warranty</th>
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
                    <td colSpan={6} className="px-2.5 py-2.5 text-right">
                      Total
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
      </div>
    </div>
  );
}
