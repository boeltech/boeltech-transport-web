/**
 * Franja de preparación para facturar (DF2).
 *
 * Preparación + 5 requisitos: identidad, sello, numeración, RFC, conexión.
 * Las acciones viven en el panel del sello y en Timbrado (DF5), no aquí.
 */

import { memo } from "react";
import { cn } from "@shared/lib/utils/cn";
import { formatDate } from "@shared/utils/dateUtils";

import {
  FinkokEmitterStatuses,
  type PacProvider,
  type TestPacConnectionResult,
} from "../../domain";
import { billingSettingsCopy } from "../copy/billingSettingsCopy";
import {
  isBillingCoreReady,
  resolveReadinessTone,
  type BillingRequirementStatus,
  type CertificateReadiness,
  type FinkokEmitterReadiness,
  type IdentityReadiness,
  type NumberingReadiness,
} from "../utils/billingReadiness";

const copy = billingSettingsCopy.readiness;

export const BILLING_ANCHORS = {
  certificate: "sello-digital",
  numbering: "numeracion",
  diagnostics: "timbrado",
} as const;

export const SETTINGS_GENERAL_PATH = "/settings/general";

export interface BillingReadinessCardProps {
  identity: IdentityReadiness;
  certificate: CertificateReadiness;
  numbering: NumberingReadiness;
  /** Folio legible siguiente (p. ej. F-1221); opcional. */
  nextFolioLabel?: string | null;
  connection: BillingRequirementStatus;
  isCheckingConnection: boolean;
  certificateUploadRestricted?: boolean;
  finkokEmitter?: FinkokEmitterReadiness;
  isFinkokEmitterMutating?: boolean;
  canMutateFinkokEmitter?: boolean;
  onVerifyFinkokEmitter?: () => void;
  onRegisterFinkokEmitter?: () => void;
  provider: PacProvider;
  canRunDiagnostics: boolean;
  connectionResult?: TestPacConnectionResult;
  onTestConnection: () => void;
}

export const BillingReadinessCard = memo(function BillingReadinessCard({
  identity,
  certificate,
  numbering,
  nextFolioLabel = null,
  connection,
  isCheckingConnection,
  certificateUploadRestricted = false,
  finkokEmitter,
  isFinkokEmitterMutating = false,
}: BillingReadinessCardProps) {
  const finkokVisible = Boolean(finkokEmitter?.visible);
  const finkokBlocksReady = Boolean(finkokEmitter?.blocksReady);

  const tone = resolveReadinessTone({
    identity: identity.status,
    certificate: certificate.status,
    numbering: numbering.status,
    connection,
    finkokEmitterBlocksReady: finkokBlocksReady,
  });

  const coreReady = isBillingCoreReady({
    identity: identity.status,
    certificate: certificate.status,
    numbering: numbering.status,
    finkokEmitterBlocksReady: finkokBlocksReady,
  });

  const requirementCells: StripCellModel[] = [
    describeIdentityCell(identity),
    describeCertificateCell(certificate, certificateUploadRestricted),
    describeNumberingCell(numbering, nextFolioLabel),
  ];

  if (finkokVisible && finkokEmitter) {
    requirementCells.push(
      describeFinkokCell(finkokEmitter, {
        isMutating: isFinkokEmitterMutating,
        canMutate: true,
      }),
    );
  }

  requirementCells.push(
    describeConnectionCell(connection, isCheckingConnection),
  );

  const readyCount = requirementCells.filter((c) => c.tone === "ready").length;
  const totalCount = requirementCells.length;

  const preparation = resolvePreparationCell(tone, {
    readyCount,
    totalCount,
    coreReady,
    certificateExpiryUnverified: Boolean(certificate.expiryUnverified),
  });

  return (
    <section
      aria-label={copy.sectionLabel}
      className="overflow-x-auto rounded-xl border bg-card text-card-foreground shadow-sm"
      data-testid="billing-readiness-strip"
    >
      <div
        className={cn(
          "grid min-w-[640px] divide-x divide-border",
          finkokVisible
            ? "grid-cols-[1.3fr_repeat(5,minmax(0,1fr))]"
            : "grid-cols-[1.3fr_repeat(4,minmax(0,1fr))]",
        )}
        role="list"
      >
        <StripCell cell={preparation} emphasize />
        {requirementCells.map((cell) => (
          <StripCell key={cell.id} cell={cell} />
        ))}
      </div>
    </section>
  );
});

// ============================================================================
// CELL MODEL
// ============================================================================

type StripTone = "ready" | "warning" | "pending" | "unknown";

interface StripCellModel {
  id: string;
  label: string;
  title: string;
  detail?: string;
  tone: StripTone;
  highlight?: boolean;
}

function StripCell({
  cell,
  emphasize = false,
}: {
  cell: StripCellModel;
  emphasize?: boolean;
}) {
  return (
    <div
      role="listitem"
      className={cn(
        "flex min-w-0 flex-col gap-0.5 px-3 py-3",
        cell.highlight && "bg-warning-soft",
        emphasize && "bg-muted/30",
      )}
    >
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
        {cell.label}
      </span>
      <span
        className={cn(
          "truncate text-sm font-semibold",
          cell.tone === "ready" && "text-success-soft-foreground",
          cell.tone === "warning" && "text-warning-soft-foreground",
          cell.tone === "pending" && "text-destructive",
          cell.tone === "unknown" && "text-muted-foreground",
        )}
      >
        {cell.tone === "ready" ? `✓ ${cell.title}` : cell.title}
      </span>
      {cell.detail ? (
        <span className="truncate text-xs text-muted-foreground">
          {cell.detail}
        </span>
      ) : null}
    </div>
  );
}

function resolvePreparationCell(
  tone: ReturnType<typeof resolveReadinessTone>,
  counts: {
    readyCount: number;
    totalCount: number;
    coreReady: boolean;
    certificateExpiryUnverified?: boolean;
  },
): StripCellModel {
  if (tone === "ready") {
    return {
      id: "preparation",
      label: copy.preparationLabel,
      title: copy.titleReady,
      detail: copy.descriptionReady,
      tone: "ready",
    };
  }
  if (tone === "readyUnverified") {
    return {
      id: "preparation",
      label: copy.preparationLabel,
      title: copy.titleReadyUnverified,
      detail: copy.descriptionReadyUnverified,
      tone: "ready",
    };
  }
  if (tone === "attention") {
    return {
      id: "preparation",
      label: copy.preparationLabel,
      title: copy.titleAttention,
      detail: counts.certificateExpiryUnverified
        ? copy.descriptionAttentionExpiryUnverified
        : copy.descriptionAttention,
      tone: "warning",
      highlight: true,
    };
  }
  return {
    id: "preparation",
    label: copy.preparationLabel,
    title: copy.titlePending,
    detail: counts.coreReady
      ? copy.descriptionPendingReadyCount(counts.readyCount, counts.totalCount)
      : copy.descriptionPendingReadyCount(counts.readyCount, counts.totalCount),
    tone: "pending",
    highlight: true,
  };
}

function describeIdentityCell(identity: IdentityReadiness): StripCellModel {
  if (identity.status === "ready") {
    return {
      id: "identity",
      label: copy.requirements.identity,
      title: copy.identity.ready,
      detail: copy.identity.readyDetail,
      tone: "ready",
    };
  }
  if (identity.status === "unknown") {
    return {
      id: "identity",
      label: copy.requirements.identity,
      title: copy.identity.unknown,
      tone: "unknown",
    };
  }
  return {
    id: "identity",
    label: copy.requirements.identity,
    title: copy.identity.missing,
    detail: copy.identity.readyDetail,
    tone: "pending",
    highlight: true,
  };
}

function describeCertificateCell(
  certificate: CertificateReadiness,
  uploadRestricted: boolean,
): StripCellModel {
  if (certificate.kindIssue === "not_csd") {
    return {
      id: "certificate",
      label: copy.requirements.certificate,
      title: copy.certificate.notCsd,
      tone: "pending",
      highlight: true,
    };
  }
  if (certificate.kindIssue === "unverified") {
    return {
      id: "certificate",
      label: copy.requirements.certificate,
      title: copy.certificate.unverified,
      tone: "warning",
      highlight: true,
    };
  }
  if (!certificate.expiresAt && certificate.status === "pending") {
    return {
      id: "certificate",
      label: copy.requirements.certificate,
      title: copy.certificate.missing,
      detail: uploadRestricted ? copy.certificate.adminOnly : undefined,
      tone: "pending",
      highlight: true,
    };
  }

  // Q-6: fecha civil del sello sin toISOString() (evita −1 día en CDMX).
  const date = certificate.expiresAt
    ? formatDate(
        [
          certificate.expiresAt.getUTCFullYear(),
          String(certificate.expiresAt.getUTCMonth() + 1).padStart(2, "0"),
          String(certificate.expiresAt.getUTCDate()).padStart(2, "0"),
        ].join("-"),
      )
    : null;

  if (certificate.status === "pending") {
    return {
      id: "certificate",
      label: copy.requirements.certificate,
      title: date
        ? copy.certificate.expired.replace("{date}", date)
        : copy.certificate.missing,
      detail: uploadRestricted ? copy.certificate.adminOnly : undefined,
      tone: "pending",
      highlight: true,
    };
  }
  if (certificate.expiryUnverified) {
    return {
      id: "certificate",
      label: copy.requirements.certificate,
      title: copy.certificate.expiryUnverified,
      detail: copy.certificate.expiryUnverifiedDetail,
      tone: "warning",
      highlight: true,
    };
  }
  if (certificate.status === "warning") {
    return {
      id: "certificate",
      label: copy.requirements.certificate,
      title: copy.certificate.expiring,
      detail: date
        ? copy.certificate.expiringDetail.replace("{date}", date)
        : undefined,
      tone: "warning",
      highlight: true,
    };
  }
  return {
    id: "certificate",
    label: copy.requirements.certificate,
    title: copy.certificate.valid,
    detail: date
      ? copy.certificate.validDetail.replace("{date}", date)
      : copy.certificate.validNoDate,
    tone: "ready",
  };
}

function describeNumberingCell(
  numbering: NumberingReadiness,
  nextFolioLabel: string | null,
): StripCellModel {
  if (numbering.status !== "ready" || !numbering.serie) {
    return {
      id: "numbering",
      label: copy.requirements.numbering,
      title: copy.numbering.missing,
      tone: "pending",
      highlight: true,
    };
  }
  return {
    id: "numbering",
    label: copy.requirements.numbering,
    title: copy.numbering.ready.replace("{serie}", numbering.serie),
    detail: nextFolioLabel
      ? copy.numbering.nextFolio.replace("{folio}", nextFolioLabel)
      : undefined,
    tone: "ready",
  };
}

function describeFinkokCell(
  emitter: FinkokEmitterReadiness,
  opts: { isMutating: boolean; canMutate: boolean },
): StripCellModel {
  if (opts.isMutating || emitter.status === FinkokEmitterStatuses.REGISTERING) {
    return {
      id: "finkok",
      label: copy.requirements.finkokEmitter,
      title: copy.finkokEmitter.registering,
      tone: "unknown",
    };
  }
  if (emitter.status === FinkokEmitterStatuses.READY) {
    return {
      id: "finkok",
      label: copy.requirements.finkokEmitter,
      title: copy.finkokEmitter.ready,
      detail: copy.finkokEmitter.readyDetail,
      tone: "ready",
    };
  }
  if (emitter.status === FinkokEmitterStatuses.SUSPENDED) {
    return {
      id: "finkok",
      label: copy.requirements.finkokEmitter,
      title: copy.finkokEmitter.suspended,
      detail: copy.finkokEmitter.suspendedDetail,
      tone: "pending",
      highlight: true,
    };
  }
  if (emitter.status === FinkokEmitterStatuses.ERROR) {
    return {
      id: "finkok",
      label: copy.requirements.finkokEmitter,
      title: copy.finkokEmitter.error,
      detail: copy.finkokEmitter.errorDetail,
      tone: "pending",
      highlight: true,
    };
  }
  return {
    id: "finkok",
    label: copy.requirements.finkokEmitter,
    title: copy.finkokEmitter.notRegistered,
    detail: opts.canMutate
      ? copy.finkokEmitter.notRegisteredDetail
      : copy.finkokEmitter.adminOnly,
    tone: "pending",
    highlight: true,
  };
}

function describeConnectionCell(
  status: BillingRequirementStatus,
  isRunning: boolean,
): StripCellModel {
  if (isRunning) {
    return {
      id: "connection",
      label: copy.requirements.connection,
      title: copy.check.running,
      tone: "unknown",
    };
  }
  if (status === "ready") {
    return {
      id: "connection",
      label: copy.requirements.connection,
      title: copy.check.ok,
      tone: "ready",
    };
  }
  if (status === "pending") {
    return {
      id: "connection",
      label: copy.requirements.connection,
      title: copy.check.failed,
      tone: "pending",
      highlight: true,
    };
  }
  return {
    id: "connection",
    label: copy.requirements.connection,
    title: copy.check.unknownConnection,
    detail: copy.check.unknownDetail,
    tone: "unknown",
  };
}
