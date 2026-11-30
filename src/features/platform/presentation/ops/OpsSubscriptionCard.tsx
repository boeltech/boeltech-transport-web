import { Link } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { useToast } from "@shared/hooks";
import { mapBackendError } from "@shared/utils/errorMapper";
import { formatDate } from "@shared/utils/dateUtils";
import { PLATFORM_TENANT_STATUS_LABELS } from "../../domain/entities";
import type { PlatformAccountSubscription } from "../../domain/accounts";
import { useResendPlatformTenantActivation } from "../../application/hooks/usePlatformTenants";
import { getLifecycleStageLabel } from "../config/platformLifecycleConfig";
import { platformCopy } from "../copy/platformCopy";
import { opsFichasCopy } from "./opsFichasCopy";
import { accessStatusTone, lifecycleStageSealTone } from "./opsStatusTones";
import { OpsQuotaLine } from "./patterns/OpsQuotaLine";
import { OpsBadge } from "./ui/OpsBadge";
import { OpsButton } from "./ui/OpsButton";
import { OpsLifecycleSeal } from "./ui/OpsLifecycleSeal";
import { OpsPlanSeal } from "./ui/OpsPlanSeal";
import { OpsProductChip } from "./ui/OpsProductChip";

export interface OpsSubscriptionCardProps {
  accountId: string;
  subscription: PlatformAccountSubscription;
  productName: string;
  productMonogram: string;
  moduleName: (code: string) => string;
  /** Owner: acciones rápidas al pie (F-V5-2). Support: solo lectura. */
  canMutate?: boolean;
}

/**
 * Tarjeta de suscripción en la ficha de cuenta (X11): producto, plan, etapa, tenant,
 * acceso, addons con unidades, renovación o fin de prueba y una línea de cuota (X13:
 * el panel de Uso completo vive solo en la ficha de suscripción). Al pie, acciones
 * rápidas según el caso (F-V5-2, CEO 2026-11-29) que reutilizan los diálogos de la
 * ficha de suscripción. «Impersonar» no existe en la consola: no se muestra.
 */
export function OpsSubscriptionCard({
  accountId,
  subscription: s,
  productName,
  productMonogram,
  moduleName,
  canMutate = false,
}: OpsSubscriptionCardProps) {
  const c = opsFichasCopy.account.card;
  const { toast } = useToast();
  const isTrial = s.subscriptionStatus === "trialing";
  const dateRow = isTrial ? s.trialEndsAt : s.currentPeriodEnd;
  const subHref = `/platform/accounts/${accountId}/subscriptions/${s.id}`;
  const activationOpen =
    s.adminActivationStatus === "pending" ||
    s.adminActivationStatus === "email_failed" ||
    s.adminActivationStatus === "expired";
  const resend = useResendPlatformTenantActivation({
    onSuccess: () =>
      toast({ title: platformCopy.tenants.detail.adminActivation.resendSuccess, variant: "success" }),
    onError: (err) =>
      toast({
        title: platformCopy.tenants.detail.adminActivation.resendError,
        description: mapBackendError(err).message,
        variant: "error",
      }),
  });
  const ended = s.stage === "churned" || s.stage === "archived";

  return (
    <article className="ops-panel flex flex-col" data-testid="ops-subscription-card" data-subscription={s.id}>
      <div className="flex flex-wrap items-center gap-2 border-b ops-border px-3.5 py-3">
        <OpsProductChip name={productName} monogram={productMonogram} />
        <OpsPlanSeal name={s.planName ?? s.planCode} />
        <OpsLifecycleSeal tone={lifecycleStageSealTone(s.stage)}>
          {getLifecycleStageLabel(s.stage)}
        </OpsLifecycleSeal>
        <span className="flex-1" />
        <OpsButton variant="outline" size="sm" asChild>
          <Link to={subHref}>{c.open}</Link>
        </OpsButton>
      </div>
      <dl className="m-0 grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 px-3.5 py-1.5 ops-type-caption">
        <dt className="ops-type-label ops-text py-1.5">{c.tenant}</dt>
        <dd className="m-0 py-1.5 ops-font-mono ops-text">{s.subdomain}</dd>
        <dt className="ops-type-label ops-text py-1.5">{c.access}</dt>
        <dd className="m-0 flex flex-wrap items-center gap-1.5 py-1.5 ops-text">
          <OpsBadge tone={accessStatusTone(s.accessStatus)}>
            {PLATFORM_TENANT_STATUS_LABELS[s.accessStatus] ?? s.accessStatus}
          </OpsBadge>
          <span className="ops-text-muted">· {c.activation[s.adminActivationStatus]}</span>
        </dd>
        <dt className="ops-type-label ops-text py-1.5">{c.addons}</dt>
        <dd className="m-0 py-1.5 ops-text">
          {s.addons.length
            ? s.addons.map((a) => c.addonUnits(moduleName(a.code), a.units)).join(", ")
            : <span className="ops-text-muted">{c.addonsNone}</span>}
        </dd>
        {dateRow ? (
          <>
            <dt className="ops-type-label ops-text py-1.5">{isTrial ? c.trialEnd : c.renewal}</dt>
            <dd className="m-0 py-1.5 ops-font-mono ops-text">{formatDate(dateRow)}</dd>
          </>
        ) : null}
      </dl>
      {s.quota ? (
        <div className="px-3.5 pb-3">
          <OpsQuotaLine kind="stamps" label={c.stamps} used={s.quota.used} included={s.quota.included} />
        </div>
      ) : null}
      {canMutate && !ended ? (
        <div
          className="mt-auto flex flex-wrap gap-1.5 border-t ops-border px-2.5 py-2"
          data-testid="ops-subscription-card-actions"
        >
          {activationOpen ? (
            <OpsButton
              variant="ghost"
              size="sm"
              disabled={resend.isPending}
              onClick={() => resend.mutate({ id: s.id })}
            >
              {c.quick.resend}
            </OpsButton>
          ) : null}
          {isTrial ? (
            <OpsButton variant="ghost" size="sm" asChild>
              <Link to={`${subHref}?open=manage`}>{c.quick.extendTrial}</Link>
            </OpsButton>
          ) : (
            <OpsButton variant="ghost" size="sm" asChild>
              <Link to={`${subHref}?open=change-plan`}>{c.quick.changePlan}</Link>
            </OpsButton>
          )}
          <OpsButton variant="ghost" size="sm" asChild>
            <Link to={subHref} aria-label={c.quick.moreAria(productName)}>
              <MoreHorizontal className="h-4 w-4" aria-hidden />
              {c.quick.more}
            </Link>
          </OpsButton>
        </div>
      ) : null}
    </article>
  );
}
