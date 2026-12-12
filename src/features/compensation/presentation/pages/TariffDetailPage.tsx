import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Pencil, Eye, Users } from "lucide-react";
import { DetailPageShell } from "@shared/ui/page-shells";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import { EmptyState } from "@shared/ui/feedback-states";
import { Skeleton } from "@shared/ui/skeleton";
import { usePermissions } from "@shared/permissions";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import { useOperatorPaymentReadiness } from "@features/settlements/application";
import {
  useCompensationTemplate,
  useTemplateActivity,
  useTemplateAssignments,
  useTemplateVersions,
} from "../../application/hooks";
import {
  COMPENSATION_TEMPLATES_PATH,
  compensationTemplateBuildPath,
  compensationTemplateFichaPath,
} from "../../application/compensationRoutes";
import type { CompensationTemplate, CompensationTemplateEvent } from "../../domain/entities";
import { CompensationTemplateActions } from "../components/CompensationTemplateActions";
import { TemplateOperatorsPanel } from "../components/TemplateOperatorsPanel";
import { ChangeTariffSheet } from "../components/tariff-change/ChangeTariffSheet";
import { CompensationTemplateDisplayStatusBadge } from "../config/compensationStatusConfig";
import { tariffCopy } from "../copy/tariffCopy";
import { buildPaysHowProse } from "../utils/buildPaysHowProse";
import { formatTemplateActivityPhrase } from "../utils/formatTemplateActivityPhrase";
import { getAssignmentDisplayStatus } from "../utils/getAssignmentDisplayStatus";
import {
  getTemplateDisplayStatus,
  getTemplateDisplayStatusLabel,
  pickActiveTemplateVersion,
} from "../utils/getTemplateDisplayStatus";
import { formatTariffDay } from "../utils/tariffDates";
import { TEMPLATE_OPERATORS_PAGE_SIZE } from "../hooks/useFocusedTemplateAssignment";

const copy = tariffCopy.detail;

const STATUS_TONE = {
  active: "success",
  draft: "info",
  superseded: "neutral",
  deactivated: "neutral",
  inactive_unknown: "neutral",
} as const;

type SheetMode =
  | { kind: "assign" }
  | { kind: "change"; operators: { employeeId: string; fullName: string | null }[] }
  | {
      kind: "pass";
      operators: { employeeId: string; fullName: string | null }[];
      destinationId: string;
      excludeId: string;
    };

/**
 * Ficha de la tarifa (TEC-B F5 · Tar-Ficha): qué paga, quién la usa, versiones y actividad.
 */
export function TariffDetailPage({ templateId }: { templateId: string }) {
  const { hasPermission } = usePermissions();
  const canUpdate = hasPermission("settlements", "update");
  const templateQuery = useCompensationTemplate(templateId);
  const template = templateQuery.data;
  const [sheet, setSheet] = useState<SheetMode | null>(null);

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
          subtitle: template
            ? copy.headerSubtitle(
                template.version,
                template.activeAssignmentsCount,
                template.settlementsCount,
              )
            : undefined,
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
              onAssign={() => setSheet({ kind: "assign" })}
              onMigrateOperators={(operators, destinationId, excludeId) =>
                setSheet({
                  kind: "pass",
                  operators,
                  destinationId,
                  excludeId,
                })
              }
            />
          ) : undefined,
        }}
      >
        {template ? (
          <div className="space-y-6">
            <TariffSupersededBanner
              template={template}
              canUpdate={canUpdate}
              onPass={(operators, destinationId) =>
                setSheet({
                  kind: "pass",
                  operators,
                  destinationId,
                  excludeId: template.id,
                })
              }
            />
            <div className="grid gap-6 lg:grid-cols-2">
              <TariffFormulaCard template={template} />
              <TariffVersionsSection template={template} />
            </div>
            <TariffOperatorsSection
              template={template}
              canUpdate={canUpdate}
              onChangeMany={(operators) => setSheet({ kind: "change", operators })}
            />
            <TariffActivitySection templateId={template.id} />
          </div>
        ) : null}
      </DetailPageShell>

      {template && sheet ? (
        <TariffDetailSheet
          template={template}
          sheet={sheet}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        />
      ) : null}
    </>
  );
}

function TariffHeaderActions({
  template,
  canUpdate,
  onAssign,
  onMigrateOperators,
}: {
  template: CompensationTemplate;
  canUpdate: boolean;
  onAssign: () => void;
  onMigrateOperators: (
    operators: { employeeId: string; fullName: string | null }[],
    destinationId: string,
    excludeId: string,
  ) => void;
}) {
  const editable =
    !template.lockedForEdit && (template.status === "draft" || template.status === "active");
  const showAssign = canUpdate && template.status === "active";
  const versionsQuery = useTemplateVersions(template.id);
  const familyActive = pickActiveTemplateVersion(versionsQuery.data);
  const familyActiveVersion = familyActive
    ? { id: familyActive.id, version: familyActive.version }
    : template.family?.activeVersion ?? null;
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
      <CompensationTemplateActions
        template={template}
        navigateOnVersionCreate
        familyActiveVersion={familyActiveVersion}
        onMigrateOperatorsAfterActivate={onMigrateOperators}
      />
      {showAssign ? (
        <Button size="sm" onClick={onAssign} data-testid="tariff-detail-assign-canonical">
          <Users aria-hidden className="mr-1.5 h-4 w-4" />
          {copy.assign}
        </Button>
      ) : null}
    </div>
  );
}

function TariffFormulaCard({ template }: { template: CompensationTemplate }) {
  const prose = useMemo(() => buildPaysHowProse(template), [template]);
  const rhythm =
    template.paymentPeriod && copy.paysRhythm[template.paymentPeriod]
      ? copy.paysRhythm[template.paymentPeriod]
      : null;
  return (
    <section
      className="rounded-lg border border-border bg-card p-5"
      aria-labelledby="tariff-formula-heading"
      data-testid="tariff-formula"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 id="tariff-formula-heading" className="text-base font-semibold">
            {copy.formula}
          </h2>
          {rhythm ? (
            <span className="text-sm text-muted-foreground" data-testid="tariff-pays-rhythm">
              {rhythm}
            </span>
          ) : null}
        </div>
        <Button type="button" size="sm" variant="link" className="h-auto px-0" asChild>
          <Link to={compensationTemplateBuildPath(template.id)} data-testid="tariff-view-full-config">
            {copy.viewFullConfig}
          </Link>
        </Button>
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

function TariffSupersededBanner({
  template,
  canUpdate,
  onPass,
}: {
  template: CompensationTemplate;
  canUpdate: boolean;
  onPass: (
    operators: { employeeId: string; fullName: string | null }[],
    destinationId: string,
  ) => void;
}) {
  const isSuperseded = getTemplateDisplayStatus(template) === "superseded";
  const versionsQuery = useTemplateVersions(template.id, isSuperseded);
  const active = pickActiveTemplateVersion(versionsQuery.data);
  const { operators } = useTariffCurrentOperators(template.id, isSuperseded && canUpdate);
  if (!isSuperseded || !active || active.id === template.id) return null;
  const count = template.activeAssignmentsCount;
  if (count <= 0) return null;
  const date = template.inactivatedAt ? formatTariffDay(template.inactivatedAt) : null;
  return (
    <div data-testid="tariff-superseded-banner">
      <DetailAlertCard
        severity="info"
        title={copy.supersededBannerTitle(active.version, date)}
        action={
          canUpdate ? (
            <Button
              size="sm"
              onClick={() => onPass(operators, active.id)}
              disabled={operators.length === 0}
              data-testid="tariff-superseded-pass"
            >
              {copy.supersededMigrate(count, active.version)}
            </Button>
          ) : undefined
        }
      >
        <p>{copy.supersededMigrateBody(count, active.version)}</p>
      </DetailAlertCard>
    </div>
  );
}

function TariffOperatorsSection({
  template,
  canUpdate,
  onChangeMany,
}: {
  template: CompensationTemplate;
  canUpdate: boolean;
  onChangeMany: (operators: { employeeId: string; fullName: string | null }[]) => void;
}) {
  const { operators } = useTariffCurrentOperators(template.id, canUpdate);
  return (
    <section
      className="rounded-lg border border-border bg-card p-5"
      aria-labelledby="tariff-operators-heading"
      data-testid="tariff-operators"
    >
      <TemplateOperatorsPanel
        template={template}
        canUpdate={canUpdate}
        variant="detail"
        onChangeMany={
          canUpdate && operators.length > 0
            ? () => onChangeMany(operators)
            : undefined
        }
      />
    </section>
  );
}

function TariffVersionsSection({ template }: { template: CompensationTemplate }) {
  const versionsQuery = useTemplateVersions(template.id);
  const activityQuery = useTemplateActivity(template.id, { pageSize: 50 });
  const versions = versionsQuery.data ?? [];
  if (versionsQuery.isLoading) {
    return (
      <section className="rounded-lg border border-border bg-card p-5" data-testid="tariff-versions">
        <Skeleton className="mb-3 h-5 w-28" />
        <Skeleton className="h-16 w-full" />
      </section>
    );
  }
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
      <ul className="space-y-2">
        {[...versions]
          .sort((a, b) => b.version - a.version)
          .map((version) => {
            const isCurrent = version.id === template.id;
            const status = getTemplateDisplayStatus(version);
            const counts = versionUsageLine(version, status);
            const detail = versionDetailLine(
              version,
              status,
              isCurrent,
              versions,
              activityQuery.data?.data ?? [],
            );
            const href =
              version.status === "draft"
                ? compensationTemplateBuildPath(version.id)
                : compensationTemplateFichaPath(version.id);
            return (
              <li
                key={version.id}
                className={
                  isCurrent
                    ? "flex flex-wrap items-center gap-3 rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-sm"
                    : "flex flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2 text-sm"
                }
                data-testid="tariff-version-row"
              >
                <span className="font-semibold tabular-nums">v{version.version}</span>
                <CompensationTemplateDisplayStatusBadge template={version} />
                {counts ? <span className="text-muted-foreground">{counts}</span> : null}
                <span className="ml-auto flex items-center gap-2">
                  {!isCurrent ? (
                    <Button type="button" size="sm" variant="link" className="h-auto px-0" asChild>
                      <Link to={href}>
                        {version.status === "draft"
                          ? copy.versionsReviewActivate
                          : copy.versionsView}
                      </Link>
                    </Button>
                  ) : null}
                </span>
                {detail ? (
                  <p className="basis-full text-xs text-muted-foreground">{detail}</p>
                ) : null}
              </li>
            );
          })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">{copy.versionsHint}</p>
    </section>
  );
}

function versionUsageLine(
  version: CompensationTemplate,
  status: ReturnType<typeof getTemplateDisplayStatus>,
): string | null {
  const current = version.activeAssignmentsCount;
  const scheduled = version.scheduledAssignmentsCount ?? 0;
  if (status === "superseded" && current > 0) return copy.versionsStillOn(current);
  if (status === "active" || status === "draft") {
    const parts: string[] = [];
    if (current > 0) parts.push(copy.versionsInUse(current));
    if (scheduled > 0) parts.push(copy.versionsScheduled(scheduled));
    return parts.length > 0 ? parts.join(" · ") : null;
  }
  return null;
}

function versionActivatedAt(
  version: CompensationTemplate,
  allVersions: readonly CompensationTemplate[],
): string | null {
  const predecessor = allVersions.find(
    (row) => row.supersededByTemplateId === version.id && row.inactivatedAt,
  );
  return predecessor?.inactivatedAt ?? null;
}

function versionCreatedByLine(
  version: CompensationTemplate,
  events: readonly CompensationTemplateEvent[],
): string | null {
  if (!version.createdAt) return null;
  const date = formatTariffDay(version.createdAt);
  const created = events.find((event) => {
    if (event.action !== "version_created" && event.action !== "created") return false;
    const raw = event.payload.version;
    const n = typeof raw === "number" ? raw : Number(raw);
    return n === version.version;
  });
  if (created) {
    const who = [created.actorFirstName, created.actorLastName].filter(Boolean).join(" ").trim();
    if (who) return copy.versionsCreatedBy(who, date);
  }
  return copy.versionsCreatedOn(date);
}

function versionDetailLine(
  version: CompensationTemplate,
  status: ReturnType<typeof getTemplateDisplayStatus>,
  isCurrent: boolean,
  allVersions: readonly CompensationTemplate[],
  events: readonly CompensationTemplateEvent[],
): string | null {
  const parts: string[] = [];
  if (status === "draft") {
    const created = versionCreatedByLine(version, events);
    if (created) parts.push(created);
  }
  if (status === "active") {
    const since = versionActivatedAt(version, allVersions);
    if (since) parts.push(copy.versionsActiveSince(formatTariffDay(since)));
  }
  if (status === "superseded" && version.inactivatedAt) {
    parts.push(copy.versionsSupersededOn(formatTariffDay(version.inactivatedAt)));
  }
  if (version.settlementsCount !== undefined && version.settlementsCount > 0) {
    parts.push(copy.versionsUsedIn(version.settlementsCount));
  }
  if (status === "superseded") parts.push(copy.versionsStillPays);
  if (isCurrent) parts.push(copy.versionsYouAreHere);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function TariffActivitySection({ templateId }: { templateId: string }) {
  const { data: activity, isLoading } = useTemplateActivity(templateId, { pageSize: 8 });
  const events = activity?.data ?? [];
  const showViewAll = (activity?.pagination.total ?? events.length) > events.length;
  return (
    <section
      className="rounded-lg border border-border bg-card p-5"
      aria-labelledby="tariff-activity-heading"
      data-testid="tariff-activity"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="tariff-activity-heading" className="text-base font-semibold">
          {copy.activity}
        </h2>
        {showViewAll || events.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="link"
            className="h-auto px-0"
            asChild
          >
            <Link
              to={compensationTemplateBuildPath(templateId)}
              data-testid="tariff-activity-view-all"
            >
              {copy.activityViewAll}
            </Link>
          </Button>
        ) : null}
      </div>
      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : !events.length ? (
        <p className="text-sm text-muted-foreground">{copy.activityEmpty}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {events.map((event) => {
            const { dateLabel, phrase } = formatTemplateActivityPhrase(event);
            return (
              <li key={event.id} className="grid grid-cols-[3.5rem_1fr] gap-2 text-sm">
                <span className="text-xs text-muted-foreground">{dateLabel}</span>
                <span>{phrase}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Operadores actuales o programados de esta tarifa, una vez cada uno. */
function useTariffCurrentOperators(
  templateId: string,
  enabled = true,
): {
  operators: { employeeId: string; fullName: string | null }[];
  isLoading: boolean;
} {
  const today = getTodayString();
  const assignmentsQuery = useTemplateAssignments({
    templateId,
    pageSize: TEMPLATE_OPERATORS_PAGE_SIZE,
  });
  const operators = useMemo(() => {
    if (!enabled) return [];
    const seen = new Set<string>();
    const list: { employeeId: string; fullName: string | null }[] = [];
    for (const row of assignmentsQuery.data?.data ?? []) {
      const status = getAssignmentDisplayStatus(row, today);
      if (status !== "current" && status !== "scheduled") continue;
      if (seen.has(row.employeeId)) continue;
      seen.add(row.employeeId);
      list.push({ employeeId: row.employeeId, fullName: row.employeeFullName ?? null });
    }
    return list;
  }, [assignmentsQuery.data, enabled, today]);
  return { operators, isLoading: assignmentsQuery.isLoading };
}

function TariffDetailSheet({
  template,
  sheet,
  onOpenChange,
}: {
  template: CompensationTemplate;
  sheet: SheetMode;
  onOpenChange: (open: boolean) => void;
}) {
  const noTemplateQuery = useOperatorPaymentReadiness({
    attention: "all",
    status: "no_template",
    page: 1,
    pageSize: 50,
    enabled: sheet.kind === "assign",
  });

  if (sheet.kind === "assign") {
    if (noTemplateQuery.isLoading) return null;
    const operators = (noTemplateQuery.data?.data ?? []).map((row) => ({
      employeeId: row.employeeId,
      fullName: row.fullName,
    }));
    if (operators.length === 0) {
      return (
        <ChangeTariffSheet
          open
          onOpenChange={onOpenChange}
          operators={[]}
          initialTemplateId={template.id}
          mode="assign"
        />
      );
    }
    return (
      <ChangeTariffSheet
        open
        onOpenChange={onOpenChange}
        operators={operators}
        initialTemplateId={template.id}
        mode="assign"
      />
    );
  }

  if (sheet.kind === "pass") {
    return (
      <ChangeTariffSheet
        open
        onOpenChange={onOpenChange}
        operators={sheet.operators}
        excludeTemplateId={sheet.excludeId}
        initialTemplateId={sheet.destinationId}
        mode="change"
      />
    );
  }

  return (
    <ChangeTariffSheet
      open
      onOpenChange={onOpenChange}
      operators={sheet.operators}
      excludeTemplateId={template.id}
      mode="change"
    />
  );
}
