import { useLocation, useSearchParams } from "react-router-dom";

export type OutOfCycleKind = "period" | "complement" | "reimbursements" | "finiquito";

const KINDS_IN_URL: readonly OutOfCycleKind[] = ["complement", "reimbursements", "finiquito"];

export interface OutOfCycleSelection {
  employeeId?: string;
  periodStart?: string;
  periodEnd?: string;
}

/** Qué se paga vive en `?kind=`; sin él es «Un periodo», como en los enlaces ya guardados. */
export function useOutOfCycleKind() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get("kind");
  const kind = KINDS_IN_URL.find((known) => known === raw) ?? "period";

  /** Cambia la opción sin perder operador ni periodo. */
  const change = (next: OutOfCycleKind, selection: OutOfCycleSelection) => {
    const params = new URLSearchParams();
    if (next !== "period") params.set("kind", next);
    for (const [key, value] of Object.entries(selection)) {
      if (value) params.set(key, value);
    }
    setSearchParams(params, {
      replace: true,
      state: { ...(location.state as object | null), focusOutOfCycleKind: true },
    });
  };

  return { kind, change };
}
