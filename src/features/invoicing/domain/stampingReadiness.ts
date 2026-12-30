/**
 * F0 D.3 — GET /invoices/stamping-readiness (FA11).
 */

export type StampingPreparationIdentityStatus = "ready" | "pending" | "blocked";
/**
 * `unverified` (5b, decisión CEO 2026-12-05): CSD cargado sin vigencia conocida.
 * Aviso ámbar «Sin verificar»; no bloquea (`canStamp` no cambia). Un API anterior
 * no lo envía.
 */
export type StampingPreparationCertificateStatus =
  | "ready"
  | "expiring"
  | "expired"
  | "missing"
  | "unverified";
export type StampingPreparationNumberingStatus = "ready" | "pending";
export type StampingPreparationFinkokEmitterStatus =
  | "ready"
  | "pending"
  | "blocked"
  | "n/a";
export type StampingPreparationPacPingStatus = "ok" | "fail" | "unknown";

export interface StampingReadinessPreparation {
  readonly identity: StampingPreparationIdentityStatus;
  readonly certificate: StampingPreparationCertificateStatus;
  readonly certificateDaysRemaining: number | null;
  readonly numbering: StampingPreparationNumberingStatus;
  readonly finkokEmitter: StampingPreparationFinkokEmitterStatus;
  readonly pacPing: StampingPreparationPacPingStatus;
}

export interface StampingReadinessStamps {
  readonly included: number;
  readonly used: number;
  readonly overage: number;
  readonly prepaidRemaining: number;
  readonly periodEnd: string;
  readonly blocksStamping: boolean;
}

export interface StampingReadiness {
  readonly preparation: StampingReadinessPreparation;
  /** null si el actor no tiene billing:read → UI «Pide a un administrador». */
  readonly stamps: StampingReadinessStamps | null;
  readonly canStamp: boolean;
  readonly blockReasons: string[];
  /**
   * W18 — `billing_settings.test_mode`: timbra en modo de prueba (FA11
   * «Modo de prueba → avisa»). Ausente en un API anterior → sin aviso.
   */
  readonly testMode?: boolean;
}

/** El plan no deja timbrar; el código dice por qué (HS-47). */
export type StampPlanDenyCode =
  | "STAMP_QUOTA_EXCEEDED"
  | "TRIAL_ENDED"
  | "SUBSCRIPTION_INACTIVE";

const PLAN_DENY_CODES: readonly string[] = [
  "STAMP_QUOTA_EXCEEDED",
  "TRIAL_ENDED",
  "SUBSCRIPTION_INACTIVE",
] satisfies StampPlanDenyCode[];

export function isStampPlanDenyCode(code: string): code is StampPlanDenyCode {
  return PLAN_DENY_CODES.includes(code);
}

const isPlanReason = (reason: string) =>
  reason === "STAMP_QUOTA_BLOCKED" || isStampPlanDenyCode(reason);

/**
 * Bloqueo por plan, o `null`. `code` es `null` con un API anterior, que no dice la causa.
 * Se lee también de `blockReasons` porque sin `billing:read` no llega `stamps`.
 */
export function resolveStampPlanBlock(readiness: StampingReadiness): {
  readonly code: StampPlanDenyCode | null;
  /** No hay nada más que resolver para poder timbrar. */
  readonly isOnlyReason: boolean;
} | null {
  const { stamps, blockReasons } = readiness;
  if (!stamps?.blocksStamping && !blockReasons.some(isPlanReason)) return null;
  return {
    code: blockReasons.find(isStampPlanDenyCode) ?? null,
    isOnlyReason: blockReasons.every(isPlanReason),
  };
}

/**
 * W18 (E13) — timbres que quedan de la bolsa del mes: `included - used`.
 * `prepaidRemaining` es otra cosa (paquetes prepagados) y no es la bolsa.
 */
export function stampsRemainingInBag(stamps: StampingReadinessStamps): number {
  return Math.max(0, stamps.included - stamps.used);
}

/**
 * FA11 «Pocos timbres · bolsa del mes agotada (excedente) → Avisa».
 * Umbral: 10 % de la bolsa o 40 timbres (el mayor). Solo si no bloquea.
 */
export function isStampsBagLow(stamps: StampingReadinessStamps): boolean {
  if (stamps.blocksStamping) return false;
  const threshold = Math.max(40, Math.floor(stamps.included * 0.1));
  return stampsRemainingInBag(stamps) <= threshold;
}
