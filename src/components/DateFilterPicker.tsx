"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  formatDisplayDate,
  getTodayIsoDate,
  parseLocalDate,
  shiftIsoDate,
  toLocalIsoDate,
} from "@/lib/format";
import type { Client, HardwareEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

export type DatePreset =
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "all"
  | "single"
  | "range";

export interface DateFilterValue {
  preset: DatePreset;
  selectedDate: string;
  rangeStart: string;
  rangeEnd: string;
}

export interface ResolvedDateFilter {
  startIso: string | null;
  endIso: string | null;
  label: string;
  fileSuffix: string;
}

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const FULL_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function createInitialDateFilter(
  preset: "today" | "all" = "today",
  referenceDate = new Date()
): DateFilterValue {
  const todayIso = getTodayIsoDate(referenceDate);
  return {
    preset,
    selectedDate: todayIso,
    rangeStart: shiftIsoDate(todayIso, -6),
    rangeEnd: todayIso,
  };
}

export function isIsoInRange(
  iso: string | null,
  start: string | null,
  end: string | null
): boolean {
  if (!iso) return false;
  if (start && iso < start) return false;
  if (end && iso > end) return false;
  return true;
}

export function buildActivityDates(
  clients: Pick<Client, "created_at">[],
  hardware: Pick<HardwareEntry, "installed_date">[]
): Map<string, { clients: number; hardware: number }> {
  const map = new Map<string, { clients: number; hardware: number }>();
  const bump = (iso: string | null, kind: "clients" | "hardware") => {
    if (!iso) return;
    const entry = map.get(iso) ?? { clients: 0, hardware: 0 };
    entry[kind] += 1;
    map.set(iso, entry);
  };
  for (const c of clients) {
    bump(toLocalIsoDate(c.created_at), "clients");
  }
  for (const h of hardware) {
    bump(toLocalIsoDate(h.installed_date), "hardware");
  }
  return map;
}

function formatShortHeading(iso: string): string {
  const parsed = parseLocalDate(iso);
  if (!parsed) return formatDisplayDate(iso);
  const weekday = parsed.toLocaleDateString("en-IN", { weekday: "short" });
  return `${weekday}, ${formatDisplayDate(iso)}`;
}

export function resolveDateFilter(
  value: DateFilterValue,
  todayIso = getTodayIsoDate()
): ResolvedDateFilter {
  const yesterdayIso = shiftIsoDate(todayIso, -1);
  const weekStartIso = shiftIsoDate(todayIso, -6);
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;

  if (value.preset === "today") {
    return {
      startIso: todayIso,
      endIso: todayIso,
      label: `Today · ${formatDisplayDate(todayIso)}`,
      fileSuffix: todayIso,
    };
  }
  if (value.preset === "yesterday") {
    return {
      startIso: yesterdayIso,
      endIso: yesterdayIso,
      label: `Yesterday · ${formatDisplayDate(yesterdayIso)}`,
      fileSuffix: yesterdayIso,
    };
  }
  if (value.preset === "week") {
    return {
      startIso: weekStartIso,
      endIso: todayIso,
      label: `${formatDisplayDate(weekStartIso)} – ${formatDisplayDate(todayIso)}`,
      fileSuffix: `${weekStartIso}-to-${todayIso}`,
    };
  }
  if (value.preset === "month") {
    const parsed = parseLocalDate(monthStartIso) ?? new Date();
    return {
      startIso: monthStartIso,
      endIso: todayIso,
      label: `${FULL_MONTH_NAMES[parsed.getMonth()]} ${parsed.getFullYear()}`,
      fileSuffix: `${monthStartIso}-to-${todayIso}`,
    };
  }
  if (value.preset === "all") {
    return {
      startIso: null,
      endIso: null,
      label: "All Dates",
      fileSuffix: todayIso,
    };
  }
  if (value.preset === "range") {
    const normalizedStart =
      value.rangeStart && value.rangeEnd && value.rangeStart > value.rangeEnd
        ? value.rangeEnd
        : value.rangeStart;
    const normalizedEnd =
      value.rangeStart && value.rangeEnd && value.rangeStart > value.rangeEnd
        ? value.rangeStart
        : value.rangeEnd;
    if (normalizedStart && normalizedEnd) {
      return normalizedStart === normalizedEnd
        ? {
            startIso: normalizedStart,
            endIso: normalizedEnd,
            label: formatShortHeading(normalizedStart),
            fileSuffix: normalizedStart,
          }
        : {
            startIso: normalizedStart,
            endIso: normalizedEnd,
            label: `${formatDisplayDate(normalizedStart)} – ${formatDisplayDate(normalizedEnd)}`,
            fileSuffix: `${normalizedStart}-to-${normalizedEnd}`,
          };
    }
    if (normalizedStart) {
      return {
        startIso: normalizedStart,
        endIso: null,
        label: `From ${formatDisplayDate(normalizedStart)}`,
        fileSuffix: `${normalizedStart}-onwards`,
      };
    }
    if (normalizedEnd) {
      return {
        startIso: null,
        endIso: normalizedEnd,
        label: `Until ${formatDisplayDate(normalizedEnd)}`,
        fileSuffix: `until-${normalizedEnd}`,
      };
    }
    return {
      startIso: null,
      endIso: null,
      label: "All Dates",
      fileSuffix: todayIso,
    };
  }

  return {
    startIso: value.selectedDate,
    endIso: value.selectedDate,
    label: formatShortHeading(value.selectedDate),
    fileSuffix: value.selectedDate,
  };
}

function getMonthGrid(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells: Array<string | null> = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(
      `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    );
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

interface DateFilterPickerProps {
  value: DateFilterValue;
  onChange: (next: DateFilterValue) => void;
  activityDates: Map<string, { clients: number; hardware: number }>;
  idPrefix?: string;
}

export function DateFilterPicker({
  value,
  onChange,
  activityDates,
  idPrefix = "date-filter",
}: DateFilterPickerProps) {
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const yesterdayIso = useMemo(() => shiftIsoDate(todayIso, -1), [todayIso]);
  const weekStartIso = useMemo(() => shiftIsoDate(todayIso, -6), [todayIso]);
  const monthStartIso = useMemo(() => `${todayIso.slice(0, 7)}-01`, [todayIso]);

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMode, setCalendarMode] = useState<"day" | "range">("day");

  const initialDate = parseLocalDate(todayIso) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const resolved = useMemo(
    () => resolveDateFilter(value, todayIso),
    [value, todayIso]
  );

  const monthCells = useMemo(
    () => getMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  function jumpToIso(iso: string) {
    const parsed = parseLocalDate(iso);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
    const nextPreset: DatePreset =
      iso === todayIso ? "today" : iso === yesterdayIso ? "yesterday" : "single";
    onChange({
      ...value,
      preset: nextPreset,
      selectedDate: iso,
    });
  }

  function stepDay(delta: number) {
    const base =
      value.preset === "today"
        ? todayIso
        : value.preset === "yesterday"
          ? yesterdayIso
          : value.preset === "single"
            ? value.selectedDate
            : resolved.endIso ?? todayIso;
    jumpToIso(shiftIsoDate(base, delta));
    setCalendarMode("day");
  }

  function shiftViewMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function handlePresetClick(next: DatePreset) {
    if (next === "today") {
      jumpToIso(todayIso);
      setCalendarMode("day");
    } else if (next === "yesterday") {
      jumpToIso(yesterdayIso);
      setCalendarMode("day");
    } else if (next === "week") {
      onChange({
        ...value,
        preset: "week",
        rangeStart: weekStartIso,
        rangeEnd: todayIso,
      });
      setCalendarMode("range");
    } else if (next === "month") {
      onChange({
        ...value,
        preset: "month",
        rangeStart: monthStartIso,
        rangeEnd: todayIso,
      });
      setCalendarMode("range");
    } else {
      onChange({
        ...value,
        preset: next,
      });
    }
  }

  return (
    <div>
      {/* Quick Date Presets */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "today", label: "Today" },
            { id: "yesterday", label: "Yesterday" },
            { id: "week", label: "Last 7 Days" },
            { id: "month", label: "This Month" },
            { id: "all", label: "All Time" },
          ] as const
        ).map((item) => {
          const active = value.preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handlePresetClick(item.id)}
              className={cn(
                "inline-flex h-10 items-center justify-center rounded-xl px-3.5 text-sm font-medium transition active:scale-95",
                active
                  ? "bg-linear-to-r from-[#06323B] to-[#0B5563] text-white shadow-[0_4px_12px_rgba(6,50,59,0.2)]"
                  : "border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100"
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Active Date Stepper + Calendar Toggle */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-neutral-100 pt-3">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => stepDay(-1)}
            aria-label="Previous day"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 transition hover:bg-neutral-50 active:scale-95"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <p className="truncate px-1.5 text-sm font-semibold text-[#0A1417]">
            {resolved.label}
          </p>
          <button
            type="button"
            onClick={() => stepDay(1)}
            aria-label="Next day"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 transition hover:bg-neutral-50 active:scale-95"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCalendarOpen((open) => !open)}
          aria-expanded={calendarOpen}
          aria-label={calendarOpen ? "Hide calendar" : "Open calendar"}
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition active:scale-95",
            calendarOpen || value.preset === "single" || value.preset === "range"
              ? "border-[#0B5563]/30 bg-[#0B5563]/10 text-[#06323B]"
              : "border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50"
          )}
        >
          <CalendarDays className="h-4 w-4" />
          <span className="hidden sm:inline">{calendarOpen ? "Hide" : "Calendar"}</span>
        </button>
      </div>

      {/* Expandable Inline Calendar & Custom Range */}
      {calendarOpen && (
        <div className="mt-3 rounded-xl border border-neutral-200 bg-[#F7FAFB] p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-neutral-200">
              <button
                type="button"
                onClick={() => setCalendarMode("day")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition",
                  calendarMode === "day"
                    ? "bg-[#0B5563] text-white"
                    : "text-neutral-600 hover:text-neutral-950"
                )}
              >
                Single Day
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalendarMode("range");
                  onChange({ ...value, preset: "range" });
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition",
                  calendarMode === "range"
                    ? "bg-[#0B5563] text-white"
                    : "text-neutral-600 hover:text-neutral-950"
                )}
              >
                Date Range
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                jumpToIso(todayIso);
                setCalendarMode("day");
              }}
              className="text-xs font-semibold text-[#0B5563] hover:underline"
            >
              Jump to Today
            </button>
          </div>

          {calendarMode === "day" ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shiftViewMonth(-1)}
                  aria-label="Previous month"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold text-[#0A1417]">
                  {FULL_MONTH_NAMES[viewMonth]} {viewYear}
                </span>
                <button
                  type="button"
                  onClick={() => shiftViewMonth(1)}
                  aria-label="Next month"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {WEEKDAY_LABELS.map((day) => (
                  <span key={day} className="py-1">
                    {day}
                  </span>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1">
                {monthCells.map((cell, index) => {
                  if (!cell) {
                    return <span key={`empty-${index}`} className="h-10" />;
                  }
                  const dayNum = Number(cell.slice(8, 10));
                  const isSelected =
                    (value.preset === "today" && cell === todayIso) ||
                    (value.preset === "yesterday" && cell === yesterdayIso) ||
                    (value.preset === "single" && cell === value.selectedDate);
                  const isToday = cell === todayIso;
                  const activity = activityDates.get(cell);
                  const hasAny = Boolean(
                    activity && (activity.clients > 0 || activity.hardware > 0)
                  );

                  return (
                    <button
                      key={cell}
                      type="button"
                      onClick={() => jumpToIso(cell)}
                      aria-label={formatDisplayDate(cell)}
                      aria-pressed={isSelected}
                      className={cn(
                        "relative flex h-10 flex-col items-center justify-center rounded-xl text-sm font-medium transition active:scale-95",
                        isSelected
                          ? "bg-[#0B5563] font-semibold text-white shadow-sm"
                          : isToday
                            ? "border border-[#0B5563]/40 bg-white font-semibold text-[#06323B] hover:bg-[#0B5563]/5"
                            : "bg-white/70 text-neutral-800 hover:bg-white"
                      )}
                    >
                      <span className="leading-none tabular-nums">{dayNum}</span>
                      {hasAny && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-1 h-1.5 w-1.5 rounded-full",
                            isSelected ? "bg-white" : "bg-[#0B5563]"
                          )}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-neutral-500">
                Dots mark days with added clients or hardware.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${idPrefix}-range-from`}
                  className="mb-1 block text-xs font-semibold text-neutral-700"
                >
                  From
                </label>
                <input
                  id={`${idPrefix}-range-from`}
                  type="date"
                  value={value.rangeStart}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      preset: "range",
                      rangeStart: e.target.value,
                    })
                  }
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-[#0B5563] focus:outline-none sm:h-10 sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-range-to`}
                  className="mb-1 block text-xs font-semibold text-neutral-700"
                >
                  To
                </label>
                <input
                  id={`${idPrefix}-range-to`}
                  type="date"
                  value={value.rangeEnd}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      preset: "range",
                      rangeEnd: e.target.value,
                    })
                  }
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-[#0B5563] focus:outline-none sm:h-10 sm:text-sm"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
