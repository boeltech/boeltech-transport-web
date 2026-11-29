import {
  CircleCheck,
  CircleDashed,
  Clock,
  Info,
  OctagonX,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

/**
 * Significado de estado (ops-ds 0.2 · POL-04). Forma propia por significado:
 * el estado se distingue sin color. Fuente única del mapeo icono ↔ significado.
 */
export type OpsStatusMeaning =
  | "ok"
  | "trial"
  | "warn"
  | "danger"
  | "neutral"
  | "notice";

export const OPS_STATUS_ICON: Record<OpsStatusMeaning, LucideIcon> = {
  ok: CircleCheck,
  trial: Clock,
  warn: TriangleAlert,
  danger: OctagonX,
  neutral: CircleDashed,
  notice: Info,
};
