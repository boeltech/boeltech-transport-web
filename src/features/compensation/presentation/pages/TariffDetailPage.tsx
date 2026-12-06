import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRightLeft, Pencil, Eye, Users } from "lucide-react";
import { DetailPageShell } from "@shared/ui/page-shells";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { usePermissions } from "@shared/permissions";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useCompensationTemplate,
  useTemplateAssignments,
  useTemplateVersions,
} from "../../application/hooks";
import {
  COMPENSATION_TEMPLATES_PATH,
  compensationTemplateBuildPath,
  compensationTemplateFichaPath,
} from "../../application/compensationRoutes";
import type { CompensationTemplate } from "../../domain/entities";
import { CompensationTemplateActions } from "../components/CompensationTemplateActions";
import { TemplateOperatorsPanel } from "../components/TemplateOperatorsPanel";
import { ChangeTariffSheet } from "../components/tariff-change/ChangeTariffSheet";
import {
  TariffOperatorsTimeline,
  type TariffTimelineOperator,
} from "../components/tariff-change/TariffOperatorsTimeline";
import { tariffCopy } from "../copy/tariffCopy";
import { buildPaysHowProse } from "../utils/buildPaysHowProse";
import { getAssignmentDisplayStatus } from "../utils/getAssignmentDisplayStatus";
import {
  getTemplateDisplayStatus,
  getTemplateDisplayStatusLabel,
} from "../utils/getTemplateDisplayStatus";
import { TEMPLATE_OPERATORS_PAGE_SIZE } from "../hooks/useFocusedTemplateAssignment";

const copy = tariffCopy.detail;

const STATUS_TONE = {
  active: "success",
  draft: "info",
  superseded: "neutral",
  deactivated: "neutral",
  inactive_unknown: "neutral",
} as const;

/**
 * Ficha de la tarifa (addendum ADR-0085 F8, PRD D11 · CA-9): qué paga, quién la usa y
 * sus versiones; desde aquí se edita, se asigna o se desactiva.
 */
export function TariffDetailPage({ templateId }: { templateId: string }) {
  const { hasPermission } = usePermissions();
  const canUpdate = hasPermission("settlements", "update");
  const templateQuery = useCompensationTemplate(templateId);
  const template = templateQuery.data;
  const [batchOpen, setBatchOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);

  const crumbs = [
    { label: copy.breadcrumbRoot, to: "/finance/operator-payments" },
    { label: copy.breadcrumbTariffs, to: COMPENSATION_TEMPLATES_PATH },
    { label: template?.name ?? "…" },
  ];

  if (templateQuery.isError) {
    return (
      <DetailPageShell isLoading={false} header={{ title: copy.breadcrumbTariffs, crumbs }}>
        <EmptyState
          icon={<AlertTriangle aria-hidden className="h-6 w-6" />}
          title={copy.loadError}
          description={getErrorMessage(templateQuery.error)}
          cta={{ label: copy.retry, onClick: () => void templateQuery.refetch(), variant: "outline" }}
        />
      </DetailPageShell>
    );
  }

  return (
    <>
      <DetailPageShell
        isLoading={templateQuery.isLoading || !template}
        header={{
          title: template?.name ?? "",
          subtitle: template ? copy.version(template.version) : undefined,
          statusBadge: template ? (
            <Badge variant={STATUS_TONE[getTemplateDisplayStatus(template)]} tone="soft">
              {getTemplateDisplayStatusLabel(template)}
            </Badge>
          ) : undefined,
          crumbs,
          actions: template ? (
            <TariffHeaderActions
              template={template}
              canUpdate={canUpdate}
              onAssign={() => setBatchOpen(true)}
            />
          ) : undefined,
        }}
      >
        {template ? (
          <div className="space-y-6">
            <TariffFormulaCard template={template} />
            <TariffOperatorsSection
              template={template}
              canUpdate={canUpdate}
              batchOpen={batchOpen}
              onBatchOpenChange={setBatchOpen}
              onChangeTariff={() => setChangeOpen(true)}
            />
            <TariffVersionsSection template={template} />
          </div>
        ) : null}
      </DetailPageShell>

      {template && changeOpen ? (
        <TariffChangeForOperators
          template={template}
          open={changeOpen}
          onOpenChange={setChangeOpen}
        />
      ) : null}
    </>
  );
}

function TariffHeaderActions({
  template,
  canUpdate,
  onAssign,
}: {
  template: CompensationTemplate;
  canUpdate: boolean;
  onAssign: () => void;
}) {
  const editable =
    !template.lockedForEdit && (template.status === "draft" || template.status === "active");
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="tariff-detail-actions">
      {canUpdate ? (
        <Button variant="outline" size="sm" asChild>
          <Link to={compensationTemplateBuildPath(template.id)}>
            {editable ? (
              <Pencil aria-hidden className="mr-1.5 h-4 w-4" />
            ) : (
              <Eye aria-hidden className="mr-1.5 h-4 w-4" />
            )}
            {editable ? copy.edit : copy.view}
          </Link>
        </Button>
      ) : null}
      {/* Borrador: «Activar» y el menú salen de las acciones de la tarifa. */}
      <CompensationTemplateActions template={template} navigateOnVersionCreate />
      {canUpdate && template.status === "active" ? (
        <Button size="sm" onClick={onAssign}>
          <Users aria-hidden className="mr-1.5 h-4 w-4" />
          {copy.assign}
        </Button>
      ) : null}
    </div>
  );
}

function TariffFormulaCard({ template }: { template: CompensationTemplate }) {
  const prose = useMemo(() => buildPaysHowProse(template), [template]);
  const usage = tariffCopy.usage;
  const using = template.activeAssignmentsCount;
  return (
    <section
      className="rounded-lg border border-border bg-card p-5"
      aria-labelledby="tariff-formula-heading"
      data-testid="tariff-formula"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tariff-formula-heading" className="text-base font-semibold">
          {copy.formula}
        </h2>
        <p className="text-sm text-muted-foreground">
          {[
            using > 0 ? usage.usedBy(using) : usage.noOperators,
            template.settlementsCount !== undefined
              ? template.settlementsCount > 0
                ? usage.usedInPayments(template.settlementsCount)
                : usage.notUsed
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <ul className="mt-3 space-y-1.5 text-sm leading-6">
        {prose.map((line) => (
          <li key={line} className="list-inside list-disc">
            {line}
          </li>
        ))}
      </ul>
    </section>
  );
}

function TariffOperatorsSection({
  template,
  canUpdate,
  batchOpen,
  onBatchOpenChange,
  onChangeTariff,
}: {
  template: CompensationTemplate;
  canUpdate: boolean;
  batchOpen: boolean;
  onBatchOpenChange: (open: boolean) => void;
  onChangeTariff: () => void;
}) {
  const hasOperators = template.activeAssignmentsCount + (template.scheduledAssignmentsCount ?? 0) > 0;
  const { operators } = useTariffOperators(template.id);
  return (
    <section
      className="rounded-lg border border-border bg-card p-5"
      aria-labelledby="tariff-operators-heading"
      data-testid="tariff-operators"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="tariff-operators-heading" className="text-base font-semibold">
          {copy.operators}
        </h2>
        {canUpdate && hasOperators ? (
          <Button variant="outline" size="sm" onClick={onChangeTariff}>
            <ArrowRightLeft aria-hidden className="mr-1.5 h-4 w-4" />
            {copy.changeTariff}
          </Button>
        ) : null}
      </div>
      <TariffOperatorsTimeline operators={operators} templateId={template.id} />
      <TemplateOperatorsPanel
        template={template}
        canUpdate={false}
        batchOpen={batchOpen}
        onBatchOpenChange={onBatchOpenChange}
      />
    </section>
  );
}

function TariffVersionsSection({ template }: { template: CompensationTemplate }) {
  const versionsQuery = useTemplateVersions(template.id);
  const versions = versionsQuery.data ?? [];
  if (versions.length <= 1) return null;
  return (
    <section
      className="rounded-lg border border-border bg-card p-5"
      aria-labelledby="tariff-versions-heading"
      data-testid="tariff-versions"
    >
      <h2 id="tariff-versions-heading" className="mb-3 text-base font-semibold">
        {copy.versions}
      </h2>
      <ul className="divide-y divide-border">
        {[...versions]
          .sort((a, b) => b.version - a.version)
          .map((version) => (
            <li key={version.id} className="flex items-center gap-3 py-2 text-sm">
              {version.id === template.id ? (
                <span className="font-medium">{copy.version(version.version)}</span>
              ) : (
                <Link
                  to={compensationTemplateFichaPath(version.id)}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {copy.version(version.version)}
                </Link>
              )}
              <Badge variant={STATUS_TONE[getTemplateDisplayStatus(version)]} tone="soft">
                {getTemplateDisplayStatusLabel(version)}
              </Badge>
              <span className="ml-auto text-muted-foreground">
                {tariffCopy.usage.usedBy(version.activeAssignmentsCount)}
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}

/** Operadores vigentes o programados de esta tarifa, una vez cada uno. */
function useTariffOperators(templateId: string): {
  operators: TariffTimelineOperator[];
  isLoading: boolean;
} {
  const today = getTodayString();
  const assignmentsQuery = useTemplateAssignments({
    templateId,
    pageSize: TEMPLATE_OPERATORS_PAGE_SIZE,
  });
  const operators = useMemo(() => {
    const seen = new Set<string>();
    const list: TariffTimelineOperator[] = [];
    for (const row of assignmentsQuery.data?.data ?? []) {
      const status = getAssignmentDisplayStatus(row, today);
      if (status !== "current" && status !== "scheduled") continue;
      if (seen.has(row.employeeId)) continue;
      seen.add(row.employeeId);
      list.push({ employeeId: row.employeeId, fullName: row.employeeFullName ?? null });
    }
    return list;
  }, [assignmentsQuery.data, today]);
  return { operators, isLoading: assignmentsQuery.isLoading };
}

/** «Cambiar de tarifa» para los operadores de esta tarifa. */
function TariffChangeForOperators({
  template,
  open,
  onOpenChange,
}: {
  template: CompensationTemplate;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { operators, isLoading } = useTariffOperators(template.id);
  if (isLoading) return null;
  return (
    <ChangeTariffSheet
      open={open}
      onOpenChange={onOpenChange}
      operators={operators}
      excludeTemplateId={template.id}
    />
  );
}
