/**
 * Panel Timbrado (DF5) — visible, sin plegar diagnóstico.
 * Acciones de conexión y registro Finkok según rol (DF6).
 */

import { memo } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { InfoRow } from "@shared/ui/data-display";

import {
  FinkokEmitterStatuses,
  PAC_PROVIDER_LABELS,
  type PacProvider,
  type TestPacConnectionResult,
} from "../../domain";
import { billingSettingsCopy } from "../copy/billingSettingsCopy";
import {
  resolveFinkokEmitterCta,
  type BillingRequirementStatus,
  type FinkokEmitterCtaKind,
  type FinkokEmitterReadiness,
} from "../utils/billingReadiness";
import { formatBillingLastCheck } from "../utils/formatBillingLastCheck";
import { BILLING_ANCHORS } from "./BillingReadinessCard";

const copy = billingSettingsCopy.stamping;
const readinessCopy = billingSettingsCopy.readiness;

export interface BillingStampingCardProps {
  provider: PacProvider;
  connection: BillingRequirementStatus;
  isCheckingConnection: boolean;
  canRunDiagnostics: boolean;
  connectionResult?: TestPacConnectionResult;
  /**
   * Hora en que terminó/arrancó la prueba de sesión (p. ej. ISO desde
   * `useMutation.submittedAt`). Con `connectionResult`, manda sobre
   * `finkokEmitter.checkedAt` viejo. No inventar `new Date()` en cada render.
   */
  connectionCheckedAt?: string | null;
  onTestConnection: () => void;
  finkokEmitter?: FinkokEmitterReadiness;
  isFinkokEmitterMutating?: boolean;
  canMutateFinkokEmitter?: boolean;
  onVerifyFinkokEmitter?: () => void;
  onRegisterFinkokEmitter?: () => void;
  /** testMode del tenant → badge «Facturas de prueba». */
  testMode?: boolean;
}

export const BillingStampingCard = memo(function BillingStampingCard({
  provider,
  connection,
  isCheckingConnection,
  canRunDiagnostics,
  connectionResult,
  connectionCheckedAt,
  onTestConnection,
  finkokEmitter,
  isFinkokEmitterMutating = false,
  canMutateFinkokEmitter = false,
  onVerifyFinkokEmitter,
  onRegisterFinkokEmitter,
  testMode = false,
}: BillingStampingCardProps) {
  const finkokVisible = Boolean(finkokEmitter?.visible);
  const environment = connectionResult?.environment;
  const modeBadge = resolveModeBadge(environment, testMode, connection);

  const finkokCta =
    finkokVisible && finkokEmitter && canMutateFinkokEmitter
      ? resolveFinkokEmitterCta(finkokEmitter.status, {
          includeReadyVerify: true,
        })
      : null;

  /** Sesión de «Probar conexión» → hora de esa prueba; si no, cache Finkok. */
  const lastCheckAt =
    connectionResult != null
      ? (connectionCheckedAt ?? null)
      : (finkokEmitter?.checkedAt ?? null);

  return (
    <section
      id={BILLING_ANCHORS.diagnostics}
      className="scroll-mt-24 rounded-xl border bg-card text-card-foreground shadow-sm"
      aria-label={copy.title}
    >
      <div className="space-y-3 p-5">
        <div>
          <h3 className="text-sm font-semibold">{copy.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{copy.description}</p>
        </div>

        <div className="space-y-1">
          <InfoRow
            variant="inline"
            label={copy.providerLabel}
            value={PAC_PROVIDER_LABELS[provider] ?? provider}
          />
          <InfoRow
            variant="inline"
            label={copy.environmentLabel}
            value={
              modeBadge ? (
                <Badge variant={modeBadge.variant} tone="soft">
                  {modeBadge.label}
                </Badge>
              ) : (
                copy.environmentUnknown
              )
            }
          />
          {finkokVisible && finkokEmitter ? (
            <InfoRow
              variant="inline"
              label={copy.finkokLabel}
              value={describeFinkokValue(finkokEmitter)}
            />
          ) : null}
          <InfoRow
            variant="inline"
            label={copy.lastCheckLabel}
            value={formatBillingLastCheck({
              checkedAt: lastCheckAt,
              status: finkokEmitter?.status,
              sessionSuccess:
                connectionResult != null ? connectionResult.success : null,
            })}
          />
        </div>

        {finkokVisible &&
        finkokEmitter &&
        finkokEmitter.status === FinkokEmitterStatuses.NOT_REGISTERED ? (
          <p className="text-xs text-muted-foreground">{copy.finkokHint}</p>
        ) : null}

        {finkokVisible &&
        finkokEmitter &&
        !canMutateFinkokEmitter &&
        finkokEmitter.blocksReady ? (
          <p className="text-xs text-muted-foreground">{copy.finkokAdminOnly}</p>
        ) : null}

        {testMode || environment === "sandbox" ? (
          <Alert variant="warning">
            <AlertDescription>{copy.testModeWarning}</AlertDescription>
          </Alert>
        ) : null}

        {connectionResult ? (
          <Alert variant={connectionResult.success ? "default" : "warning"}>
            <AlertTitle>
              {connectionResult.success
                ? copy.connectionOkTitle
                : copy.connectionFailedTitle}
            </AlertTitle>
            <AlertDescription>{connectionResult.message}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {canRunDiagnostics ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onTestConnection}
              disabled={isCheckingConnection}
            >
              {isCheckingConnection ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              {isCheckingConnection
                ? copy.testingConnection
                : copy.testConnection}
            </Button>
          ) : null}

          {finkokCta ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isFinkokEmitterMutating}
              onClick={() =>
                runFinkokAction(
                  finkokCta,
                  onVerifyFinkokEmitter,
                  onRegisterFinkokEmitter,
                )
              }
            >
              {isFinkokEmitterMutating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              {finkokCtaLabel(finkokCta)}
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
});

function resolveModeBadge(
  environment: TestPacConnectionResult["environment"] | undefined,
  testMode: boolean,
  connection: BillingRequirementStatus,
): { label: string; variant: "success" | "warning" } | null {
  if (environment === "production" || (connection === "ready" && !testMode)) {
    return { label: copy.environmentProduction, variant: "success" };
  }
  if (environment === "sandbox" || testMode) {
    return { label: copy.environmentSandbox, variant: "warning" };
  }
  return null;
}

function describeFinkokValue(emitter: FinkokEmitterReadiness): string {
  switch (emitter.status) {
    case FinkokEmitterStatuses.READY:
      return copy.finkokReady;
    case FinkokEmitterStatuses.REGISTERING:
      return readinessCopy.finkokEmitter.registering;
    case FinkokEmitterStatuses.SUSPENDED:
      return readinessCopy.finkokEmitter.suspended;
    case FinkokEmitterStatuses.ERROR:
      return readinessCopy.finkokEmitter.error;
    default:
      return copy.finkokPending;
  }
}

function finkokCtaLabel(kind: FinkokEmitterCtaKind): string {
  if (kind === "register") return readinessCopy.ctaFinkokRegister;
  if (kind === "verifyStatus") return readinessCopy.ctaFinkokVerifyStatus;
  return readinessCopy.ctaFinkokVerify;
}

function runFinkokAction(
  kind: FinkokEmitterCtaKind | undefined,
  onVerify?: () => void,
  onRegister?: () => void,
) {
  if (kind === "register") {
    onRegister?.();
    return;
  }
  if (kind === "verify" || kind === "verifyStatus") {
    onVerify?.();
  }
}
