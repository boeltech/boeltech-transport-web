import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { useTabParam, useToast } from "@shared/hooks";
import { mapBackendError } from "@shared/utils/errorMapper";
import { resolveDetailQueryErrorState } from "@shared/utils/resolveQueryErrorState";
import { formatDate } from "@shared/utils/dateUtils";
import {
  AdminActivationStatus,
  PLATFORM_TENANT_STATUS_LABELS,
  PlatformTenantStatus,
  isPlatformOwner,
  type PlatformTenantStatusType,
} from "../../domain/entities";
import {
  usePlatformTenant,
  useResendPlatformTenantActivation,
} from "../../application/hooks/usePlatformTenants";
import { usePlatformAccount } from "../../application/hooks/usePlatformAccounts";
import { usePlatformTenantSubscription } from "../../application/hooks/usePlatformBilling";
import { usePlatformTenantSaasInvoices } from "../../application/hooks/usePlatformSaasAr";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { getLifecycleStageLabel } from "../config/platformLifecycleConfig";
import { platformCopy } from "../copy/platformCopy";
import { emptyPlatformTenantHealth } from "../../infrastructure/mappers";
import { opsCopy } from "./opsCopy";
import { opsFichasCopy } from "./opsFichasCopy";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { accessStatusTone, lifecycleStageSealTone } from "./opsStatusTones";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { useOpsTopbarTrail } from "./OpsTopbarTrail";
import { OpsTenantSaasArPanel } from "./OpsTenantSaasArPanel";
import { OpsTenantHealthPanel } from "./OpsTenantHealthPanel";
import { OpsTenantFiscalPolicyPanel } from "./OpsTenantFiscalPolicyPanel";
import { OpsTenantSubscriptionPanel } from "./OpsTenantSubscriptionPanel";
import { OpsTenantModulesPanel } from "./OpsTenantModulesPanel";
import { OpsTenantUsagePanel } from "./OpsTenantUsagePanel";
import { OpsTenantActivationPanel } from "./OpsTenantActivationPanel";
import { OpsTenantActivityPanel } from "./OpsTenantActivityPanel";
import { OpsManageSubscriptionSheet } from "./OpsManageSubscriptionSheet";
import { OpsSuspendTenantDialog } from "./OpsSuspendTenantDialog";
import { OpsRotateAdminCredentialsDialog } from "./OpsRotateAdminCredentialsDialog";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { OpsChangePlanSheet } from "./OpsChangePlanSheet";
import { OpsAttachAddonSheet } from "./OpsAttachAddonSheet";
import {
  clearHubPreviewParams,
  readHubPreviewModuleCode,
  readHubPreviewPlanCode,
} from "./hubPreviewParams";
import { resolveHubPrimaryKind } from "./hubPrimaryCta";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsAlert } from "./ui/OpsAlert";
import { OpsBadge } from "./ui/OpsBadge";
import { OpsButton } from "./ui/OpsButton";
import { OpsLifecycleSeal } from "./ui/OpsLifecycleSeal";
import { OpsPanel } from "./ui/OpsPanel";
import { OpsPlanSeal } from "./ui/OpsPlanSeal";
import { OpsProductChip } from "./ui/OpsProductChip";

const TABS = ["plan", "activacion", "cobranza", "config", "auditoria"] as const;

/** Abre un diálogo existente al llegar desde la tarjeta de la ficha de cuenta (F-V5-2). */
export const SUBSCRIPTION_OPEN_PARAM = "open";

/**
 * Ficha de suscripción (PLT-0001 F3 · X12, X13): un producto de una cuenta (= tenant).
 * Reutiliza los paneles y diálogos por tenant del hub anterior. Las acciones de riesgo
 * (suspender, rotar) solo cambian de lugar: su comportamiento es el de hoy y lo define
 * el pedido `2026-11-25-consola-alta-y-riesgo`. El panel de Uso aparece una sola vez (X13).
 */
export function PlatformSubscriptionPage() {
  const params = useParams();
  const tenantId = params.tenantId ?? params.id ?? "";
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = usePlatformAuth();
  const { toast } = useToast();
  const canMutate = isPlatformOwner(user?.platformRole);
  const scopeCtx = useOpsProductScope();
  const products = scopeCtx?.products ?? OPS_PRODUCT_FALLBACK;
  const { data: tenant, isLoading, isError, error, refetch } = usePlatformTenant(tenantId);
  const { data: subscription } = usePlatformTenantSubscription(tenantId);
  const { data: saasInvoices } = usePlatformTenantSaasInvoices(tenantId);
  const { activeTab, setActiveTab } = useTabParam(TABS, "plan");
  const copy = opsFichasCopy.subscription;

  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState<PlatformTenantStatusType | null>(null);
  /** Solo al suspender: avisa si la tarjeta de la cuenta está en pausa. */
  const suspendAccount = usePlatformAccount(
    statusDialogOpen && targetStatus === PlatformTenantStatus.SUSPENDED ? (tenant?.account?.id ?? "") : "",
  );

  // F-V5-1: miga «Cuentas / {cuenta} / {producto}» en la topbar.
  const trailAccount = tenant?.account ?? null;
  const trailProductCode = tenant?.productCode ?? "tlamx";
  const trailProductName =
    products.find((p) => p.code === trailProductCode)?.name ?? trailProductCode;
  useOpsTopbarTrail(
    tenant
      ? [
          { label: opsFichasCopy.account.back, href: "/platform/tenants" },
          trailAccount
            ? {
                label: trailAccount.displayName ?? tenant.name,
                href: `/platform/accounts/${trailAccount.id}`,
              }
            : { label: tenant.name },
          { label: trailProductName },
        ]
      : null,
  );

  const [manageOpen, setManageOpen] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [changePlanOpen, setChangePlanOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [previewPlanCode, setPreviewPlanCode] = useState<string | null>(null);
  const [previewModuleCode, setPreviewModuleCode] = useState<string | null>(null);

  // Acciones rápidas de la tarjeta en la ficha de cuenta (V5 F-V5-2): ?open=change-plan | manage.
  useEffect(() => {
    if (!canMutate) return;
    const open = searchParams.get(SUBSCRIPTION_OPEN_PARAM);
    if (!open) return;
    if (open === "change-plan") {
      setPreviewPlanCode(null);
      setChangePlanOpen(true);
    } else if (open === "manage") {
      setManageOpen(true);
    }
    const next = new URLSearchParams(searchParams);
    next.delete(SUBSCRIPTION_OPEN_PARAM);
    setSearchParams(next, { replace: true });
  }, [canMutate, searchParams, setSearchParams]);

  // Deep-link desde el catálogo (?preview_plan / ?preview_module), igual que el hub anterior.
  useEffect(() => {
    if (!canMutate) return;
    const planCode = readHubPreviewPlanCode(searchParams);
    const moduleCode = readHubPreviewModuleCode(searchParams);
    if (!planCode && !moduleCode) return;
    if (planCode) {
      setPreviewPlanCode(planCode);
      setChangePlanOpen(true);
    } else if (moduleCode) {
      setPreviewModuleCode(moduleCode);
      setAttachOpen(true);
    }
    setSearchParams(clearHubPreviewParams(searchParams), { replace: true });
  }, [canMutate, searchParams, setSearchParams]);

  const subscriptionStatus = subscription?.status ?? tenant?.subscriptionStatus ?? null;
  const hasOpenInvoices = Boolean(saasInvoices?.some((i) => i.status === "open"));
  const activationStatus = tenant?.adminActivation?.status ?? AdminActivationStatus.NONE;
  const primaryKind = resolveHubPrimaryKind({
    canMutate,
    accessStatus: tenant?.status ?? PlatformTenantStatus.ACTIVE,
    subscriptionStatus,
    activationStatus,
    hasOpenInvoices,
    lifecycleStage: tenant?.lifecycleStage,
  });

  const resendMutation = useResendPlatformTenantActivation({
    onSuccess: () => {
      toast({ title: platformCopy.tenants.detail.adminActivation.resendSuccess, variant: "success" });
      setActiveTab("activacion");
    },
    onError: (err) => {
      toast({
        title: platformCopy.tenants.detail.adminActivation.resendError,
        description: mapBackendError(err).message,
        variant: "error",
      });
    },
  });

  const openRegisterPayment = useCallback(() => {
    setActiveTab("cobranza");
    setPaymentOpen(true);
  }, [setActiveTab]);

  const openStatusDialog = (status: PlatformTenantStatusType) => {
    setTargetStatus(status);
    setStatusDialogOpen(true);
  };

  const queryState = resolveDetailQueryErrorState({
    missingId: !tenantId,
    isError,
    error,
    hasData: Boolean(tenant),
  });
  const isNotFound = !isLoading && !tenant && (queryState === "notFound" || queryState === "forbidden");
  const isLoadError =
    !isLoading &&
    !tenant &&
    (queryState === "serverError" || queryState === "unknownError" || queryState === "missingId");

  if (isLoadError || isNotFound) {
    return (
      <div className="space-y-3" data-testid="platform-subscription-page">
        <Link to="/platform/tenants" className="ops-type-caption ops-text-accent">
          ← {opsFichasCopy.account.back}
        </Link>
        <OpsEmptyState
          variant={isNotFound ? "empty" : "error"}
          title={isNotFound ? opsCopy.hub.notFound : opsCopy.hub.loadError.title}
          description={isNotFound ? undefined : opsCopy.hub.loadError.description}
          action={
            !isNotFound ? (
              <OpsButton variant="ghost" size="sm" onClick={() => void refetch()}>
                {opsCopy.hub.loadError.retry}
              </OpsButton>
            ) : undefined
          }
        />
      </div>
    );
  }
  if (isLoading || !tenant) {
    return (
      <div data-testid="platform-subscription-page">
        <OpsEmptyState variant="loading" title="Cargando…" panel />
      </div>
    );
  }

  const productCode = tenant.productCode ?? "tlamx";
  const product = products.find((p) => p.code === productCode) ?? {
    code: productCode,
    name: productCode,
    monogram: productCode.slice(0, 2),
    usageUnits: [],
  };
  const account = tenant.account ?? null;
  const ownerName = account?.displayName ?? tenant.name;
  const isActive = tenant.status === PlatformTenantStatus.ACTIVE;
  const isSuspended = tenant.status === PlatformTenantStatus.SUSPENDED;
  const health = tenant.health ?? emptyPlatformTenantHealth();
  const r = copy.risk;

  return (
    <div data-testid="platform-subscription-page" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Link
            to={account ? `/platform/accounts/${account.id}` : "/platform/tenants"}
            className="ops-type-caption ops-text-muted"
          >
            ← {account?.displayName ?? opsFichasCopy.account.back}
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <OpsProductChip name={product.name} monogram={product.monogram} />
            <h1 className="ops-type-h2 ops-text m-0">
              {copy.titlePrefix} {ownerName}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <OpsPlanSeal name={tenant.planName ?? subscription?.planName ?? tenant.planCode} />
            <OpsLifecycleSeal tone={lifecycleStageSealTone(tenant.lifecycleStage)}>
              {getLifecycleStageLabel(tenant.lifecycleStage)}
            </OpsLifecycleSeal>
            <OpsBadge tone={accessStatusTone(tenant.status)}>
              {isActive ? copy.accessActive : PLATFORM_TENANT_STATUS_LABELS[tenant.status] ?? tenant.status}
            </OpsBadge>
            <span className="ops-font-mono ops-type-caption ops-text-muted">
              {copy.meta(tenant.subdomain, tenant.id.slice(0, 8), formatDate(tenant.createdAt))}
            </span>
          </div>
        </div>
        {canMutate ? (
          <div className="relative flex flex-wrap gap-2">
            {primaryKind === "resend_activation" ? (
              <OpsButton
                variant="primary"
                disabled={resendMutation.isPending}
                onClick={() => resendMutation.mutate({ id: tenant.id })}
              >
                {opsCopy.hub.primary.resendActivation}
              </OpsButton>
            ) : null}
            {primaryKind === "continue_onboarding" ? (
              <OpsButton variant="primary" asChild>
                <Link to="/platform/tenants/new">{opsCopy.hub.primary.continueOnboarding}</Link>
              </OpsButton>
            ) : null}
            {primaryKind === "register_payment" ? (
              <OpsButton variant="primary" onClick={openRegisterPayment}>
                {opsCopy.hub.primary.registerPayment}
              </OpsButton>
            ) : null}
            {primaryKind === "reactivate" ? (
              <OpsButton variant="primary" onClick={() => openStatusDialog(PlatformTenantStatus.ACTIVE)}>
                {opsCopy.hub.primary.reactivate}
              </OpsButton>
            ) : null}
            <OpsButton
              variant="outline"
              onClick={() => {
                setPreviewPlanCode(null);
                setChangePlanOpen(true);
              }}
            >
              {opsCopy.hub.primary.changePlan}
            </OpsButton>
            <OpsButton
              variant="ghost"
              aria-expanded={overflowOpen}
              aria-haspopup="menu"
              onClick={() => setOverflowOpen((v) => !v)}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden />
              {opsCopy.hub.overflow.more}
            </OpsButton>
            {overflowOpen ? (
              <div
                role="menu"
                className="ops-rounded ops-hairline ops-bg-elevated absolute right-0 top-full z-20 mt-1 min-w-[12rem] py-1 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="ops-menu-item"
                  onClick={() => {
                    setOverflowOpen(false);
                    setPreviewModuleCode(null);
                    setAttachOpen(true);
                  }}
                >
                  {opsCopy.hub.overflow.attachAddon}
                </button>
                {primaryKind !== "resend_activation" ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="ops-menu-item"
                    onClick={() => {
                      setOverflowOpen(false);
                      resendMutation.mutate({ id: tenant.id });
                    }}
                  >
                    {opsCopy.hub.overflow.resend}
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  className="ops-menu-item"
                  onClick={() => {
                    setOverflowOpen(false);
                    setRotateOpen(true);
                  }}
                >
                  {opsCopy.hub.overflow.rotate}
                </button>
                {isActive ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="ops-menu-item"
                    onClick={() => {
                      setOverflowOpen(false);
                      openStatusDialog(PlatformTenantStatus.SUSPENDED);
                    }}
                  >
                    {opsCopy.hub.overflow.suspend}
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  className="ops-menu-item"
                  onClick={() => {
                    setOverflowOpen(false);
                    setManageOpen(true);
                  }}
                >
                  {platformCopy.tenants.detail.actions.manageSubscription}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {!canMutate ? <OpsAlert tone="notice">{opsCopy.tenants.readOnly}</OpsAlert> : null}

      <div className="ops-border flex flex-wrap border-b" role="tablist" aria-label={copy.tabsAria}>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            className="ops-tab inline-flex items-center gap-1.5"
            data-active={activeTab === t}
            aria-selected={activeTab === t}
            onClick={() => setActiveTab(t)}
          >
            {t === "config" ? (
              <>
                <span className="ops-font-mono ops-text-muted" aria-hidden>
                  {product.monogram}
                </span>
                {copy.tabs.config(product.name)}
              </>
            ) : (
              copy.tabs[t]
            )}
          </button>
        ))}
      </div>

      {activeTab === "plan" ? (
        <div className="space-y-3">
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <OpsTenantSubscriptionPanel tenantId={tenant.id} />
            <OpsTenantUsagePanel tenantId={tenant.id} planName={tenant.planName} canExport={canMutate} />
          </div>
          <OpsTenantModulesPanel
            tenantId={tenant.id}
            canMutate={canMutate}
            onAddAddon={() => {
              setPreviewModuleCode(null);
              setAttachOpen(true);
            }}
          />
          <OpsTenantHealthPanel health={health} />
          {canMutate ? (
            <OpsPanel data-testid="ops-subscription-risk-actions">
              <div className="border-b ops-border px-3.5 py-3">
                <h2 className="ops-type-h3 ops-text m-0">{r.title}</h2>
                <p className="ops-type-caption ops-text-muted m-0 mt-0.5">{r.description(product.name)}</p>
              </div>
              <ul className="m-0 list-none p-0">
                <li className="ops-audit-line items-center">
                  <span className="ops-type-caption ops-text flex-1">
                    <b className="font-semibold">{r.rotateTitle}</b>
                    <br />
                    <span className="ops-text-muted">{r.rotateBody(tenant.subdomain)}</span>
                  </span>
                  <OpsButton variant="outline" size="sm" onClick={() => setRotateOpen(true)}>
                    {r.rotate}
                  </OpsButton>
                </li>
                <li className="ops-audit-line items-center">
                  <span className="ops-type-caption ops-text flex-1">
                    <b className="font-semibold">
                      {isSuspended ? r.reactivateTitle(product.name) : r.suspendTitle(product.name)}
                    </b>
                    <br />
                    <span className="ops-text-muted">{isSuspended ? r.reactivateBody : r.suspendBody}</span>
                  </span>
                  {isSuspended ? (
                    <OpsButton variant="outline" size="sm" onClick={() => openStatusDialog(PlatformTenantStatus.ACTIVE)}>
                      {r.reactivate}
                    </OpsButton>
                  ) : isActive ? (
                    <OpsButton
                      variant="outline"
                      size="sm"
                      onClick={() => openStatusDialog(PlatformTenantStatus.SUSPENDED)}
                    >
                      {/* Artboard: texto en rojo; el botón sigue siendo outline (no es la acción primaria). */}
                      <span className="ops-text-danger">{r.suspend}</span>
                    </OpsButton>
                  ) : null}
                </li>
              </ul>
            </OpsPanel>
          ) : null}
        </div>
      ) : null}
      {activeTab === "activacion" ? (
        <OpsTenantActivationPanel tenantId={tenant.id} activation={tenant.adminActivation} canMutate={canMutate} />
      ) : null}
      {activeTab === "cobranza" ? (
        <OpsTenantSaasArPanel
          tenantId={tenant.id}
          accountId={account?.id ?? null}
          canMutate={canMutate}
        />
      ) : null}
      {activeTab === "config" ? <OpsTenantFiscalPolicyPanel tenantId={tenant.id} /> : null}
      {activeTab === "auditoria" ? <OpsTenantActivityPanel tenantId={tenant.id} /> : null}

      <OpsManageSubscriptionSheet open={manageOpen} onOpenChange={setManageOpen} tenant={tenant} />
      <OpsRotateAdminCredentialsDialog open={rotateOpen} onOpenChange={setRotateOpen} tenantId={tenant.id} />
      <OpsSuspendTenantDialog
        open={statusDialogOpen}
        onOpenChange={(open) => {
          setStatusDialogOpen(open);
          if (!open) setTargetStatus(null);
        }}
        tenant={tenant}
        targetStatus={targetStatus}
        urgePayment={
          targetStatus === PlatformTenantStatus.ACTIVE && (subscriptionStatus === "past_due" || hasOpenInvoices)
        }
        onRegisterPayment={openRegisterPayment}
        depositRejectedOn={suspendAccount.data?.cardPauses?.lastRejectedOn}
      />
      {/* F3: hoja por cuenta con los cobros de esta suscripción preseleccionados. */}
      <OpsRegisterPaymentSheet
        accountId={tenant.account?.id ?? null}
        accountLabel={tenant.account?.displayName ?? ownerName}
        tenantId={tenant.id}
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
      />
      <OpsChangePlanSheet
        tenant={tenant}
        open={changePlanOpen}
        onOpenChange={setChangePlanOpen}
        initialPlanCode={previewPlanCode}
      />
      <OpsAttachAddonSheet
        tenant={tenant}
        open={attachOpen}
        onOpenChange={setAttachOpen}
        initialModuleCode={previewModuleCode}
        onAttached={() => setActiveTab("plan")}
      />
    </div>
  );
}
