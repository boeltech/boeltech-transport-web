import * as React from "react";
import { cn } from "@shared/lib/utils/cn";
import { OPS_STATUS_ICON, type OpsStatusMeaning } from "./opsStatusIcons";

export type OpsBadgeTone =
  | "default"
  | "muted"
  | "accent"
  | "ok"
  | "warn"
  | "danger";

export interface OpsBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: OpsBadgeTone;
  /**
   * Icono de estado (POL-04). Por defecto solo ok/warn/danger lo llevan.
   * `true` deriva el significado del tono (accent → prueba, muted/default →
   * neutro) para badges de estado; `false` lo quita; un significado lo fija.
   */
  status?: boolean | OpsStatusMeaning;
}

const toneClass: Record<OpsBadgeTone, string> = {
  default: "ops-badge-default",
  muted: "ops-badge-muted",
  accent: "ops-badge-accent",
  ok: "ops-badge-ok",
  warn: "ops-badge-warn",
  danger: "ops-badge-danger",
};

const toneMeaning: Record<OpsBadgeTone, OpsStatusMeaning> = {
  default: "neutral",
  muted: "neutral",
  accent: "trial",
  ok: "ok",
  warn: "warn",
  danger: "danger",
};

function resolveMeaning(
  tone: OpsBadgeTone,
  status: OpsBadgeProps["status"],
): OpsStatusMeaning | null {
  if (status === false) return null;
  if (typeof status === "string") return status;
  if (status === true) return toneMeaning[tone];
  return tone === "ok" || tone === "warn" || tone === "danger" ? tone : null;
}

export function OpsBadge({
  className,
  tone = "default",
  status,
  children,
  ...props
}: OpsBadgeProps) {
  const meaning = resolveMeaning(tone, status);
  const Icon = meaning ? OPS_STATUS_ICON[meaning] : null;
  return (
    <span
      className={cn("ops-badge", toneClass[tone], className)}
      data-ops-badge={tone}
      data-ops-status-icon={meaning ?? undefined}
      {...props}
    >
      {Icon ? (
        <Icon className="ops-status-icon" strokeWidth={2} aria-hidden />
      ) : null}
      {children}
    </span>
  );
}
