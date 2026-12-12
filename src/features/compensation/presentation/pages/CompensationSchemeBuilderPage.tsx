import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useWatch } from "react-hook-form";
import { AlertCircle, FileStack, History, Users } from "lucide-react";
import {
  BuilderPageShell,
  type BuilderFooterAction,
  type BuilderSection,
} from "@shared/ui/page-shells/BuilderPageShell";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { LoadingPageState, NotFoundState } from "@shared/ui/feedback-states";
import { UnsavedChangesDialog } from "@shared/ui/form";
import { usePermissions } from "@shared/permissions";
import { useToast, useUnsavedChangesGuard } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  COMPENSATION_TEMPLATES_PATH,
  compensationTemplateBuildPath,
  compensationTemplateFichaPath,
  compensationTemplateOperatorsPath,
} from "../../application/compensationRoutes";
import {
  useActivateCompensationTemplate,
  useCompensationTemplate,
  useCreateCompensationTemplateVersion,
  useTemplateAssignments,
  useTemplateVersions,
} from "../../application/hooks";
import { useCompensationTemplateForm } from "../hooks/useCompensationTemplateForm";
import { compensationCopy } from "../copy/compensationCopy";
import { tariffCopy } from "../copy/tariffCopy";
import type { CompensationTemplateFormData } from "../validation/compensationSchemas";
import {
  getTemplateSectionStatuses,
  isTemplateActivatableClient,
} from "../utils/getTemplateCompleteness";
import { getCompensationLifecycleErrorMessage } from "../utils/compensationLifecycleErrors";
import type { BuilderSectionId } from "../utils/templateCompositionTypes";
import {
  getTemplateDisplayStatus,
  getTemplateDisplayStatusLabel,
  isTemplateLockedBySupersede,
  pickActiveTemplateVersion,
} from "../utils/getTemplateDisplayStatus";
import { CompensationTemplateDisplayStatusBadge } from "../config/compensationStatusConfig";
import { buildFormulaTerms } from "../utils/buildFormulaTerms";
import { diffTemplateVersions } from "../utils/diffTemplateVersions";
import { getAssignmentDisplayStatus } from "../utils/getAssignmentDisplayStatus";
import {
  computeWeekTotalFormatted,
  BuilderPaysHowInspector,
} from "../components/BuilderPaysHowInspector";
import { BuilderIdentitySection } from "../components/BuilderIdentitySection";
import { BuilderTripLadderSection } from "../components/BuilderTripLadderSection";
import { BuilderFixedAllowancesSection } from "../components/BuilderFixedAllowancesSection";
import { BuilderDeductionsOnlySection } from "../components/BuilderDeductionsOnlySection";
import { ActivateTariffDialog } from "../components/tariff-change/ActivateTariffDialog";
import { ChangeTariffSheet } from "../components/tariff-change/ChangeTariffSheet";
import { BuilderTryOperatorSheet } from "../components/BuilderTryOperatorSheet";
import { TEMPLATE_OPERATORS_PAGE_SIZE } from "../hooks/useFocusedTemplateAssignment";

const copy = compensationCopy.builder;
const actionsCopy = compensationCopy.templateActions;

const SECTION_IDS: BuilderSectionId[] = ["trips", "allowances", "deductions"];

export function CompensationSchemeBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { hasPermission, role } = usePermissions();
  const canUpdate = hasPermission("settlements", "update");
  // F5 R3: Activar tarifa solo admin|manager (lockstep API requireAdminOrManager).
  const canActivateRole = role === "admin" || role === "manager";

  const [activeSectionId, setActiveSectionId] = useState<BuilderSectionId>("trips");
  const [formulaResultActive, setFormulaResultActive] = useState(false);
  const [activateOpen, setActivateOpen] = useState(false);
  const [tryOperatorOpen, setTryOperatorOpen] = useState(false);
  const [passSheet, setPassSheet] = useState<{
    operators: { employeeId: string; fullName: string | null }[];
    destinationId: string;
    excludeId: string;
  } | null>(null);

  const {
    data: template,
    isLoading,
    isError,
  } = useCompensationTemplate(id);

  const fichaHref = id ? compensationTemplateFichaPath(id) : COMPENSATION_TEMPLATES_PATH;
  const backHref = fichaHref;
  const locked = Boolean(template?.lockedForEdit);
  const lockedBySupersede = Boolean(template && isTemplateLockedBySupersede(template));

  const {
    data: familyVersions,
    isLoading: familyVersionsLoading,
    isError: familyVersionsError,
  } = useTemplateVersions(template?.id, Boolean(template));
  const activeVersion = useMemo(
    () => pickActiveTemplateVersion(familyVersions),
    [familyVersions],
  );

  const familyDraftVersion = useMemo(() => {
    if (template?.family?.draftVersion) return template.family.draftVersion;
    const drafts = (familyVersions ?? [])
      .filter((row) => row.status === "draft" && row.id !== template?.id)
      .sort((a, b) => b.version - a.version);
    const top = drafts[0];
    return top ? { id: top.id, version: top.version } : null;
  }, [familyVersions, template]);

  const formApi = useCompensationTemplateForm({
    template,
    enabled: Boolean(template),
    formId: id ? `compensation-builder-${id}` : undefined,
    // F6: Guardar deja al usuario en el builder (toast ya en el hook).
  });

  const {
    form,
    ruleFields,
    appendRule,
    removeRule,
    allowanceFields,
    appendAllowance,
    removeAllowance,
    deductionFields,
    appendDeduction,
    removeDeduction,
    watchedRules,
    validationMessages,
    apiError,
    isSaving,
    onSubmit,
  } = formApi;

  const watchedValues = useWatch({ control: form.control });
  const isDirty = form.formState.isDirty;

  const { blocker, allowLeave, resetAllowLeave } = useUnsavedChangesGuard({
    isDirty,
    enabled: !locked,
  });
  const wasSavingRef = useRef(false);
  useEffect(() => {
    if (isSaving) {
      wasSavingRef.current = true;
      allowLeave();
      return;
    }
    if (wasSavingRef.current) {
      wasSavingRef.current = false;
      resetAllowLeave();
    }
  }, [allowLeave, isSaving, resetAllowLeave]);

  const activateMutation = useActivateCompensationTemplate();
  const createVersionMutation = useCreateCompensationTemplateVersion();

  const previousTemplateId =
    activeVersion && template && activeVersion.id !== template.id
      ? activeVersion.id
      : null;
  const previousAssignmentsQuery = useTemplateAssignments({
    templateId: previousTemplateId ?? "",
    pageSize: TEMPLATE_OPERATORS_PAGE_SIZE,
    enabled: Boolean(previousTemplateId) && canUpdate,
  });
  const previousOperators = useMemo(() => {
    if (!previousTemplateId) return [] as { employeeId: string; fullName: string | null }[];
    const today = getTodayString();
    const seen = new Set<string>();
    const list: { employeeId: string; fullName: string | null }[] = [];
    for (const row of previousAssignmentsQuery.data?.data ?? []) {
      const status = getAssignmentDisplayStatus(row, today);
      if (status !== "current" && status !== "scheduled") continue;
      if (seen.has(row.employeeId)) continue;
      seen.add(row.employeeId);
      list.push({ employeeId: row.employeeId, fullName: row.employeeFullName ?? null });
    }
    return list;
  }, [previousAssignmentsQuery.data?.data, previousTemplateId]);

  const tryOperatorsSourceId = activeVersion?.id ?? id ?? "";
  const { data: tryAssignmentsData } = useTemplateAssignments({
    templateId: tryOperatorsSourceId,
    pageSize: TEMPLATE_OPERATORS_PAGE_SIZE,
    enabled: Boolean(tryOperatorsSourceId) && canUpdate,
  });
  const tryOperators = useMemo(() => {
    const today = getTodayString();
    const seen = new Set<string>();
    const list: {
      employeeId: string;
      fullName: string | null;
      currentVersion?: number | null;
    }[] = [];
    for (const row of tryAssignmentsData?.data ?? []) {
      const status = getAssignmentDisplayStatus(row, today);
      if (status !== "current" && status !== "scheduled") continue;
      if (seen.has(row.employeeId)) continue;
      seen.add(row.employeeId);
      list.push({
        employeeId: row.employeeId,
        fullName: row.employeeFullName ?? null,
        currentVersion: activeVersion?.version ?? null,
      });
    }
    return list;
  }, [tryAssignmentsData?.data, activeVersion?.version]);

  const weekTotalFormatted = useMemo(() => {
    if (!template) return null;
    return computeWeekTotalFormatted(
      template,
      (watchedValues ?? {}) as Partial<CompensationTemplateFormData>,
    );
  }, [template, watchedValues]);

  const draftSnapshot = useMemo(() => {
    if (!template) return null;
    return {
      name: (watchedValues.name as string | undefined) ?? template.name,
      description:
        (watchedValues.description as string | null | undefined) ??
        template.description ??
        null,
      rules:
        (watchedValues.rules as CompensationTemplateFormData["rules"]) ??
        template.rules,
      fixedAllowances:
        (watchedValues.fixedAllowances as CompensationTemplateFormData["fixedAllowances"]) ??
        template.fixedAllowances,
      deductions:
        (watchedValues.deductions as CompensationTemplateFormData["deductions"]) ??
        template.deductions,
      corridorIds:
        (watchedValues.corridorIds as CompensationTemplateFormData["corridorIds"]) ??
        template.corridorIds,
      salaryOnly:
        (watchedValues.salaryOnly as boolean | undefined) ?? template.salaryOnly,
      paymentPeriod:
        (watchedValues.paymentPeriod as CompensationTemplateFormData["paymentPeriod"]) ??
        template.paymentPeriod,
      midTripPayoutPolicy:
        (watchedValues.midTripPayoutPolicy as
          | CompensationTemplateFormData["midTripPayoutPolicy"]
          | undefined) ?? template.midTripPayoutPolicy,
    };
  }, [template, watchedValues]);

  const versionDiff = useMemo(() => {
    if (!draftSnapshot || !activeVersion || activeVersion.id === template?.id) {
      return diffTemplateVersions(draftSnapshot ?? { rules: [], fixedAllowances: [], deductions: [], corridorIds: [], name: "" }, null);
    }
    return diffTemplateVersions(draftSnapshot, activeVersion, {
      activeVersion: activeVersion.version,
    });
  }, [activeVersion, draftSnapshot, template?.id]);

  const formulaTerms = useMemo(() => {
    if (!template || !draftSnapshot) return [];
    return buildFormulaTerms(
      draftSnapshot,
      weekTotalFormatted,
      versionDiff.sectionChangeCount,
    ).terms;
  }, [template, draftSnapshot, weekTotalFormatted, versionDiff.sectionChangeCount]);

  const sections: BuilderSection[] = useMemo(() => {
    if (!template || !draftSnapshot) return [];
    const statuses = getTemplateSectionStatuses(draftSnapshot);

    return SECTION_IDS.map((sectionId) => ({
      id: sectionId,
      label: copy.sections[sectionId],
      status: statuses[sectionId],
    }));
  }, [template, draftSnapshot]);

  const handleSectionChange = useCallback((sectionId: string) => {
    if ((SECTION_IDS as readonly string[]).includes(sectionId)) {
      setFormulaResultActive(false);
      setActiveSectionId(sectionId as BuilderSectionId);
    }
  }, []);

  const handleDiscardClick = useCallback(() => {
    if (id) navigate(compensationTemplateFichaPath(id));
    else navigate(COMPENSATION_TEMPLATES_PATH);
  }, [id, navigate]);

  const handleCreateVersion = useCallback(async () => {
    if (!template) return;
    try {
      const created = await createVersionMutation.mutateAsync(template.id);
      toast({
        title: created.reusedDraft
          ? compensationCopy.toasts.templateVersionReused(created.version)
          : compensationCopy.toasts.templateVersionCreated,
        variant: "success",
      });
      navigate(compensationTemplateBuildPath(created.id));
    } catch (error) {
      toast({
        title: actionsCopy.toasts.createVersionError,
        description:
          getCompensationLifecycleErrorMessage(error) ?? getErrorMessage(error),
        variant: "error",
      });
    }
  }, [createVersionMutation, navigate, template, toast]);

  const handleActivate = useCallback(
    async (activatePath: "migrate" | "only") => {
      if (!template) return;
      try {
        await activateMutation.mutateAsync({ id: template.id });
        toast({
          title: compensationCopy.toasts.templateActivated,
          variant: "success",
        });
        setActivateOpen(false);
        const shouldMigrate =
          activatePath === "migrate" &&
          previousOperators.length > 0 &&
          previousTemplateId;
        if (shouldMigrate) {
          setPassSheet({
            operators: previousOperators,
            destinationId: template.id,
            excludeId: previousTemplateId,
          });
          return;
        }
        navigate(compensationTemplateFichaPath(template.id));
      } catch (error) {
        toast({
          title: actionsCopy.toasts.activateError,
          description:
            getCompensationLifecycleErrorMessage(error) ?? getErrorMessage(error),
          variant: "error",
        });
      }
    },
    [
      activateMutation,
      navigate,
      previousOperators,
      previousTemplateId,
      template,
      toast,
    ],
  );

  const displayTitle =
    ((watchedValues.name as string | undefined) ?? template?.name ?? "").trim() ||
    copy.sections.trips;

  const isComplete = isTemplateActivatableClient({
    rules:
      (watchedValues.rules as CompensationTemplateFormData["rules"] | undefined) ??
      template?.rules ??
      [],
    corridorIds:
      (watchedValues.corridorIds as
        | CompensationTemplateFormData["corridorIds"]
        | undefined) ??
      template?.corridorIds ??
      [],
    salaryOnly:
      (watchedValues.salaryOnly as boolean | undefined) ?? template?.salaryOnly,
    paymentPeriod:
      (watchedValues.paymentPeriod as
        | CompensationTemplateFormData["paymentPeriod"]
        | undefined) ??
      template?.paymentPeriod ??
      "weekly",
  });

  const footerActions: BuilderFooterAction[] = useMemo(() => {
    const actions: BuilderFooterAction[] = [];

    if (locked) {
      if (familyDraftVersion) {
        actions.push({
          id: "edit-draft",
          label: copy.editDraftVersion(familyDraftVersion.version),
          onClick: () => {
            navigate(compensationTemplateBuildPath(familyDraftVersion.id));
          },
        });
      } else {
        actions.push({
          id: "create-version",
          label: copy.lockedBannerAction,
          onClick: () => {
            void handleCreateVersion();
          },
          disabled: createVersionMutation.isPending || !canUpdate,
          loading: createVersionMutation.isPending,
        });
      }
      return actions;
    }

    const showActivate =
      canUpdate &&
      canActivateRole &&
      (template?.status === "draft" || template?.status === "inactive");
    const canActivateNow = showActivate && !isDirty && isComplete;

    actions.push({
      id: "discard",
      label: copy.discard,
      variant: "ghost",
      onClick: handleDiscardClick,
      disabled: isSaving,
    });

    actions.push({
      id: "save",
      label: copy.save,
      variant: canActivateNow ? "outline" : "default",
      onClick: () => {
        void onSubmit();
      },
      disabled: isSaving || !canUpdate,
      loading: isSaving,
    });

    if (showActivate) {
      actions.push({
        id: "activate",
        label: copy.activate,
        variant: canActivateNow ? "default" : "outline",
        onClick: () => setActivateOpen(true),
        disabled: !canActivateNow || activateMutation.isPending,
        loading: activateMutation.isPending,
      });
    }

    return actions;
  }, [
    activateMutation.isPending,
    canActivateRole,
    canUpdate,
    createVersionMutation.isPending,
    familyDraftVersion,
    handleCreateVersion,
    handleDiscardClick,
    isComplete,
    isDirty,
    isSaving,
    locked,
    navigate,
    onSubmit,
    template?.status,
  ]);

  const headerActions = !locked ? (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleDiscardClick}
        disabled={isSaving}
      >
        {copy.discard}
      </Button>
      <Button
        type="button"
        variant={
          canActivateRole &&
          (template?.status === "draft" || template?.status === "inactive") &&
          !isDirty &&
          isComplete
            ? "outline"
            : "default"
        }
        size="sm"
        onClick={() => void onSubmit()}
        disabled={isSaving || !canUpdate}
        isLoading={isSaving}
      >
        {copy.save}
      </Button>
      {canUpdate &&
      canActivateRole &&
      (template?.status === "draft" || template?.status === "inactive") ? (
        <Button
          type="button"
          size="sm"
          variant={!isDirty && isComplete ? "default" : "outline"}
          onClick={() => setActivateOpen(true)}
          disabled={isDirty || !isComplete || activateMutation.isPending}
          isLoading={activateMutation.isPending}
          title={copy.activateDisabledReason}
        >
          {copy.activate}
        </Button>
      ) : null}
    </div>
  ) : null;

  if (!canUpdate) {
    return (
      <NotFoundState
        icon={<AlertCircle />}
        title={copy.noPermissionTitle}
        description={copy.noPermissionDescription}
        backHref={COMPENSATION_TEMPLATES_PATH}
        backLabel={copy.backLabel}
      />
    );
  }

  if (isLoading) {
    return (
      <div aria-busy="true" aria-label={copy.loadingLabel}>
        <LoadingPageState variant="builder" />
      </div>
    );
  }

  if (isError || !template || !id) {
    return (
      <NotFoundState
        icon={<FileStack />}
        title={copy.notFoundTitle}
        description={copy.notFoundDescription}
        backHref={COMPENSATION_TEMPLATES_PATH}
        backLabel={copy.backLabel}
      />
    );
  }

  const statusLabel = getTemplateDisplayStatusLabel(template);
  const supersededCopy = copy.supersededBanner;
  const deactivatedCopy = copy.deactivatedOperatorsBanner;
  const showDeactivatedOperators =
    getTemplateDisplayStatus(template) === "deactivated" &&
    template.activeAssignmentsCount > 0;
  const versionsLoaded = !familyVersionsLoading && !familyVersionsError;
  const activeVersionText = !versionsLoaded
    ? null
    : !activeVersion
      ? supersededCopy.noActiveVersion
      : activeVersion.name === template.name
        ? supersededCopy.activeVersionSameName(activeVersion.version)
        : supersededCopy.activeVersionRenamed(activeVersion.name, activeVersion.version);

  const activeOperatorsInUse = activeVersion?.activeAssignmentsCount ?? 0;
  const statusSubtitle =
    template.status === "draft" &&
    template.version > 1 &&
    activeVersion &&
    activeVersion.id !== template.id
      ? copy.replacesActiveSubtitle(activeVersion.version, activeOperatorsInUse)
      : undefined;

  const lockedUsageCount = template.settlementsCount ?? 0;
  const showLockedUsedBanner = locked && !lockedBySupersede;

  return (
    <>
      <form
        id={formApi.formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (!locked) void onSubmit();
        }}
      >
        <BuilderPageShell
          title={displayTitle}
          description={statusSubtitle ?? copy.pageDescription}
          backHref={backHref}
          backLabel={copy.backLabel}
          navVariant="formula"
          formulaTerms={formulaTerms}
          formulaAriaLabel={copy.formulaAriaLabel}
          formulaResultActive={formulaResultActive}
          onFormulaResultFocus={() => setFormulaResultActive(true)}
          headerActions={headerActions}
          statusBadge={
            <div className="flex flex-wrap items-center gap-2">
              <CompensationTemplateDisplayStatusBadge template={template} />
              <Badge variant="outline">{copy.versionBadge(template.version)}</Badge>
              <span className="sr-only">{statusLabel}</span>
            </div>
          }
          banner={
            <div className="space-y-3">
              {locked && lockedBySupersede ? (
                <Alert variant="info" data-testid="builder-superseded-banner">
                  <History className="h-4 w-4" />
                  <AlertTitle>{supersededCopy.title}</AlertTitle>
                  <AlertDescription className="space-y-3">
                    <p>{supersededCopy.assignments(template.activeAssignmentsCount)}</p>
                    {activeVersionText ? <p>{activeVersionText}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      {versionsLoaded && activeVersion ? (
                        <Button type="button" size="sm" asChild>
                          <Link to={compensationTemplateBuildPath(activeVersion.id)}>
                            {supersededCopy.openActiveVersion(activeVersion.version)}
                          </Link>
                        </Button>
                      ) : null}
                      {familyDraftVersion ? (
                        <Button type="button" size="sm" asChild>
                          <Link to={compensationTemplateBuildPath(familyDraftVersion.id)}>
                            {copy.editDraftVersion(familyDraftVersion.version)}
                          </Link>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            familyVersionsLoading || (versionsLoaded && activeVersion)
                              ? "outline"
                              : "default"
                          }
                          disabled={createVersionMutation.isPending}
                          isLoading={createVersionMutation.isPending}
                          onClick={() => void handleCreateVersion()}
                        >
                          {copy.lockedBannerAction}
                        </Button>
                      )}
                      <Button type="button" size="sm" variant="ghost" asChild>
                        <Link to={compensationTemplateFichaPath(template.id)}>
                          {copy.backToFicha}
                        </Link>
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              ) : showLockedUsedBanner ? (
                <Alert variant="info" data-testid="builder-locked-used-banner">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>
                    {copy.lockedUsedTitle(template.version, lockedUsageCount || 1)}
                  </AlertTitle>
                  <AlertDescription className="space-y-3">
                    <p>
                      {familyDraftVersion
                        ? copy.lockedUsedDescriptionWithDraft(familyDraftVersion.version)
                        : lockedUsageCount > 0
                          ? tariffCopy.builder.lockedUsage(lockedUsageCount)
                          : copy.lockedUsedDescriptionCreate}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {familyDraftVersion ? (
                        <Button type="button" size="sm" asChild>
                          <Link to={compensationTemplateBuildPath(familyDraftVersion.id)}>
                            {copy.editDraftVersion(familyDraftVersion.version)}
                          </Link>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={createVersionMutation.isPending}
                          isLoading={createVersionMutation.isPending}
                          onClick={() => void handleCreateVersion()}
                        >
                          {copy.lockedBannerAction}
                        </Button>
                      )}
                      <Button type="button" size="sm" variant="ghost" asChild>
                        <Link to={compensationTemplateFichaPath(template.id)}>
                          {copy.backToFicha}
                        </Link>
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              ) : null}
              {showDeactivatedOperators ? (
                <Alert variant="warning" data-testid="builder-deactivated-operators-banner">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>{deactivatedCopy.title}</AlertTitle>
                  <AlertDescription className="space-y-3">
                    <p>{deactivatedCopy.description(template.activeAssignmentsCount)}</p>
                    <Button type="button" size="sm" variant="outline" asChild>
                      <Link
                        to={compensationTemplateOperatorsPath(template.id)}
                        className="inline-flex items-center gap-2"
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden />
                        {deactivatedCopy.viewOperators}
                      </Link>
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}
              {apiError ? (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>{copy.saveErrorTitle}</AlertTitle>
                  <AlertDescription>{apiError}</AlertDescription>
                </Alert>
              ) : null}
              {!locked ? (
                <BuilderIdentitySection
                  form={form}
                  validationMessages={validationMessages}
                  showValidation
                  readOnly={locked}
                />
              ) : null}
            </div>
          }
          sections={sections}
          activeSectionId={activeSectionId}
          onSectionChange={handleSectionChange}
          sectionsAriaLabel={copy.sectionsAriaLabel}
          inspectorTitle={copy.inspectorTitle}
          canvasAriaLabel={copy.canvasAriaLabel}
          collapseInspectorLabel={copy.collapseInspectorLabel}
          statusLabels={copy.statusLabels}
          renderCanvas={(sectionId) => {
            const section = (() => {
              switch (sectionId as BuilderSectionId) {
                case "trips":
                  return (
                    <BuilderTripLadderSection
                      form={form}
                      ruleFields={ruleFields}
                      appendRule={appendRule}
                      removeRule={removeRule}
                      watchedRules={watchedRules}
                      readOnly={locked}
                      versionDiff={versionDiff}
                    />
                  );
                case "allowances":
                  return (
                    <BuilderFixedAllowancesSection
                      form={form}
                      allowanceFields={allowanceFields}
                      appendAllowance={appendAllowance}
                      removeAllowance={removeAllowance}
                    />
                  );
                case "deductions":
                  return (
                    <BuilderDeductionsOnlySection
                      form={form}
                      deductionFields={deductionFields}
                      appendDeduction={appendDeduction}
                      removeDeduction={removeDeduction}
                    />
                  );
                default:
                  return null;
              }
            })();

            if (!section) return null;
            if (locked) {
              return (
                <div
                  className="pointer-events-none select-none opacity-60"
                  aria-disabled="true"
                >
                  {section}
                </div>
              );
            }
            return section;
          }}
          renderInspector={() => (
            <BuilderPaysHowInspector
              control={form.control}
              template={template}
              canTryOperator
              onTryOperator={() => setTryOperatorOpen(true)}
              weekTotalFormatted={weekTotalFormatted}
              activeVersionTemplate={
                activeVersion && activeVersion.id !== template.id ? activeVersion : null
              }
              versionDiff={versionDiff}
            />
          )}
          footerActions={footerActions.length > 0 && locked ? footerActions : []}
        />
      </form>

      <UnsavedChangesDialog blocker={blocker} />

      <ActivateTariffDialog
        template={template}
        open={activateOpen}
        onOpenChange={setActivateOpen}
        pending={activateMutation.isPending}
        familyActiveVersion={
          activeVersion
            ? { id: activeVersion.id, version: activeVersion.version }
            : null
        }
        previousOperators={previousOperators}
        onConfirm={(path) => void handleActivate(path)}
      />

      <BuilderTryOperatorSheet
        open={tryOperatorOpen}
        onOpenChange={setTryOperatorOpen}
        template={template}
        activeVersion={activeVersion?.version ?? null}
        operators={tryOperators}
      />

      {passSheet ? (
        <ChangeTariffSheet
          open
          onOpenChange={(open) => {
            if (!open) {
              setPassSheet(null);
              navigate(compensationTemplateFichaPath(template.id));
            }
          }}
          operators={passSheet.operators}
          excludeTemplateId={passSheet.excludeId}
          initialTemplateId={passSheet.destinationId}
          mode="change"
        />
      ) : null}
    </>
  );
}
