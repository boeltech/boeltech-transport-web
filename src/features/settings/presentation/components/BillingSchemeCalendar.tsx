/**
 * EN9 — calendario de inclusión + día de corte (period-preview).
 */

import { useMemo } from "react";
import { useBillingDispatchPeriodPreview } from "@features/finance/application/hooks/useBillingDispatchRuns";
import { billingSchemesCopy } from "../copy/billingSchemesCopy";

const copy = billingSchemesCopy.calendar;
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

function parseCivil(iso: string | null | undefined): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

function civilKey(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * W19 (P1-N4) — ventana del **próximo** corte. `period-preview` puede traer el
 * periodo ya cortado (`cut_date` < hoy, A6) y aparte `next_cut_at`. Los
 * periodos son contiguos (el siguiente empieza el día del corte anterior y
 * termina el día antes de su corte), así que: entran `[cut_date, next_cut_at − 1]`.
 */
export function resolveNextCutWindow(preview: {
  cutDate: string | null;
  inclusiveStart: string | null;
  inclusiveEnd: string | null;
  nextCutAt?: string | null;
} | null | undefined): {
  cutDate: string | null;
  inclusiveStart: string | null;
  inclusiveEnd: string | null;
} {
  if (!preview) return { cutDate: null, inclusiveStart: null, inclusiveEnd: null };
  const cut = preview.cutDate?.slice(0, 10) ?? null;
  const next = preview.nextCutAt?.slice(0, 10) ?? null;
  if (cut && next && next > cut) {
    const nextDate = parseCivil(next);
    const end = nextDate
      ? civilKey(new Date(nextDate.getTime() - 86_400_000))
      : null;
    return { cutDate: next, inclusiveStart: cut, inclusiveEnd: end };
  }
  return {
    cutDate: cut,
    inclusiveStart: preview.inclusiveStart,
    inclusiveEnd: preview.inclusiveEnd,
  };
}

export function BillingSchemeCalendar({ schemeId }: { schemeId: string }) {
  const { data, isLoading, isError } = useBillingDispatchPeriodPreview(schemeId);
  const nextWindow = resolveNextCutWindow(data);

  const cut = parseCivil(nextWindow.cutDate);
  const start = parseCivil(nextWindow.inclusiveStart);
  const end = parseCivil(nextWindow.inclusiveEnd);

  const monthAnchor = cut ?? end ?? start ?? new Date();
  const year = monthAnchor.getUTCFullYear();
  const month = monthAnchor.getUTCMonth();

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(year, month, 1));
    // Monday-first grid
    const weekdayMon0 = (first.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const out: Array<{ day: number; key: string } | null> = [];
    for (let i = 0; i < weekdayMon0; i += 1) out.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = civilKey(new Date(Date.UTC(year, month, day)));
      out.push({ day, key });
    }
    return out;
  }, [year, month]);

  const startKey = start ? civilKey(start) : null;
  const endKey = end ? civilKey(end) : null;
  const cutKey = cut ? civilKey(cut) : null;

  // Q-15: «Diciembre 2026», sin «de».
  const monthName = monthAnchor.toLocaleDateString("es-MX", {
    month: "long",
    timeZone: "UTC",
  });
  const monthLabel = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">{copy.loading}</p>
    );
  }

  if (isError || !data) {
    return (
      <p className="text-sm text-muted-foreground">{copy.empty}</p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {copy.title}
        </h3>
        <span className="text-xs capitalize text-muted-foreground">
          {monthLabel}
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1 font-medium text-muted-foreground">
            {d}
          </div>
        ))}
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`e-${idx}`} />;
          }
          const isCut = cutKey === cell.key;
          const inRange =
            startKey &&
            endKey &&
            cell.key >= startKey &&
            cell.key <= endKey;
          return (
            <div
              key={cell.key}
              className={
                isCut
                  ? "rounded-md bg-primary px-1 py-1.5 font-semibold text-primary-foreground"
                  : inRange
                    ? "rounded-md bg-primary/15 px-1 py-1.5 text-foreground"
                    : "rounded-md px-1 py-1.5 text-muted-foreground"
              }
              title={
                isCut ? copy.cutDay : inRange ? copy.inclusion : undefined
              }
            >
              {cell.day}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-primary/15" />
          {copy.inclusion}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-primary" />
          {copy.cutDay}
        </span>
      </div>
    </div>
  );
}
