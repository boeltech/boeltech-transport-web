import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatDate } from "@shared/utils/dateUtils";
import {
  PLATFORM_TENANT_STATUS_LABELS,
  PlatformTenantStatus,
  isPlatformOwner,
  type PlatformLifecycleStageType,
  type PlatformTenantStatusType,
} from "../../domain/entities";
import {
  PLATFORM_ACCOUNT_VIEWS,
  type PlatformAccountListItem,
  type PlatformAccountView,
} from "../../domain/accounts";
import { usePlatformModules } from "../../application/hooks/usePlatformBilling";
import {
  usePlatformAccountCounts,
  usePlatformAccounts,
} from "../../application/hooks/usePlatformAccounts";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { getLifecycleStageLabel } from "../config/platformLifecycleConfig";
import { getAuditActionLabel } from "../utils/platformAuditFormatters";
import { formatBillingPriceCents } from "../utils/platformBillingFormatters";
import { TENANTS_MODULE_FILTER_PARAM } from "./formatActiveModulesCell";
import { useOpsUrlFilterParams } from "./hooks/useOpsUrlFilterParams";
import { opsAccountsCopy as copy } from "./opsAccountsCopy";
import { opsCopy } from "./opsCopy";
import { lifecycleStageSealTone } from "./opsStatusTones";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OpsProductScopeNotice } from "./OpsProductScopeSelect";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { OpsBadge } from "./ui/OpsBadge";
import { OpsButton } from "./ui/OpsButton";
import { OpsInput } from "./ui/OpsInput";
import { OpsLifecycleSeal } from "./ui/OpsLifecycleSeal";
import { OpsPlanSeal } from "./ui/OpsPlanSeal";
import { OpsProductChip } from "./ui/OpsProductChip";
import {
  OpsSelect,
  OpsSelectContent,
  OpsSelectItem,
  OpsSelectTrigger,
  OpsSelectValue,
} from "./ui/OpsSelect";
import {
  OpsTable,
  OpsTableBody,
  OpsTableCell,
  OpsTableHead,
  OpsTableHeader,
  OpsTablePrimary,
  OpsTableRow,
  OpsTableStatus,
} from "./ui/OpsTable";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsFilterChip } from "./patterns/OpsFilterChip";
import { OpsListFilterBar } from "./patterns/OpsListFilterBar";
import { OpsTableSkeleton } from "./patterns/OpsTableSkeleton";

const ALL = "__all__";
const VIEW_PARAM = "view";
const SEARCH_PARAM = "search";
const STAGE_PARAM = "stage";
const ACCESS_PARAM = "access";
const PAGE_PARAM = "page";
const PAGE_SIZE = 20;

/** Etapas filtrables (ADR-0097; `prospect` no se deriva). */
const STAGE_OPTIONS: PlatformLifecycleStageType[] = [
  "provisioning",
  "trialing",
  "onboarding",
  "active",
  "at_risk",
  "suspended",
  "churned",
  "archived",
] as PlatformLifecycleStageType[];

function isView(value: string | null): value is PlatformAccountView {
  return !!value && (PLATFORM_ACCOUNT_VIEWS as readonly string[]).includes(value);
}

/**
 * Enlace de la acción sugerida (X7, F-2: lleva a la pantalla donde se hace). Cobros →
 * cartera filtrada; resto → ficha de la suscripción; sin suscripción → ficha de cuenta.
 */
export function accountActionHref(account: PlatformAccountListItem): string {
  const subId = account.suggestedAction.subscriptionId;
  if (account.suggestedAction.code === "view_collections" && subId) {
    return `/platform/billing/ar?status=open&tenant_id=${subId}`;
  }
  if (!subId) return `/platform/accounts/${account.id}`;
  const tab =
    account.suggestedAction.code === "review_activation"
      ? "?tab=activacion"
      : account.suggestedAction.code === "review_suspension"
        ? "?tab=plan"
        : "";
  return `/platform/accounts/${account.id}/subscriptions/${subId}${tab}`;
}

/**
 * Icono de estado de la fila (artboard: columna inicial). Suspensión gana; atención
 * (X2) o indicador secundario (X4) marcan aviso. No cambia la vista «Requieren atención».
 */
export function accountRowStatus(
  account: PlatformAccountListItem,
): "ok" | "warn" | "danger" {
  const seal = account.stage ? lifecycleStageSealTone(account.stage) : "muted";
  if (seal === "danger") return "danger";
  const chargeFailed =
    account.balance.lastAutoChargeStatus === "failed" ||
    account.balance.lastAutoChargeStatus === "requires_action";
  if (account.requiresAttention || seal === "warn" || account.secondaryIndicator || chargeFailed) {
    return "warn";
  }
  return "ok";
}

function trialDaysLeft(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - now) / 86_400_000);
}

/**
 * Lista de Cuentas (PLT-0001 F2 · X1–X8, X14). Una fila por cuenta con
 * `ProductChip` por suscripción; con alcance de producto, columna Plan y addons.
 */
export function OpsAccountsListPage() {
  const navigate = useNavigate();
  const { searchParams, setSearchParams, setParam } = useOpsUrlFilterParams({ replace: true });
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);
  const scopeCtx = useOpsProductScope();
  const scopeProduct = scopeCtx?.scopeProduct ?? null;
  const products = scopeCtx?.products ?? OPS_PRODUCT_FALLBACK;
  const productName = (code: string) =>
    products.find((p) => p.code === code)?.name ?? code;
  const productMonogram = (code: string) =>
    products.find((p) => p.code === code)?.monogram ?? code.slice(0, 2);

  // Referencia fija por montaje para «vence en N días» (sin Date.now() en render).
  const [nowMs] = useState(() => Date.now());

  const viewParam = searchParams.get(VIEW_PARAM);
  const view: PlatformAccountView = isView(viewParam) ? viewParam : "all";
  const search = searchParams.get(SEARCH_PARAM) ?? "";
  const stageFromUrl = searchParams.get(STAGE_PARAM)?.trim() || "";
  const stage = stageFromUrl || ALL;
  const accessFromUrl = searchParams.get(ACCESS_PARAM)?.trim() || "";
  const access = accessFromUrl || ALL;
  const addonFromUrl = searchParams.get(TENANTS_MODULE_FILTER_PARAM)?.trim() || "";
  const addon = addonFromUrl || ALL;
  const page = Math.max(1, Number(searchParams.get(PAGE_PARAM) || 1));

  const baseFilters = {
    product: scopeProduct?.code,
    search: search.trim() || undefined,
    stage: stage === ALL ? undefined : (stage as PlatformLifecycleStageType),
    accessStatus: access === ALL ? undefined : (access as PlatformTenantStatusType),
    addon: addon === ALL ? undefined : addon,
  };

  const { data, isLoading, isError, refetch } = usePlatformAccounts({
    ...baseFilters,
    view,
    sort: "attention",
    page,
    limit: PAGE_SIZE,
  });
  const { data: counts } = usePlatformAccountCounts(baseFilters);
  const { data: modules = [] } = usePlatformModules();

  const moduleName = useMemo(() => {
    const map = new Map(modules.map((m) => [m.code, m.name]));
    return (code: string) => map.get(code) ?? code;
  }, [modules]);

  const accounts = data?.data ?? [];
  const pagination = data?.pagination;
  const hasToolbarFilters = Boolean(
    baseFilters.search || baseFilters.stage || baseFilters.accessStatus || baseFilters.addon,
  );
  const hasFilter = hasToolbarFilters || view !== "all";
  const isEmptyList = pagination ? pagination.total === 0 : accounts.length === 0;

  const clearToolbarFilters = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(SEARCH_PARAM);
        next.delete(STAGE_PARAM);
        next.delete(ACCESS_PARAM);
        next.delete(TENANTS_MODULE_FILTER_PARAM);
        next.delete(PAGE_PARAM);
        return next;
      },
      { replace: true },
    );
  };

  const accessOptions = Object.values(PlatformTenantStatus).map((value) => ({
    value,
    label: PLATFORM_TENANT_STATUS_LABELS[value] ?? value,
  }));

  const total = pagination?.total ?? accounts.length;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const stageChipLabel =
    stage !== ALL ? getLifecycleStageLabel(stage as PlatformLifecycleStageType) : null;
  const accessChipLabel =
    access !== ALL
      ? (PLATFORM_TENANT_STATUS_LABELS[access as PlatformTenantStatusType] ?? access)
      : null;
  const addonChipLabel =
    addon !== ALL ? (modules.find((m) => m.code === addon)?.name ?? addon) : null;

  return (
    <div data-testid="platform-ops-tenants" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="ops-type-h2 ops-text m-0">{copy.title}</h1>
          <p className="ops-type-body ops-text-muted mt-1 max-w-2xl">
            {scopeProduct ? copy.descriptionScoped(scopeProduct.name) : copy.description}
          </p>
        </div>
        {canMutate ? (
          <OpsButton variant="primary" size="sm" onClick={() => navigate("/platform/tenants/new")}>
            {opsCopy.tenants.create}
          </OpsButton>
        ) : (
          <p className="ops-type-caption ops-text-muted">{opsCopy.tenants.readOnly}</p>
        )}
      </div>

      {scopeProduct && counts ? (
        <OpsProductScopeNotice counts={{ shown: counts.all, total: counts.allProducts }} />
      ) : null}

      <div
        className="flex flex-wrap gap-1.5"
        role="tablist"
        aria-label={copy.viewsAria}
        data-testid="ops-accounts-views"
      >
        {PLATFORM_ACCOUNT_VIEWS.map((v) => (
          <OpsButton
            key={v}
            role="tab"
            aria-selected={v === view}
            variant={v === view ? "solid" : "outline"}
            size="sm"
            data-view={v}
            onClick={() => setParam(VIEW_PARAM, v === "all" ? null : v)}
          >
            {copy.views[v]}
            <span className="ops-font-mono tabular-nums ml-1.5 opacity-85">
              {counts ? counts[v] : "·"}
            </span>
          </OpsButton>
        ))}
      </div>

      <OpsListFilterBar
        role="search"
        aria-label={copy.filters.toolbarAria}
        data-testid="ops-accounts-filters"
        chips={
          hasToolbarFilters ? (
            <>
              {search.trim() ? (
                <OpsFilterChip
                  label={copy.filters.searchChip(search.trim())}
                  clearAriaLabel={copy.filters.clearSearch}
                  onClear={() => setParam(SEARCH_PARAM, null)}
                />
              ) : null}
              {stageChipLabel ? (
                <OpsFilterChip
                  label={copy.filters.stageChip(stageChipLabel)}
                  clearAriaLabel={copy.filters.clearStage}
                  onClear={() => setParam(STAGE_PARAM, null)}
                />
              ) : null}
              {accessChipLabel ? (
                <OpsFilterChip
                  label={copy.filters.accessChip(accessChipLabel)}
                  clearAriaLabel={copy.filters.clearAccess}
                  onClear={() => setParam(ACCESS_PARAM, null)}
                />
              ) : null}
              {addonChipLabel ? (
                <OpsFilterChip
                  label={copy.filters.addonChip(addonChipLabel)}
                  clearAriaLabel={copy.filters.clearAddon}
                  onClear={() => setParam(TENANTS_MODULE_FILTER_PARAM, null)}
                />
              ) : null}
              <OpsButton type="button" variant="ghost" size="sm" onClick={clearToolbarFilters}>
                {copy.filters.clearAll}
              </OpsButton>
            </>
          ) : null
        }
      >
        <div className="min-w-[12rem] flex-1 space-y-1">
          <label className="ops-label" htmlFor="ops-accounts-search">
            Buscar
          </label>
          <OpsInput
            id="ops-accounts-search"
            value={search}
            placeholder={copy.searchPlaceholder}
            onChange={(e) => setParam(SEARCH_PARAM, e.target.value || null)}
          />
        </div>
        <div className="w-[11rem] space-y-1">
          <label className="ops-label" id="ops-accounts-stage-label">
            {copy.filters.stage}
          </label>
          <OpsSelect
            value={stage}
            onValueChange={(v) => setParam(STAGE_PARAM, v === ALL ? null : v)}
          >
            <OpsSelectTrigger
              aria-labelledby="ops-accounts-stage-label"
              data-testid="ops-accounts-stage-filter"
            >
              <OpsSelectValue />
            </OpsSelectTrigger>
            <OpsSelectContent>
              <OpsSelectItem value={ALL}>{copy.filters.allStages}</OpsSelectItem>
              {STAGE_OPTIONS.map((s) => (
                <OpsSelectItem key={s} value={s}>
                  {getLifecycleStageLabel(s)}
                </OpsSelectItem>
              ))}
            </OpsSelectContent>
          </OpsSelect>
        </div>
        <div className="w-[11rem] space-y-1">
          <label className="ops-label" id="ops-accounts-access-label">
            {copy.filters.access}
          </label>
          <OpsSelect
            value={access}
            onValueChange={(v) => setParam(ACCESS_PARAM, v === ALL ? null : v)}
          >
            <OpsSelectTrigger aria-labelledby="ops-accounts-access-label">
              <OpsSelectValue />
            </OpsSelectTrigger>
            <OpsSelectContent>
              <OpsSelectItem value={ALL}>{copy.filters.all}</OpsSelectItem>
              {accessOptions.map((opt) => (
                <OpsSelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </OpsSelectItem>
              ))}
            </OpsSelectContent>
          </OpsSelect>
        </div>
        <div className="w-[12.5rem] space-y-1">
          <label className="ops-label" id="ops-accounts-addon-label">
            {scopeProduct ? copy.filters.addonOfProduct(scopeProduct.name) : copy.filters.addon}
          </label>
          <OpsSelect
            value={addon}
            onValueChange={(v) => setParam(TENANTS_MODULE_FILTER_PARAM, v === ALL ? null : v)}
          >
            <OpsSelectTrigger
              aria-labelledby="ops-accounts-addon-label"
              data-testid="ops-tenants-module-filter"
            >
              <OpsSelectValue />
            </OpsSelectTrigger>
            <OpsSelectContent>
              <OpsSelectItem value={ALL}>{copy.filters.anyAddon}</OpsSelectItem>
              {modules.map((mod) => (
                <OpsSelectItem key={mod.code} value={mod.code}>
                  {mod.name}
                </OpsSelectItem>
              ))}
              {addon !== ALL && !modules.some((m) => m.code === addon) ? (
                <OpsSelectItem value={addon}>{addon}</OpsSelectItem>
              ) : null}
            </OpsSelectContent>
          </OpsSelect>
        </div>
        <OpsButton variant="ghost" size="sm" onClick={() => void refetch()}>
          {copy.refresh}
        </OpsButton>
      </OpsListFilterBar>

      {isError ? (
        <OpsEmptyState
          variant="error"
          title={copy.error}
          action={
            <OpsButton variant="ghost" size="sm" onClick={() => void refetch()}>
              {copy.retry}
            </OpsButton>
          }
        />
      ) : null}

      {isLoading ? <OpsTableSkeleton /> : null}

      {!isLoading && !isError && isEmptyList ? (
        <OpsEmptyState
          title={hasFilter ? copy.emptyFiltered : copy.empty}
          description={hasFilter ? copy.emptyFilteredHint : "Crea una cuenta para empezar."}
          action={
            hasToolbarFilters ? (
              <OpsButton variant="outline" size="sm" onClick={clearToolbarFilters}>
                {copy.emptyFilteredClear}
              </OpsButton>
            ) : undefined
          }
        />
      ) : null}

      {!isLoading && !isError && !isEmptyList ? (
        <OpsTable>
          <OpsTableHeader>
            <OpsTableRow>
              <OpsTableHead className="w-7">
                <span className="sr-only">{copy.columns.status}</span>
              </OpsTableHead>
              <OpsTableHead>{copy.columns.account}</OpsTableHead>
              <OpsTableHead>
                {scopeProduct ? copy.columns.planAndAddons : copy.columns.products}
              </OpsTableHead>
              <OpsTableHead>{copy.columns.stage}</OpsTableHead>
              <OpsTableHead className="text-right whitespace-nowrap">
                {copy.columns.balance}
              </OpsTableHead>
              <OpsTableHead>{copy.columns.lastActivity}</OpsTableHead>
              <OpsTableHead className="w-[150px]">
                <span className="sr-only">{copy.columns.action}</span>
              </OpsTableHead>
            </OpsTableRow>
          </OpsTableHeader>
          <OpsTableBody>
            {accounts.map((account) => {
              const note = account.stageNote;
              const status = accountRowStatus(account);
              // Artboard: Todos → «RFC · cliente desde …»; con alcance → «RFC · subdominio».
              const meta = [
                account.rfc,
                ...(scopeProduct
                  ? account.subscriptions.map((s) => s.subdomain)
                  : account.createdAt
                    ? [copy.since(formatDate(account.createdAt))]
                    : account.subscriptions.map((s) => s.subdomain)),
              ]
                .filter(Boolean)
                .join(" · ");
              const dueInDays = account.balance.nextDueAt
                ? Math.ceil((new Date(account.balance.nextDueAt).getTime() - nowMs) / 86_400_000)
                : null;
              const autoChargeFailed =
                account.balance.lastAutoChargeStatus === "failed" ||
                account.balance.lastAutoChargeStatus === "requires_action";
              const balanceTone =
                account.balance.overdueCents > 0
                  ? "ops-text-danger"
                  : account.balance.openCents > 0 && (autoChargeFailed || (dueInDays != null && dueInDays <= 7))
                    ? "ops-text-warn"
                    : "ops-text";
              return (
                <OpsTableRow
                  key={account.id}
                  data-testid="ops-account-row"
                  data-attention={account.requiresAttention ? "true" : "false"}
                >
                  <OpsTableCell>
                    <OpsTableStatus tone={status} label={copy.rowStatus[status]} />
                  </OpsTableCell>
                  <OpsTableCell>
                    <OpsTablePrimary
                      title={
                        <Link to={`/platform/accounts/${account.id}`} className="ops-ring-accent">
                          {account.displayName}
                        </Link>
                      }
                      meta={meta}
                    />
                  </OpsTableCell>
                  <OpsTableCell>
                    {scopeProduct ? (
                      <div className="flex flex-col gap-1">
                        {account.subscriptions.map((s) => (
                          <div key={s.id} className="flex flex-wrap items-center gap-1.5">
                            <OpsPlanSeal name={s.planName ?? s.planCode} />
                            {s.addons.map((a) => (
                              <OpsBadge key={a.code} tone="default" data-testid="ops-account-addons">
                                {copy.addonUnits(moduleName(a.code), a.units)}
                              </OpsBadge>
                            ))}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {account.subscriptions.map((s) => (
                          <OpsProductChip
                            key={s.id}
                            name={productName(s.productCode)}
                            monogram={productMonogram(s.productCode)}
                          />
                        ))}
                      </div>
                    )}
                  </OpsTableCell>
                  <OpsTableCell>
                    {account.stage ? (
                      <OpsLifecycleSeal tone={lifecycleStageSealTone(account.stage)}>
                        {getLifecycleStageLabel(account.stage)}
                      </OpsLifecycleSeal>
                    ) : (
                      <span className="ops-text-muted">—</span>
                    )}
                    {note ? (
                      <span
                        className="ops-type-caption ops-text-muted mt-0.5 block"
                        data-testid="ops-account-stage-note"
                      >
                        {copy.stageNote(
                          scopeProduct ? null : productName(note.productCode),
                          copy.stageReasons[note.reasonCode] ?? note.reasonCode,
                          trialDaysLeft(note.trialEndsAt),
                        )}
                      </span>
                    ) : null}
                    {account.secondaryIndicator ? (
                      <OpsBadge
                        className="mt-1"
                        tone={account.secondaryIndicator.tone}
                        data-testid="ops-account-indicator"
                        data-axis={account.secondaryIndicator.axis}
                      >
                        {copy.indicator(account.secondaryIndicator)}
                      </OpsBadge>
                    ) : null}
                  </OpsTableCell>
                  <OpsTableCell className="text-right">
                    <span
                      className={`ops-font-mono tabular-nums ${balanceTone}`}
                      data-testid="ops-account-balance"
                      data-overdue={account.balance.overdueCents > 0 ? "true" : "false"}
                    >
                      {formatBillingPriceCents(account.balance.openCents)}
                    </span>
                    {account.balance.overdueCents > 0 ? (
                      <span className="ops-type-caption ops-text-danger block">
                        {copy.balanceOverdue(account.balance.maxDaysOverdue)}
                      </span>
                    ) : account.balance.openCents > 0 && autoChargeFailed ? (
                      <span className={`ops-type-caption block ${balanceTone}`} data-testid="ops-account-balance-note">
                        {copy.autoChargeFailed}
                      </span>
                    ) : account.balance.openCents > 0 && dueInDays != null ? (
                      <span className={`ops-type-caption block ${balanceTone}`} data-testid="ops-account-balance-note">
                        {copy.balanceDueIn(dueInDays)}
                      </span>
                    ) : null}
                  </OpsTableCell>
                  <OpsTableCell>
                    {account.lastActivity ? (
                      <>
                        <span className="ops-type-caption ops-text block">
                          {getAuditActionLabel(account.lastActivity.action)}
                        </span>
                        <span className="ops-font-mono ops-type-caption ops-text-muted tabular-nums block">
                          {formatDate(account.lastActivity.at)}
                        </span>
                      </>
                    ) : (
                      <span className="ops-type-caption ops-text-muted">{copy.activityNone}</span>
                    )}
                  </OpsTableCell>
                  <OpsTableCell className="text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1">
                      {account.suggestedAction.code === "open_account" ? null : (
                        <OpsButton variant="ghost" size="sm" asChild>
                          <Link
                            to={accountActionHref(account)}
                            data-action={account.suggestedAction.code}
                          >
                            {copy.actions[account.suggestedAction.code]}
                          </Link>
                        </OpsButton>
                      )}
                      <OpsButton variant="ghost" size="sm" asChild>
                        <Link
                          to={`/platform/accounts/${account.id}?tab=resumen#facturas-saas`}
                          data-action="saas-invoices"
                        >
                          {copy.saasInvoices}
                        </Link>
                      </OpsButton>
                    </div>
                  </OpsTableCell>
                </OpsTableRow>
              );
            })}
          </OpsTableBody>
        </OpsTable>
      ) : null}

      {!isLoading && !isError && !isEmptyList ? (
        <div
          className="ops-type-caption ops-text-muted flex flex-wrap items-center justify-between gap-2"
          data-testid="ops-accounts-footer"
        >
          <span>{copy.footer(from, to, total)}</span>
          <div className="flex gap-1.5">
            <OpsButton
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setParam(PAGE_PARAM, String(Math.max(1, page - 1)))}
            >
              {opsCopy.tenants.prev}
            </OpsButton>
            <OpsButton
              variant="outline"
              size="sm"
              disabled={!pagination || page >= pagination.totalPages}
              onClick={() => setParam(PAGE_PARAM, String(page + 1))}
            >
              {opsCopy.tenants.next}
            </OpsButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}
