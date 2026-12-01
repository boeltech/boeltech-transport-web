/**
 * F0 D.3 — GET /invoices/stamping-readiness (FA11).
 */

export type StampingPreparationIdentityStatus = "ready" | "pending" | "blocked";
export type StampingPreparationCertificateStatus =
  | "ready"
  | "expiring"
  | "expired"
  | "missing";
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
}
