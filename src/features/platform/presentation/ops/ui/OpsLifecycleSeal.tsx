import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@shared/lib/utils/cn";
import { OPS_STATUS_ICON, type OpsStatusMeaning } from "./opsStatusIcons";

/** Etapa operativa. Trial es tinta: lime no entra. */
export type OpsLifecycleSealTone = "ok" | "warn" | "danger" | "trial" | "muted";

export interface OpsLifecycleSealProps extends HTMLAttributes<HTMLSpanElement> {
  tone: OpsLifecycleSealTone;
  children: ReactNode;
}

const sealMeaning: Record<OpsLifecycleSealTone, OpsStatusMeaning> = {
  ok: "ok",
  warn: "warn",
  danger: "danger",
  trial: "trial",
  muted: "neutral",
};

/**
 * Sello de etapa: barra de 3px, icono por significado (POL-04) y la palabra.
 * No es un badge genérico.
 */
export function OpsLifecycleSeal({
  tone,
  className,
  children,
  ...props
}: OpsLifecycleSealProps) {
  const Icon = OPS_STATUS_ICON[sealMeaning[tone]];
  return (
    <span
      className={cn("ops-lifecycle-seal", className)}
      data-ops-lifecycle-seal={tone}
      data-tone={tone}
      data-ops-status-icon={sealMeaning[tone]}
      {...props}
    >
      <Icon className="ops-status-icon" strokeWidth={2} aria-hidden />
      {children}
    </span>
  );
}
