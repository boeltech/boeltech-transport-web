import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Skeleton } from "@shared/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Textarea } from "@shared/ui/text-area/textarea";
import { cn } from "@shared/lib/utils/cn";
import { useToast } from "@shared/hooks";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useBatchAssignmentPreview,
  useBatchCreateTemplateAssignments,
  useCompensationTemplates,
} from "../../../application/hooks";
import { COMPENSATION_TEMPLATES_ALL_HREF } from "../../../application/compensationRoutes";
import { compensationApi } from "../../../infrastructure/compensationApi";
import { BATCH_PREVIEW_FRESHNESS, compensationQueryKeys, COMPENSATION_ERROR_CODES } from "../../../domain";
import type {
  AssignmentPayRhythm,
  BatchAssignmentConflict,
  BatchAssignmentPreviewEmployee,
} from "../../../domain/entities";
import { tariffCopy } from "../../copy/tariffCopy";
import { buildTariffOptionSummary } from "../../utils/buildTariffOptionSummary";
import type {
  ChangeTariffCurrentTemplate,
  ChangeTariffOperator,
} from "../../utils/changeTariffOperators";
import { formatTariffDay, shiftTariffDay, tariffDayNumber } from "../../utils/tariffDates";
import {
  currentTariffFromConflict,
  currentTariffSegment,
  hasPriorTariffSegment,
  isFirstTariffAssignment,
  laterTariffConflictKind,
  latestMinEffectiveFrom,
  lastEndedTariffSegment,
  midPeriodForDate,
  nextStartAfterTariff,
  overrideTooEarly,
  periodContainingDate,
  planTariffChange,
  resolveChosenEffectiveFrom,
  type MidPeriodChoice,
  type TariffFromChoice,
  type TariffPeriodBounds,
} from "../../utils/tariffChangePlan";
import { TariffTimelineBar } from "./TariffTimelineBar";

const copy = tariffCopy.change;

export type { ChangeTariffCurrentTemplate, ChangeTariffOperator };

export type ChangeTariffMode = "change" | "assign";

function conflictBlocksConfirm(conflict: BatchAssignmentConflict | undefined): boolean {
  if (!conflict) return false;
  return (
    conflict.reason === "period_mismatch" ||
    conflict.code === COMPENSATION_ERROR_CODES.COMPENSATION_PERIOD_MISMATCH ||
    conflict.code === COMPENSATION_ERROR_CODES.TEMPLATE_NOT_PAYABLE ||
    conflict.reason === "period_settled"
  );
}

function conflictMessage(conflict: BatchAssignmentConflict): string {
  if (
    conflict.reason === "period_mismatch" ||
    conflict.code === COMPENSATION_ERROR_CODES.COMPENSATION_PERIOD_MISMATCH
  ) {
    const rhythm = conflict.employeeSalaryType;
    return rhythm ? copy.periodMismatch(copy.rhythm[rhythm]) : copy.periodMismatchGeneric;
  }
  if (conflict.code === COMPENSATION_ERROR_CODES.TEMPLATE_NOT_PAYABLE) {
    return copy.notPayable;
  }
  return conflict.message ?? copy.skipped;
}

function existingTariffLabel(conflict: BatchAssignmentConflict): string | null {
  return conflict.existingTemplateName && conflict.existingTemplateVersion != null
    ? copy.version(conflict.existingTemplateName, conflict.existingTemplateVersion)
    : null;
}

/** Tarifa y fecha del choque; `null` si el API no las mandó (queda su mensaje). */
function existingTariff(conflict: BatchAssignmentConflict): { label: string; from: string } | null {
  const label = existingTariffLabel(conflict);
  return label && conflict.existingEffectiveFrom
    ? { label, from: formatTariffDay(conflict.existingEffectiveFrom) }
    : null;
}

const savedKey = (templateId: string, from: string, employeeId: string) =>
  `${templateId}|${from}|${employeeId}`;

/** El operador ya tiene justo lo que se pidió guardar. */
function isRequestedTariff(
  conflict: BatchAssignmentConflict,
  templateId: string,
  effectiveFrom: string,
): boolean {
  return (
    conflict.existingTemplateId === templateId && conflict.existingEffectiveFrom === effectiveFrom
  );
}

function ReplaceScheduledCheckbox({
  id,
  checked,
  disabled,
  describedBy,
  operatorName,
  onChange,
}: {
  id: string;
  checked: boolean;
  disabled: boolean;
  describedBy: string;
  /** En un lote hay varias casillas iguales: distingue de quién es. */
  operatorName?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        data-testid="change-tariff-replace-scheduled"
        onCheckedChange={(value) => onChange(value === true)}
      />
      <Label htmlFor={id} className="text-xs font-medium">
        {copy.replaceScheduled}
        {operatorName ? (
          <>
            {" "}
            <span className="sr-only">de {operatorName}</span>
          </>
        ) : null}
      </Label>
    </span>
  );
}

function currentTariffLabel(template: ChangeTariffCurrentTemplate): string {
  if (template.payability === "superseded") return copy.currentTariffSuperseded;
  if (template.payability === "deactivated") return copy.currentTariffDeactivated;
  return copy.currentTariffHint;
}

function rhythmLabel(rhythm: AssignmentPayRhythm | null | undefined): string {
  if (!rhythm) return copy.rhythm.weekly;
  return copy.rhythm[rhythm];
}

function periodPhrase(period: TariffPeriodBounds | null | undefined): string {
  if (!period) return "";
  return `del ${formatTariffDay(period.start)} al ${formatTariffDay(period.end)}`;
}

function SegButton({
  active,
  onClick,
  children,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      data-testid={testId}
      className={cn(
        "rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-foreground hover:bg-muted/60",
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function GroupDot({ tone }: { tone: "success" | "warning" | "muted" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        tone === "success" && "bg-success",
        tone === "warning" && "bg-warning",
        tone === "muted" && "bg-muted-foreground",
      )}
    />
  );
}

/**
 * Mutación UI única de asignación (TEC-A F2 · D4/D5 · D19).
 * `variant="panel"` embebe el mismo formulario sin Sheet (corrida).
 */
export function ChangeTariffSheet({
  open,
  onOpenChange,
  operators,
  excludeTemplateId,
  initialTemplateId,
  mode = "change",
  variant = "sheet",
  contextBlock,
  confirmLabel,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  operators: readonly ChangeTariffOperator[];
  /** Tarifa que se está dejando (p. ej. la que se va a desactivar). */
  excludeTemplateId?: string;
  /** Prefill del selector (p. ej. CTA desde ficha de tarifa). */
  initialTemplateId?: string;
  mode?: ChangeTariffMode;
  variant?: "sheet" | "panel";
  /** Contexto de la superficie que abrió el Sheet (p. ej. efecto en un corte). */
  contextBlock?: ReactNode;
  /** Copy de retorno cuando el Sheet forma parte de un job mayor. */
  confirmLabel?: string;
  onDone?: () => void;
}) {
  const { toast } = useToast();
  const uid = useId();
  const fromHintId = `${uid}-from-hint`;
  const conflictId = `${uid}-conflict`;
  const conflictTextId = `${uid}-conflict-text`;
  const previewErrorId = `${uid}-preview-error`;
  const saveReasonId = `${uid}-save-reason`;
  const today = getTodayString();
  const isAssign = mode === "assign";
  const isMass = operators.length > 1;
  const employeeIds = useMemo(() => operators.map((o) => o.employeeId), [operators]);
  const primaryOperator = operators[0] ?? null;

  // Todas las activas: `scope: "current"` («En uso») deja fuera las que aún no tienen operadores.
  const templatesQuery = useCompensationTemplates(
    { groupBy: "family", status: "active", page: 1, pageSize: 100 },
    { enabled: open },
  );

  const allActiveTemplates = useMemo(
    () => (templatesQuery.data?.data ?? []).filter((tpl) => tpl.status === "active"),
    [templatesQuery.data?.data],
  );
  const [chosenTemplateId, setTemplateId] = useState("");
  const [fromChoice, setFromChoice] = useState<TariffFromChoice>("suggested");
  const [otherDate, setOtherDate] = useState<string | null>(null);
  const [midPeriodChoice, setMidPeriodChoice] = useState<MidPeriodChoice | null>("next");
  const [reason, setReason] = useState("");
  /**
   * Programadas marcadas para reemplazar, por id. Se guarda el choque completo: al mandarla en la
   * vista previa deja de venir en `conflicts` y la casilla debe seguir ahí.
   */
  const [replacements, setReplacements] = useState<ReadonlyMap<string, BatchAssignmentConflict>>(
    () => new Map(),
  );
  /** Lo que ya se guardó antes de un fallo: al reintentar no se vuelve a mandar. */
  const [savedKeys, setSavedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [concurrentNames, setConcurrentNames] = useState<string[]>([]);

  const probe = useBatchAssignmentPreview(
    chosenTemplateId
      ? {
          templateId: chosenTemplateId,
          employeeIds,
          effectiveFrom: today,
          closePreviousAssignment: true,
        }
      : null,
    { enabled: open },
  );

  const probeByEmployee = useMemo(() => {
    const map = new Map<string, BatchAssignmentPreviewEmployee>();
    for (const employee of probe.data?.employees ?? []) {
      map.set(employee.employeeId, employee);
    }
    return map;
  }, [probe.data]);

  const primary = useMemo(() => {
    for (const id of employeeIds) {
      const row = probeByEmployee.get(id);
      if (row) return row;
    }
    return null;
  }, [employeeIds, probeByEmployee]);

  /** Conocida al abrir; en masivo solo si todos comparten la misma tarifa. */
  const knownCurrent = useMemo(() => {
    const first = operators[0]?.currentTemplate ?? null;
    return first && operators.every((o) => o.currentTemplate?.id === first.id) ? first : null;
  }, [operators]);

  /** Si la sonda omite al operador el timeline llega vacío: su tarifa solo viene en el conflicto. */
  const probeConflict = primary
    ? probe.data?.conflicts.find((c) => c.employeeId === primary.employeeId)
    : undefined;

  /** Tramo vigente según la sonda; en masivo no se usa: sería el del primero, no el de todos. */
  const currentSegment = useMemo(
    () =>
      isMass
        ? null
        : (currentTariffSegment(primary?.timeline, today) ??
          currentTariffFromConflict(probeConflict, today)),
    [isMass, primary?.timeline, probeConflict, today],
  );

  const currentTemplate = useMemo((): ChangeTariffCurrentTemplate | null => {
    // `excludeTemplateId` no basta: quien la tiene programada todavía no la usa.
    const id = knownCurrent?.id ?? currentSegment?.templateId ?? null;
    if (!id) return null;
    const active = allActiveTemplates.find((tpl) => tpl.id === id);
    if (active) {
      return { id, name: active.name, version: active.version, payability: "active" };
    }
    if (knownCurrent?.id === id) return knownCurrent;
    if (currentSegment?.templateId === id) {
      return { id, name: currentSegment.templateName, version: currentSegment.templateVersion };
    }
    return null;
  }, [allActiveTemplates, currentSegment, knownCurrent]);

  /** Si la elegida resulta ser la que ya tiene, no cuenta como elección: no se puede guardar. */
  const choseCurrent = Boolean(chosenTemplateId) && chosenTemplateId === currentTemplate?.id;
  const templateId = choseCurrent ? "" : chosenTemplateId;

  // Al elegirla, su botón deja de ser opción y se desmonta: el foco no debe perderse en el body.
  const pickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (choseCurrent && document.activeElement === document.body) pickerRef.current?.focus();
  }, [choseCurrent]);

  // «Empezar el …» se desmonta al aplicar su fecha: el foco pasa al campo que la muestra.
  const focusDateRef = useRef(false);
  const dateInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focusDateRef.current) return;
    focusDateRef.current = false;
    dateInputRef.current?.focus();
  }, [fromChoice, otherDate]);

  const selectableTemplates = useMemo(
    () =>
      allActiveTemplates.filter(
        (tpl) => tpl.id !== excludeTemplateId && tpl.id !== currentTemplate?.id,
      ),
    [allActiveTemplates, currentTemplate?.id, excludeTemplateId],
  );

  useEffect(() => {
    if (!open) {
      setTemplateId("");
      setFromChoice("suggested");
      setOtherDate(null);
      setMidPeriodChoice("next");
      setReason("");
      setReplacements(new Map());
      setSavedKeys(new Set());
      setConcurrentNames([]);
      return;
    }
    if (
      initialTemplateId &&
      selectableTemplates.some((tpl) => tpl.id === initialTemplateId) &&
      !chosenTemplateId
    ) {
      setTemplateId(initialTemplateId);
    }
  }, [open, initialTemplateId, selectableTemplates, chosenTemplateId]);

  const suggested = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const employee of probe.data?.employees ?? []) {
      map.set(employee.employeeId, employee.suggestedEffectiveFrom);
    }
    return map;
  }, [probe.data]);

  const minEffective = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const employee of probe.data?.employees ?? []) {
      map.set(
        employee.employeeId,
        employee.minEffectiveFrom ?? employee.suggestedEffectiveFrom,
      );
    }
    return map;
  }, [probe.data]);

  /**
   * PrimeraTarifa = sin historial en timeline; `mode=assign`/`no_template` no bastan. Un timeline
   * vacío por conflicto con otra asignación tampoco: sí tiene tarifa.
   */
  const isFirstTariff =
    !currentTemplate &&
    !probeConflict?.existingAssignmentId &&
    isFirstTariffAssignment({
      timeline: primary?.timeline,
      modeAssign: isAssign,
      firstUnpaidTripDay: primary?.firstUnpaidTripDay,
    });
  /**
   * Solo la sonda de este operador lo confirma: si lo omite (p. ej. otro ritmo de pago) el
   * timeline llega vacío aunque haya historial, y los datos conservados pueden estar atrasados.
   */
  const neverHadTariff =
    isFirstTariff && primary?.outcome === "create" && !probe.isPlaceholderData;
  const hasPriorTariff = hasPriorTariffSegment(primary?.timeline);
  const todayPeriod = useMemo(
    () => periodContainingDate(today, primary?.payRhythm ?? null),
    [primary?.payRhythm, today],
  );
  const todayPeriodStart = todayPeriod?.start ?? null;

  useEffect(() => {
    if (!isFirstTariff && fromChoice === "current") {
      setFromChoice("suggested");
      setOtherDate(null);
    }
  }, [fromChoice, isFirstTariff]);

  const otherMid = useMemo(() => {
    if (fromChoice !== "other" || !otherDate) {
      return { mid: false, period: primary?.currentPeriod ?? null, nextStart: primary?.nextPeriodStart ?? null };
    }
    if (!isMass) {
      return midPeriodForDate(otherDate, primary?.payRhythm, primary?.currentPeriod);
    }
    let firstMid: ReturnType<typeof midPeriodForDate> | null = null;
    for (const id of employeeIds) {
      const row = probeByEmployee.get(id);
      const info = midPeriodForDate(otherDate, row?.payRhythm, row?.currentPeriod);
      if (info.mid) {
        firstMid = info;
        break;
      }
    }
    return (
      firstMid ??
      midPeriodForDate(otherDate, primary?.payRhythm, primary?.currentPeriod)
    );
  }, [
    employeeIds,
    fromChoice,
    isMass,
    otherDate,
    primary?.currentPeriod,
    primary?.nextPeriodStart,
    primary?.payRhythm,
    probeByEmployee,
  ]);

  const midPeriod = Boolean(otherMid.mid);
  const midPeriodBounds = otherMid.period;
  const midNextStart = otherMid.nextStart;

  const override = useMemo(
    () =>
      resolveChosenEffectiveFrom({
        choice: fromChoice,
        otherDate,
        midPeriodChoice,
        nextPeriodStart:
          fromChoice === "other" && midPeriod
            ? midNextStart
            : (primary?.nextPeriodStart ?? null),
        currentPeriod:
          fromChoice === "other" && midPeriod
            ? midPeriodBounds
            : (primary?.currentPeriod ?? null),
        todayPeriodStart,
      }),
    [
      fromChoice,
      midNextStart,
      midPeriod,
      midPeriodBounds,
      midPeriodChoice,
      otherDate,
      primary?.currentPeriod,
      primary?.nextPeriodStart,
      todayPeriodStart,
    ],
  );

  const tooEarly = overrideTooEarly(override, minEffective);
  const latestMin = useMemo(() => latestMinEffectiveFrom(minEffective), [minEffective]);
  const tooEarlyText = latestMin ? copy.chooseFrom(formatTariffDay(latestMin)) : null;

  const groups = useMemo(() => {
    if (!templateId || !probe.data) return [];
    return planTariffChange(employeeIds, suggested, override, today)
      .map((group) => {
        const pendingIds = group.employeeIds.filter(
          (id) => !savedKeys.has(savedKey(templateId, group.effectiveFrom, id)),
        );
        return {
          effectiveFrom: group.effectiveFrom,
          employeeIds: pendingIds,
          // Al cambiar de fecha, una marcada puede dejar de estorbar: ya no se reemplaza.
          replacing: [...replacements.values()].filter(
            (c) =>
              pendingIds.includes(c.employeeId) &&
              (c.existingEffectiveFrom ?? "") >= group.effectiveFrom,
          ),
        };
      })
      .filter((group) => group.employeeIds.length > 0);
  }, [employeeIds, override, probe.data, replacements, savedKeys, suggested, templateId, today]);

  const previewQuery = (group: (typeof groups)[number], replaceScheduledIds: string[]) => {
    const params = {
      templateId,
      employeeIds: [...group.employeeIds],
      effectiveFrom: group.effectiveFrom,
      effectiveTo: null,
      closePreviousAssignment: true,
      ...(replaceScheduledIds.length > 0 ? { replaceScheduledIds } : {}),
    };
    return {
      queryKey: compensationQueryKeys.assignmentBatchPreview(params),
      queryFn: () => compensationApi.previewBatchAssignments(params),
      retry: false,
      ...BATCH_PREVIEW_FRESHNESS,
    };
  };
  const replacingIds = (group: (typeof groups)[number]) =>
    group.replacing.map((c) => c.existingAssignmentId!);

  const groupPreviews = useQueries({
    queries: groups.map((group) => ({
      ...previewQuery(group, replacingIds(group)),
      enabled: open && !tooEarly,
    })),
  });
  /** Sin reemplazos: sostiene la lista (y el foco) mientras llega la vista previa con ellos. */
  const basePreviews = useQueries({
    queries: groups.map((group) => ({
      ...previewQuery(group, []),
      enabled: open && !tooEarly,
    })),
  });

  const previewConflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const q of groupPreviews) {
      for (const c of q.data?.conflicts ?? []) ids.add(c.employeeId);
    }
    return ids;
  }, [groupPreviews]);

  const rows = useMemo(() => {
    const byEmployee = new Map<
      string,
      {
        from: string;
        employee?: BatchAssignmentPreviewEmployee;
        conflict?: BatchAssignmentConflict;
        /** Programadas que estorban con esta fecha, marcadas o no, de la más próxima a la última. */
        scheduled: BatchAssignmentConflict[];
      }
    >();
    groups.forEach((group, index) => {
      const data = groupPreviews[index]?.data ?? basePreviews[index]?.data;
      for (const id of group.employeeIds) {
        const conflict = data?.conflicts.find((c) => c.employeeId === id);
        const kind = laterTariffConflictKind(conflict, today);
        const sameAsConflict = (c: BatchAssignmentConflict) =>
          c.existingAssignmentId === conflict?.existingAssignmentId;
        // Si resultó que ya empezó o ya se usó, no se ofrece reemplazarla.
        const scheduled = group.replacing.filter(
          (c) => c.employeeId === id && !(kind === "in_use" && sameAsConflict(c)),
        );
        if (conflict?.existingAssignmentId && kind === "scheduled" && !scheduled.some(sameAsConflict)) {
          scheduled.push(conflict);
        }
        scheduled.sort((a, b) =>
          (a.existingEffectiveFrom ?? "").localeCompare(b.existingEffectiveFrom ?? ""),
        );
        byEmployee.set(id, {
          from: group.effectiveFrom,
          employee: data?.employees.find((e) => e.employeeId === id),
          conflict,
          scheduled,
        });
      }
    });
    return operators.map((operator) => ({
      operator,
      scheduled: [] as BatchAssignmentConflict[],
      ...byEmployee.get(operator.employeeId),
    }));
  }, [basePreviews, groupPreviews, groups, operators, today]);

  /** Preview con la fecha elegida (no la sonda con hoy). */
  const previewEmployee = rows[0]?.employee ?? null;
  const fromDate = rows[0]?.from;
  const closedSegment = previewEmployee?.timeline?.find((s) => s.change === "closed");
  const newSegment = previewEmployee?.timeline?.find((s) => s.change === "new");
  const fromPeriod = useMemo(() => {
    if (!fromDate) return null;
    return (
      periodContainingDate(fromDate, previewEmployee?.payRhythm ?? primary?.payRhythm) ??
      previewEmployee?.currentPeriod ??
      primary?.currentPeriod ??
      null
    );
  }, [fromDate, previewEmployee?.currentPeriod, previewEmployee?.payRhythm, primary?.currentPeriod, primary?.payRhythm]);

  const sharedRange = useMemo(() => {
    const froms = rows.map((row) => row.from).filter((from): from is string => Boolean(from)).sort();
    if (froms.length === 0) return null;
    return { start: shiftTariffDay(froms[0]!, -28), end: shiftTariffDay(froms[froms.length - 1]!, 27) };
  }, [rows]);

  const isReplacing = (scheduled: BatchAssignmentConflict) =>
    replacements.has(scheduled.existingAssignmentId!);
  const toggleReplace = (scheduled: BatchAssignmentConflict, checked: boolean) =>
    setReplacements((prev) => {
      const next = new Map(prev);
      if (checked) next.set(scheduled.existingAssignmentId!, scheduled);
      else next.delete(scheduled.existingAssignmentId!);
      return next;
    });

  // La vista previa ya cuenta los reemplazos marcados.
  const changingRows = rows.filter((row) => row.employee?.outcome === "create" && !row.conflict);
  const willChange = changingRows.length;

  const blockingRow = rows.find((row) => conflictBlocksConfirm(row.conflict));
  const hasBlockingConflict = Boolean(blockingRow);

  /** Sin datos no se sabe si se puede guardar; con datos previos, un refresco fallido no estorba. */
  const failedPreviews = [probe, ...groupPreviews].filter((q) => q.isError && !q.data);
  const previewFailed = Boolean(templateId) && failedPreviews.length > 0;

  // Datos conservados = sonda de otra elección u otro operador: su «Desde» aún no aplica.
  const previewsLoading =
    probe.isFetching ||
    probe.isPlaceholderData ||
    // Recién elegida: la consulta espera un momento antes de salir.
    (Boolean(templateId) && !probe.data && !previewFailed) ||
    groupPreviews.some((q) => q.isFetching);
  const queryClient = useQueryClient();
  const create = useBatchCreateTemplateAssignments();
  const emptyTariffsCopy =
    isAssign && allActiveTemplates.length === 0 ? copy.noTariffsAssign : copy.noTariffs;
  const selectedTemplate = selectableTemplates.find((t) => t.id === templateId);
  const pending = saving || create.isPending;

  const minHintDate = useMemo(() => {
    let min: string | null = null;
    for (const date of minEffective.values()) {
      if (date && (min === null || date < min)) min = date;
    }
    return min;
  }, [minEffective]);

  // Lo dice el API; sin el dato no se afirma ni que tiene pagos ni que no (ST-20).
  const paidThrough = primary?.lastSettledDay;
  const paidUntil = paidThrough ? formatTariffDay(paidThrough) : paidThrough;

  /** Solo si el tramo es el de la fila «Es la que ya tiene»: nunca nombrar dos tarifas actuales. */
  const headerCurrent =
    currentSegment && (!currentTemplate || currentTemplate.id === currentSegment.templateId)
      ? {
          name: copy.version(currentSegment.templateName, currentSegment.templateVersion),
          since: formatTariffDay(currentSegment.effectiveFrom),
        }
      : null;

  const headerPrevious = useMemo(() => {
    const seg = lastEndedTariffSegment(primary?.timeline, today);
    if (!seg) return null;
    return {
      name: copy.version(seg.templateName, seg.templateVersion),
      until: seg.effectiveTo ? formatTariffDay(seg.effectiveTo) : null,
    };
  }, [primary?.timeline, today]);

  const operatorDisplayName =
    primaryOperator?.fullName ?? primary?.employeeFullName ?? "operador";
  const isReassign = isAssign && hasPriorTariff;

  const sheetTitle = isMass
    ? copy.titleMass(operators.length)
    : isReassign
      ? copy.titleReassignWithName(operatorDisplayName)
      : isAssign
        ? copy.titleAssignWithName(operatorDisplayName)
        : copy.titleWithName(operatorDisplayName);

  const sheetDescription = isMass
    ? copy.descriptionMass
    : neverHadTariff
      ? copy.descriptionFirstOpen(
          rhythmLabel(primary?.payRhythm),
          primary?.firstUnpaidTripDay ? formatTariffDay(primary.firstUnpaidTripDay) : null,
          paidUntil,
        )
      : headerCurrent
        ? copy.descriptionCurrent(
            headerCurrent.name,
            headerCurrent.since,
            rhythmLabel(primary?.payRhythm),
            paidUntil,
          )
        : isReassign && !headerCurrent && headerPrevious
          ? copy.descriptionReassign(
              headerPrevious.name,
              headerPrevious.until,
              rhythmLabel(primary?.payRhythm),
            )
          : isAssign
            ? copy.descriptionAssign(1)
            : copy.description(operators.length);

  const newTariffLabel = selectedTemplate
    ? copy.version(selectedTemplate.name, selectedTemplate.version)
    : newSegment
      ? copy.version(newSegment.templateName, newSegment.templateVersion)
      : "la tarifa nueva";

  const closedTariffLabel = closedSegment
    ? copy.version(closedSegment.templateName, closedSegment.templateVersion)
    : currentTemplate
      ? copy.version(currentTemplate.name, currentTemplate.version)
      : (headerCurrent ?? headerPrevious)?.name ?? "la tarifa actual";

  const save = async () => {
    if (!templateId || tooEarly || groups.length === 0) return;
    if (midPeriod && !midPeriodChoice) return;
    if (hasBlockingConflict || willChange === 0) return;
    setConcurrentNames([]);
    setSaving(true);

    const note = reason.trim() ? reason.trim() : null;
    let created = 0;
    const saved = new Set(savedKeys);
    const skipped: BatchAssignmentConflict[] = [];
    const unexpected: string[] = [];
    const nameOf = (employeeId: string) => {
      const row = rows.find((r) => r.operator.employeeId === employeeId);
      return row?.operator.fullName ?? row?.employee?.employeeFullName ?? employeeId;
    };
    /** Tras un fallo: quiénes sí quedaron guardados según el servidor; `null` si no responde. */
    const confirmSaved = async (group: (typeof groups)[number]) => {
      try {
        const { conflicts } = await queryClient.fetchQuery(previewQuery(group, []));
        return conflicts
          .filter((c) => isRequestedTariff(c, templateId, group.effectiveFrom))
          .map((c) => c.employeeId);
      } catch {
        return null;
      }
    };

    try {
      for (const group of groups) {
        const markSaved = (ids: readonly string[]) =>
          ids.forEach((id) => saved.add(savedKey(templateId, group.effectiveFrom, id)));
        const replaceScheduledIds = replacingIds(group);
        try {
          const result = await create.mutateAsync({
            templateId,
            employeeIds: [...group.employeeIds],
            effectiveFrom: group.effectiveFrom,
            closePreviousAssignment: true,
            ...(replaceScheduledIds.length > 0 ? { replaceScheduledIds } : {}),
            reason: note,
          });
          // Un intento anterior sí se había guardado: no es un choque.
          const conflicts = result.conflicts.filter(
            (c) =>
              previewConflictIds.has(c.employeeId) ||
              !isRequestedTariff(c, templateId, group.effectiveFrom),
          );
          created += result.createdCount + (result.conflicts.length - conflicts.length);
          markSaved(
            group.employeeIds.filter((id) => !conflicts.some((c) => c.employeeId === id)),
          );
          skipped.push(...conflicts);
          for (const conflict of conflicts) {
            if (!previewConflictIds.has(conflict.employeeId)) {
              unexpected.push(conflict.employeeFullName ?? nameOf(conflict.employeeId));
            }
          }
        } catch (error) {
          const expected = changingRows
            .map((row) => row.operator.employeeId)
            .filter((id) => group.employeeIds.includes(id));
          const confirmed = await confirmSaved(group);
          const savedNow = expected.filter((id) => confirmed?.includes(id));
          markSaved(savedNow);
          created += savedNow.length;
          // Se cortó la respuesta, pero todos quedaron guardados: se sigue como si nada.
          if (confirmed && savedNow.length === expected.length) continue;

          setSavedKeys(saved);
          const missing = changingRows.filter(
            (row) => !row.from || !saved.has(savedKey(templateId, row.from, row.operator.employeeId)),
          );
          const notPayable =
            isApiError(error) && error.code === COMPENSATION_ERROR_CODES.TEMPLATE_NOT_PAYABLE;
          const replacing = groups.some((g) => g.replacing.length > 0);
          toast({
            title: confirmed || notPayable ? copy.failed : copy.unconfirmedTitle,
            description: notPayable
              ? copy.notPayable
              : !confirmed
                ? copy.unconfirmed
                : changingRows.length > 1 && (created > 0 || replacing)
                  ? copy.savedSome(
                      changingRows.length - missing.length,
                      changingRows.length,
                      missing.map((row) => nameOf(row.operator.employeeId)).join(", "),
                    )
                  : replacing
                    ? copy.scheduledKept(nameOf(missing[0]!.operator.employeeId))
                    : getErrorMessage(error),
            variant: "destructive",
          });
          return;
        }
      }

      if (unexpected.length > 0 && created === 0) {
        setConcurrentNames(unexpected);
        return;
      }

      toast({
        title:
          created > 0
            ? isAssign
              ? copy.savedAssign(created)
              : copy.saved(created)
            : copy.failed,
        description:
          skipped.length > 0 ? `${copy.partial(skipped.length)}: ${skipped[0]!.message ?? ""}` : undefined,
        variant: skipped.length > 0 ? "warning" : "success",
      });
      if (created > 0) {
        onOpenChange(false);
        onDone?.();
      } else if (unexpected.length > 0) {
        setConcurrentNames(unexpected);
      }
    } finally {
      setSaving(false);
    }
  };

  const saveLabel = (() => {
    if (pending) return copy.saving;
    if (confirmLabel) return confirmLabel;
    if (isAssign) return copy.saveAssign(Math.max(willChange, 1));
    if (isMass) return copy.save(Math.max(willChange, 1));
    if (fromDate) return copy.saveFrom(formatTariffDay(fromDate));
    return copy.save(1);
  })();

  /** Con datos en caché, un refresco fallido no quita la lista ni lo ya elegido. */
  const loadFailed = templatesQuery.isError && !templatesQuery.data;

  const tariffsUnavailable = loadFailed ? (
    <Alert variant="destructive" data-testid="change-tariff-load-error">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{copy.loadTariffsError}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={templatesQuery.isFetching}
          onClick={() => void templatesQuery.refetch()}
        >
          {copy.retry}
        </Button>
      </AlertDescription>
    </Alert>
  ) : selectableTemplates.length === 0 ? (
    <div className="space-y-2" data-testid="change-tariff-empty">
      <p className="text-sm text-muted-foreground">{emptyTariffsCopy}</p>
      <Button asChild variant="outline" size="sm">
        <Link to={COMPENSATION_TEMPLATES_ALL_HREF}>{copy.goToTariffs}</Link>
      </Button>
    </div>
  ) : null;

  const singleScheduled = !isMass ? (rows[0]?.scheduled ?? []) : [];
  const singleConflict = !isMass ? rows[0]?.conflict : undefined;
  const singleLaterKind = laterTariffConflictKind(singleConflict, today);
  const singleExisting = singleConflict && singleLaterKind ? existingTariff(singleConflict) : null;
  /** Salida del caso «en uso»: el siguiente inicio de periodo que sí se puede usar. */
  const singleNextStart =
    singleLaterKind === "in_use" && singleConflict?.existingEffectiveFrom
      ? nextStartAfterTariff(
          singleConflict.existingEffectiveFrom,
          previewEmployee?.payRhythm ?? primary?.payRhythm,
          latestMin,
        )
      : null;

  const singleConflictBlock = singleConflict || singleScheduled.length > 0 ? (
    <div className="space-y-2" id={conflictId}>
      {singleScheduled.map((scheduled) => {
        const existing = existingTariff(scheduled);
        const textId = `${conflictTextId}-${scheduled.existingAssignmentId}`;
        return (
          <div key={scheduled.existingAssignmentId} className="space-y-2">
            <p
              id={textId}
              className="text-sm text-warning"
              data-testid="change-tariff-conflict"
              data-conflict-code={scheduled.code}
            >
              {existing
                ? copy.replaceScheduledHint(existing.label, existing.from)
                : conflictMessage(scheduled)}
            </p>
            <ReplaceScheduledCheckbox
              id={`${textId}-replace`}
              checked={isReplacing(scheduled)}
              disabled={pending}
              describedBy={textId}
              onChange={(checked) => toggleReplace(scheduled, checked)}
            />
          </div>
        );
      })}
      {singleConflict && singleLaterKind !== "scheduled" ? (
        <p
          className="text-sm text-warning"
          data-testid="change-tariff-conflict"
          data-conflict-code={singleConflict.code}
        >
          {singleExisting
            ? copy.inUseBlocks(singleExisting.label, singleExisting.from)
            : conflictMessage(singleConflict)}
        </p>
      ) : null}
      {singleLaterKind === "in_use" ? (
        <>
          {singleExisting ? (
            <p className="text-sm text-muted-foreground">
              {copy.inUseBlocksHint(singleExisting.label)}
            </p>
          ) : null}
          {singleNextStart ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              data-testid="change-tariff-start-next"
              onClick={() => {
                setFromChoice("other");
                setOtherDate(singleNextStart);
                focusDateRef.current = true;
                setMidPeriodChoice("next");
              }}
            >
              {copy.startOn(formatTariffDay(singleNextStart))}
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  ) : null;

  /** ST-3: texto junto al botón cuando el motivo no está ya en el formulario. */
  const saveReason = (() => {
    if (tariffsUnavailable || templatesQuery.isLoading) return null;
    if (!templateId) return copy.chooseTariff;
    if (tooEarly || previewFailed || previewsLoading) return null;
    if (isMass && blockingRow?.conflict) {
      const name = blockingRow.operator.fullName ?? blockingRow.employee?.employeeFullName;
      const message = conflictMessage(blockingRow.conflict);
      return name ? `${name}: ${message}` : message;
    }
    if (willChange > 0 || singleConflict) return null;
    return copy.nobodyChanges(rows.some((row) => row.scheduled.length > 0));
  })();
  const saveDescribedBy = saveReason
    ? saveReasonId
    : tooEarly
      ? fromHintId
      : previewFailed
        ? previewErrorId
        : singleConflict && willChange === 0
          ? conflictId
          : undefined;

  const templatePicker = isMass && tariffsUnavailable && !templatesQuery.isLoading ? (
    // Sin tarifas que elegir, «Desde» no aplica y el aviso necesita el ancho completo.
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{isAssign ? copy.tariffAssign : copy.tariff}</p>
      {tariffsUnavailable}
    </div>
  ) : isMass ? (
    // R2-7: misma fila de etiquetas y misma altura de controles (Tarifa nueva / Desde).
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 gap-y-1.5"
      data-testid="change-tariff-mass-fields"
    >
      <Label htmlFor="change-tariff-template-select" className="self-end">
        {isAssign ? copy.tariffAssign : copy.tariff}
      </Label>
      <Label id="change-tariff-from-label" className="self-end">
        {copy.from}
      </Label>
      {templatesQuery.isLoading ? (
        <Skeleton className="h-9 w-full" />
      ) : (
        <select
          id="change-tariff-template-select"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={templateId}
          onChange={(event) => setTemplateId(event.target.value)}
          data-testid="change-tariff-template"
        >
          <option value="">{copy.tariffPlaceholder}</option>
          {selectableTemplates.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {copy.version(tpl.name, tpl.version)}
            </option>
          ))}
        </select>
      )}
      <div
        className="flex h-9 flex-wrap items-center gap-2"
        role="radiogroup"
        aria-labelledby="change-tariff-from-label"
        data-testid="change-tariff-from-seg"
      >
        <SegButton
          active={fromChoice === "suggested"}
          testId="change-tariff-from-suggested"
          onClick={() => {
            setFromChoice("suggested");
            setOtherDate(null);
          }}
        >
          {copy.fromEachUnpaid}
        </SegButton>
        <SegButton
          active={fromChoice === "other"}
          testId="change-tariff-from-other"
          onClick={() => setFromChoice("other")}
        >
          {otherDate ? copy.fromOtherWithDate(formatTariffDay(otherDate)) : copy.fromSameDate}
        </SegButton>
      </div>
    </div>
  ) : (
    <div
      ref={pickerRef}
      tabIndex={-1}
      role="group"
      aria-labelledby="change-tariff-template-label"
      className="space-y-1.5 outline-none"
      data-testid="change-tariff-picker"
    >
      <Label id="change-tariff-template-label">{isAssign ? copy.tariffAssign : copy.tariff}</Label>
      {!templatesQuery.isLoading && !tariffsUnavailable ? (
        <p id="change-tariff-template-hint" className="text-xs text-muted-foreground">
          {copy.onlyActiveHint}
        </p>
      ) : null}
      {templatesQuery.isLoading ? (
        <Skeleton className="h-9 w-full" />
      ) : tariffsUnavailable ? (
        tariffsUnavailable
      ) : (
        <div
          className="space-y-2"
          role="listbox"
          aria-label={isAssign ? copy.tariffAssign : copy.tariff}
          aria-describedby="change-tariff-template-hint"
          data-testid="change-tariff-template"
        >
          {selectableTemplates.map((tpl) => {
            const selected = templateId === tpl.id;
            const summary = buildTariffOptionSummary(tpl);
            return (
              <button
                key={tpl.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-testid="change-tariff-template-option"
                data-template-id={tpl.id}
                className={cn(
                  "flex w-full items-start gap-3 rounded-md border px-3 py-2 text-left text-sm",
                  selected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40",
                )}
                onClick={() => setTemplateId(tpl.id)}
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 size-4 shrink-0 rounded-full border",
                    selected ? "border-[5px] border-primary" : "border-muted-foreground",
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{copy.version(tpl.name, tpl.version)}</span>
                  {summary ? (
                    <span className="mt-0.5 block text-xs text-muted-foreground">{summary}</span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {copy.usedBy(tpl.activeAssignmentsCount)}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {/* Siempre montado: si aparece al elegirla, se anuncia. */}
      <div aria-live="polite">
        {currentTemplate && !templatesQuery.isLoading && !loadFailed ? (
          <div
            className="flex w-full items-start gap-3 rounded-md border border-dashed border-border px-3 py-2 text-left text-sm text-muted-foreground"
            data-testid="change-tariff-template-current"
          >
            <span aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-foreground/80">
                {copy.version(currentTemplate.name, currentTemplate.version)}
              </span>
              <span className="mt-0.5 block text-xs">{currentTariffLabel(currentTemplate)}</span>
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );

  const startHint =
    isFirstTariff && paidUntil === null
      ? copy.fromHintNoPayments
      : minHintDate
        ? copy.fromHintMin(formatTariffDay(minHintDate), paidUntil)
        : copy.fromHint;
  const fromHint =
    isFirstTariff && primary?.firstUnpaidTripDay
      ? `${startHint} ${copy.fromHintFirstTrip}`
      : startHint;

  const fromControls =
    templateId && !isMass ? (
      <div className="space-y-2">
        <Label id="change-tariff-from-label">{copy.from}</Label>
        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-labelledby="change-tariff-from-label"
          data-testid="change-tariff-from-seg"
        >
          {isFirstTariff ? (
            <>
              <SegButton
                active={fromChoice === "suggested"}
                testId="change-tariff-from-suggested"
                onClick={() => {
                  setFromChoice("suggested");
                  setOtherDate(null);
                }}
              >
                {(primary?.firstUnpaidTripDay ? copy.fromFirstTrip : copy.fromPeriodStart)(
                  formatTariffDay(primary?.suggestedEffectiveFrom ?? today),
                )}
              </SegButton>
              {todayPeriodStart ? (
                <SegButton
                  active={fromChoice === "current"}
                  testId="change-tariff-from-current"
                  onClick={() => {
                    setFromChoice("current");
                    setOtherDate(null);
                  }}
                >
                  {copy.fromCurrentPeriod(formatTariffDay(todayPeriodStart))}
                </SegButton>
              ) : null}
              <SegButton
                active={fromChoice === "other"}
                testId="change-tariff-from-other"
                onClick={() => setFromChoice("other")}
              >
                {otherDate ? copy.fromOtherWithDate(formatTariffDay(otherDate)) : copy.fromOther}
              </SegButton>
            </>
          ) : (
            <>
              <SegButton
                active={fromChoice === "suggested"}
                testId="change-tariff-from-suggested"
                onClick={() => {
                  setFromChoice("suggested");
                  setOtherDate(null);
                }}
              >
                {copy.fromUnpaidPeriod(formatTariffDay(primary?.suggestedEffectiveFrom ?? today))}
              </SegButton>
              {primary?.nextPeriodStart ? (
                <SegButton
                  active={fromChoice === "next"}
                  testId="change-tariff-from-next"
                  onClick={() => {
                    setFromChoice("next");
                    setOtherDate(null);
                  }}
                >
                  {copy.fromNextPeriod(formatTariffDay(primary.nextPeriodStart))}
                </SegButton>
              ) : null}
              <SegButton
                active={fromChoice === "other"}
                testId="change-tariff-from-other"
                onClick={() => setFromChoice("other")}
              >
                {otherDate ? copy.fromOtherWithDate(formatTariffDay(otherDate)) : copy.fromOther}
              </SegButton>
            </>
          )}
        </div>

        {fromChoice === "other" ? (
          <Input
            ref={dateInputRef}
            id="change-tariff-from"
            type="date"
            className="w-44"
            value={otherDate ?? ""}
            min={minHintDate ?? undefined}
            onChange={(event) => {
              setOtherDate(event.target.value || null);
              setMidPeriodChoice("next");
            }}
            aria-invalid={tooEarly ? true : undefined}
            data-testid="change-tariff-from"
          />
        ) : null}

        <p
          id={fromHintId}
          aria-live="polite"
          className={tooEarly ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
          data-testid="change-tariff-from-hint"
        >
          {tooEarly
            ? tooEarlyText
            : midPeriod
              ? copy.fromHintMid
              : fromHint}
        </p>

        {midPeriod && otherDate && midPeriodBounds ? (
          <div
            className="space-y-3 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm text-warning-soft-foreground"
            data-testid="change-tariff-mid-period"
          >
            <p className="font-medium">
              {copy.midPeriodTitle(
                formatTariffDay(otherDate),
                formatTariffDay(midPeriodBounds.start),
                formatTariffDay(midPeriodBounds.end),
              )}
            </p>
            <p>{copy.midPeriodBody}</p>
            <div className="space-y-2" role="radiogroup" aria-label={copy.midPeriodBody}>
              <button
                type="button"
                role="radio"
                aria-checked={midPeriodChoice === "next"}
                className={cn(
                  "flex w-full gap-2 rounded-md border bg-card p-2.5 text-left",
                  midPeriodChoice === "next" ? "border-primary" : "border-border",
                )}
                onClick={() => setMidPeriodChoice("next")}
                data-testid="change-tariff-mid-next"
              >
                <span
                  className={cn(
                    "mt-0.5 size-3.5 shrink-0 rounded-full border border-primary",
                    midPeriodChoice === "next" && "bg-primary",
                  )}
                />
                <span>
                  <span className="block font-medium">
                    {copy.midPeriodNext(formatTariffDay(midNextStart ?? otherDate))}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {copy.midPeriodNextHint(periodPhrase(midPeriodBounds), closedTariffLabel)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={midPeriodChoice === "period_start"}
                className={cn(
                  "flex w-full gap-2 rounded-md border bg-card p-2.5 text-left",
                  midPeriodChoice === "period_start" ? "border-primary" : "border-border",
                )}
                onClick={() => setMidPeriodChoice("period_start")}
                data-testid="change-tariff-mid-start"
              >
                <span
                  className={cn(
                    "mt-0.5 size-3.5 shrink-0 rounded-full border border-primary",
                    midPeriodChoice === "period_start" && "bg-primary",
                  )}
                />
                <span>
                  <span className="block font-medium">
                    {copy.midPeriodStart(formatTariffDay(midPeriodBounds.start))}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {copy.midPeriodStartHint(periodPhrase(midPeriodBounds), newTariffLabel)}
                  </span>
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    ) : templateId && isMass && fromChoice === "other" ? (
      <div className="space-y-2">
        <Input
          id="change-tariff-from"
          type="date"
          className="w-44"
          value={otherDate ?? ""}
          min={minHintDate ?? undefined}
          onChange={(event) => {
            setOtherDate(event.target.value || null);
            setMidPeriodChoice("next");
          }}
          aria-invalid={tooEarly ? true : undefined}
          data-testid="change-tariff-from"
        />
        <p
          id={fromHintId}
          aria-live="polite"
          className={tooEarly ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
          data-testid="change-tariff-from-hint"
        >
          {tooEarly ? tooEarlyText : midPeriod ? copy.fromHintMid : copy.fromHintMass}
        </p>
        {midPeriod && otherDate && midPeriodBounds ? (
          <div
            className="space-y-3 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm text-warning-soft-foreground"
            data-testid="change-tariff-mid-period"
          >
            <p className="font-medium">
              {copy.midPeriodTitle(
                formatTariffDay(otherDate),
                formatTariffDay(midPeriodBounds.start),
                formatTariffDay(midPeriodBounds.end),
              )}
            </p>
            <p>{copy.midPeriodBody}</p>
            <div className="space-y-2" role="radiogroup" aria-label={copy.midPeriodBody}>
              <button
                type="button"
                role="radio"
                aria-checked={midPeriodChoice === "next"}
                className={cn(
                  "flex w-full gap-2 rounded-md border bg-card p-2.5 text-left",
                  midPeriodChoice === "next" ? "border-primary" : "border-border",
                )}
                onClick={() => setMidPeriodChoice("next")}
                data-testid="change-tariff-mid-next"
              >
                <span
                  className={cn(
                    "mt-0.5 size-3.5 shrink-0 rounded-full border border-primary",
                    midPeriodChoice === "next" && "bg-primary",
                  )}
                />
                <span className="block font-medium">
                  {copy.midPeriodNext(formatTariffDay(midNextStart ?? otherDate))}
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={midPeriodChoice === "period_start"}
                className={cn(
                  "flex w-full gap-2 rounded-md border bg-card p-2.5 text-left",
                  midPeriodChoice === "period_start" ? "border-primary" : "border-border",
                )}
                onClick={() => setMidPeriodChoice("period_start")}
                data-testid="change-tariff-mid-start"
              >
                <span
                  className={cn(
                    "mt-0.5 size-3.5 shrink-0 rounded-full border border-primary",
                    midPeriodChoice === "period_start" && "bg-primary",
                  )}
                />
                <span className="block font-medium">
                  {copy.midPeriodStart(formatTariffDay(midPeriodBounds.start))}
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    ) : null;

  const whatHappens =
    templateId && !isMass && fromDate && !previewsLoading && willChange > 0 ? (
      <div className="space-y-2 rounded-md border border-border bg-background p-3" data-testid="change-tariff-what-happens">
        <p className="text-sm font-semibold">{copy.whatHappens}</p>
        {(previewEmployee?.timeline?.length ?? 0) > 0 ? (
          <TariffTimelineBar
            items={(previewEmployee?.timeline ?? []).map((segment, index) => ({
              key: `${segment.assignmentId ?? "new"}-${index}`,
              label: copy.versionShort(segment.templateName, segment.templateVersion),
              from: segment.effectiveFrom,
              to: segment.effectiveTo,
              emphasis: segment.change === "new",
              paidThrough:
                segment.change === "closed" || segment.change === "unchanged"
                  ? (paidThrough ?? null)
                  : null,
              paidLabel: copy.paidLabel,
            }))}
            rangeStart={
              previewEmployee?.timeline?.[0]?.effectiveFrom ??
              sharedRange?.start ??
              shiftTariffDay(fromDate, -28)
            }
            rangeEnd={sharedRange?.end ?? shiftTariffDay(fromDate, 27)}
            emptyLabel={copy.noTariff}
            endLabel={copy.noEnd}
            marks={[
              ...(closedSegment?.effectiveTo
                ? [{ at: closedSegment.effectiveTo }]
                : []),
              ...(newSegment?.effectiveFrom
                ? [{ at: newSegment.effectiveFrom }]
                : fromDate
                  ? [{ at: fromDate }]
                  : []),
            ]}
          />
        ) : null}
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          {closedSegment ? (
            <li>
              {midPeriod && midPeriodChoice === "next" && midNextStart
                ? copy.impactCloseThroughPay(
                    closedTariffLabel,
                    formatTariffDay(closedSegment.effectiveTo ?? shiftTariffDay(fromDate, -1)),
                  )
                : copy.impactClose(
                    closedTariffLabel,
                    formatTariffDay(closedSegment.effectiveTo ?? shiftTariffDay(fromDate, -1)),
                  )}
            </li>
          ) : null}
          {newSegment || selectedTemplate ? (
            <li>
              {isFirstTariff
                ? copy.impactStartFirst(newTariffLabel, formatTariffDay(fromDate))
                : midPeriod && midPeriodChoice === "next" && fromPeriod
                  ? copy.impactStartFirstPay(newTariffLabel, formatTariffDay(fromDate))
                  : copy.impactStart(
                      newTariffLabel,
                      formatTariffDay(fromDate),
                      periodPhrase(fromPeriod),
                    )}
            </li>
          ) : null}
          {isFirstTariff && primary?.firstUnpaidTripDay ? (
            <>
              <li>
                {copy.impactCoverTrips(
                  `viajes sin pagar desde el ${formatTariffDay(primary.firstUnpaidTripDay)}`,
                )}
              </li>
              {primary.currentPeriod ? (
                <li>
                  {copy.impactPendingPeriod(periodPhrase(primary.currentPeriod), {
                    // R3-1: sueldo del empleado (`hasSalary` ← base_salary), no heurística de tarifa.
                    hasSalary: operators.some((op) => op.hasSalary === true),
                    periodClosed: primary.currentPeriod.end < today,
                  })}
                </li>
              ) : null}
            </>
          ) : null}
          {!isFirstTariff &&
          !(midPeriod && midPeriodChoice === "next") &&
          fromDate < today ? (
            <li>
              {copy.impactBackwardDays(
                Math.max(1, tariffDayNumber(today) - tariffDayNumber(fromDate)),
                formatTariffDay(fromDate),
                formatTariffDay(shiftTariffDay(today, -1)),
                newTariffLabel,
              )}
            </li>
          ) : null}
          {!isFirstTariff && !(midPeriod && midPeriodChoice === "next") && fromPeriod ? (
            <li>{copy.impactNextPay(newTariffLabel)}</li>
          ) : null}
          {reason.trim() ? <li>{copy.impactNote}</li> : null}
        </ul>
      </div>
    ) : null;

  const formBody = (
    <>
      {concurrentNames.length > 0 ? (
        <Alert variant="warning" data-testid="change-tariff-concurrent">
          <AlertTitle>{copy.concurrentTitle(concurrentNames[0]!)}</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{copy.concurrentBody}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setConcurrentNames([]);
                void probe.refetch();
              }}
            >
              {copy.concurrentRefresh}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {templatePicker}
      {fromControls}

      {whatHappens}
      {contextBlock}

      {templateId && isMass ? (
        <div className="space-y-4" aria-busy={previewsLoading} data-testid="change-tariff-mass-groups">
          {(["create", "conflict", "skip"] as const).map((bucket) => {
            const bucketRows = rows.filter((row) => {
              // Marcada, la fila se queda en su grupo: ahí está la casilla para desmarcarla.
              const reviewable = row.scheduled.length > 0 || conflictBlocksConfirm(row.conflict);
              if (bucket === "create") {
                return !reviewable && row.employee?.outcome === "create" && !row.conflict;
              }
              if (bucket === "conflict") return reviewable;
              return !reviewable && Boolean(row.conflict || row.employee?.outcome === "skip");
            });
            if (bucketRows.length === 0) return null;
            const title =
              bucket === "create"
                ? copy.groupWillChange
                : bucket === "conflict"
                  ? copy.groupConflict
                  : copy.groupSkip;
            const tone = bucket === "create" ? "success" : bucket === "conflict" ? "muted" : "muted";
            return (
              <section key={bucket} className="space-y-2">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <GroupDot tone={tone} />
                  {title}{" "}
                  <span className="font-mono text-xs font-medium text-muted-foreground">
                    {bucketRows.length}
                  </span>
                </p>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {bucketRows.map((row) => {
                    const conflict = row.conflict;
                    const laterKind = laterTariffConflictKind(conflict, today);
                    const existing = conflict && laterKind ? existingTariff(conflict) : null;
                    const operatorName =
                      row.operator.fullName ??
                      row.employee?.employeeFullName ??
                      row.operator.employeeId;
                    const rowTextId = `${uid}-row-${row.operator.employeeId}`;
                    const rowFirst = isFirstTariffAssignment({
                      timeline: row.employee?.timeline,
                      modeAssign: false,
                      firstUnpaidTripDay: row.employee?.firstUnpaidTripDay,
                    });
                    return (
                      <li
                        key={row.operator.employeeId}
                        className="space-y-1 px-3 py-2"
                        data-testid="change-tariff-row"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-sm font-medium">
                            {operatorName}
                          </span>
                          {row.from && bucket === "create" ? (
                            <span className="text-xs text-muted-foreground">
                              {copy.fromSuggested(formatTariffDay(row.from))}
                            </span>
                          ) : null}
                        </div>
                        {bucket === "create" && rowFirst && row.employee?.firstUnpaidTripDay ? (
                          <p className="text-xs text-muted-foreground">
                            {copy.firstTariffRow(formatTariffDay(row.employee.firstUnpaidTripDay))}
                          </p>
                        ) : null}
                        {row.scheduled.map((scheduled) => {
                          const programmed = existingTariff(scheduled);
                          const textId = `${rowTextId}-${scheduled.existingAssignmentId}`;
                          return (
                            <div
                              key={scheduled.existingAssignmentId}
                              className="flex flex-wrap items-baseline justify-between gap-2"
                            >
                              <p id={textId} className="text-xs text-muted-foreground">
                                {programmed
                                  ? copy.replaceScheduledHint(programmed.label, programmed.from)
                                  : conflictMessage(scheduled)}
                                {isReplacing(scheduled) ? ` ${copy.replaceScheduledDone}` : null}
                              </p>
                              <ReplaceScheduledCheckbox
                                id={`${textId}-replace`}
                                checked={isReplacing(scheduled)}
                                disabled={pending}
                                describedBy={textId}
                                operatorName={operatorName}
                                onChange={(checked) => toggleReplace(scheduled, checked)}
                              />
                            </div>
                          );
                        })}
                        {conflict && laterKind !== "scheduled" ? (
                          <p className="text-sm text-warning" data-testid="change-tariff-conflict">
                            {existing
                              ? copy.inUseRow(existing.label, existing.from)
                              : conflictMessage(conflict)}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {previewsLoading ? <Skeleton className="h-16 w-full" /> : null}
        </div>
      ) : null}

      {templateId && !isMass ? (
        <div className="space-y-2" aria-live="polite" aria-busy={previewsLoading}>
          {singleConflictBlock}
          {previewsLoading ? <Skeleton className="h-8 w-full" /> : null}
        </div>
      ) : null}

      {previewFailed ? (
        <Alert variant="destructive" data-testid="change-tariff-preview-error">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span id={previewErrorId}>{copy.previewFailed}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={previewsLoading}
              onClick={() => failedPreviews.forEach((q) => void q.refetch())}
            >
              {copy.retry}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {templateId ? (
        <div className="space-y-1.5">
          <Label htmlFor="change-tariff-note">
            {copy.note}{" "}
            <span className="font-normal text-muted-foreground">{copy.noteOptional}</span>
          </Label>
          <Textarea
            id="change-tariff-note"
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value.slice(0, 2000))}
            placeholder={copy.notePlaceholder}
            data-testid="change-tariff-note"
          />
        </div>
      ) : null}
    </>
  );

  const formActions = (
    <>
      <div className="mr-auto min-w-0 space-y-1 text-xs">
        {/* Siempre montado: al cambiar el motivo, se anuncia. */}
        <p
          id={saveReasonId}
          aria-live="polite"
          className="text-foreground"
          data-testid="change-tariff-save-reason"
        >
          {saveReason}
        </p>
        {isMass ? <p className="text-muted-foreground">{copy.massPartialNote}</p> : null}
      </div>
      <Button
        variant={variant === "panel" ? "ghost" : "outline"}
        size={variant === "panel" ? "sm" : "default"}
        onClick={() => onOpenChange(false)}
        disabled={pending}
      >
        {copy.cancel}
      </Button>
      <Button
        size={variant === "panel" ? "sm" : "default"}
        onClick={() => void save()}
        isLoading={Boolean(templateId) && previewsLoading && !tooEarly}
        aria-describedby={saveDescribedBy}
        disabled={
          !templateId ||
          tooEarly ||
          pending ||
          previewsLoading ||
          willChange === 0 ||
          hasBlockingConflict ||
          concurrentNames.length > 0
        }
        data-testid="change-tariff-save"
      >
        {saveLabel}
      </Button>
    </>
  );

  if (variant === "panel") {
    if (!open) return null;
    return (
      <div className="space-y-3 rounded-md border border-border p-4" data-testid="change-tariff-sheet">
        <p className="text-sm font-semibold">{sheetTitle}</p>
        <p className="text-xs text-muted-foreground">{sheetDescription}</p>
        <div className="space-y-4">{formBody}</div>
        <div className="flex items-center justify-end gap-2">{formActions}</div>
      </div>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <SheetContent
        className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
        data-testid="change-tariff-sheet"
        // Stack ficha+tarifa (Operadores): Sheet no-modal; Radix dispara onFocusOutside
        // al mover el foco al otro panel y cierra este. Ver .cursor/rules/sheet-from-menu-focus.mdc
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className="shrink-0 space-y-1 border-b px-6 py-4 text-left">
          <SheetTitle>{sheetTitle}</SheetTitle>
          <SheetDescription>{sheetDescription}</SheetDescription>
        </SheetHeader>
        <div
          data-slot="change-tariff-body"
          className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4"
        >
          {formBody}
        </div>
        <SheetFooter className="mt-auto shrink-0 items-center gap-2 border-t bg-background px-6 py-4 sm:justify-end">
          {formActions}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
