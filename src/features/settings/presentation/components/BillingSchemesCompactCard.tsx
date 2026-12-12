/**
 * Catálogo compacto de frecuencias de envío (ADR-0082 · capa A Configuración).
 * Solo CRUD de cadencia: lista + Sheet alta/edición + Dialog desactivar.
 * No arma corrida ni Mandar (atajo a Correo del periodo vive en la page).
 */

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, ChevronDown, Loader2 } from "lucide-react";
import { Button } from "@shared/ui/button";
import { Badge } from "@shared/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Checkbox } from "@shared/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";
import { EmptyState } from "@shared/ui/feedback-states";
import { FormFieldShell, FormValidationSummary } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Switch } from "@shared/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { usePermissions } from "@shared/permissions";
import {
  BILLING_CADENCE_KINDS,
  type BillingCadenceKind,
  type BillingScheme,
} from "../../domain/billingScheme.types";
import {
  useBillingSchemeClients,
  useBillingSchemes,
  useCreateBillingScheme,
  useDeleteBillingScheme,
  useUpdateBillingScheme,
} from "../../application/hooks/useBillingSchemes";
import { useBillingDispatchPeriodPreview } from "@features/finance/application/hooks/useBillingDispatchRuns";
import { formatNextCutLabel } from "@features/finance/presentation/utils/formatNextCutLabel";
import { cn } from "@shared/lib/utils/cn";
import { billingSchemesCopy } from "../copy/billingSchemesCopy";
import {
  buildBillingSchemePreviewParams,
  formatBillingSchemeCadenceSummary,
  formatBillingSchemeNaturalDescription,
} from "../utils/formatBillingSchemeCadence";
import {
  BillingSchemeCalendar,
  resolveNextCutWindow,
} from "./BillingSchemeCalendar";
import { BillingSchemeClientsPanel } from "./BillingSchemeClientsPanel";
import {
  SETTINGS_SHEET_BODY_CLASS,
  SETTINGS_SHEET_CONTENT_CLASS,
  SETTINGS_SHEET_FOOTER_CLASS,
  SETTINGS_SHEET_HEADER_CLASS,
  SETTINGS_SHEET_PRIMARY_BUTTON_CLASS,
} from "./settingsSheetLayout";

const copy = billingSchemesCopy;

type FormState = {
  name: string;
  cadenceKind: BillingCadenceKind;
  windowHours: string;
  weekdays: number[];
  monthDays: string;
  monthlyMode: "days" | "business";
  businessDays: string;
  isDefault: boolean;
};

type FieldErrors = Partial<Record<keyof FormState, string>>;

type SheetMode = "create" | "edit";

const emptyForm = (): FormState => ({
  name: "",
  cadenceKind: "event",
  windowHours: "48",
  weekdays: [4, 5],
  monthDays: "10, 20, 30",
  monthlyMode: "days",
  businessDays: "3",
  isDefault: false,
});

function sortSchemes(list: BillingScheme[]): BillingScheme[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function parseMonthDays(raw: string): number[] {
  return [
    ...new Set(
      raw
        .split(/[,;\s]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31),
    ),
  ].sort((a, b) => a - b);
}

function schemeToForm(scheme: BillingScheme): FormState {
  const base = emptyForm();
  base.name = scheme.name;
  base.cadenceKind = scheme.cadenceKind;
  base.isDefault = scheme.isDefault;

  const params = scheme.params;
  if ("windowHours" in params) {
    base.windowHours = String(params.windowHours);
  } else if ("weekdays" in params) {
    base.weekdays = [...params.weekdays];
  } else if ("monthDays" in params) {
    base.monthDays = params.monthDays.join(", ");
    base.monthlyMode = "days";
  } else if ("businessDaysFromMonthStart" in params) {
    base.businessDays = String(params.businessDaysFromMonthStart);
    base.monthlyMode = "business";
  }
  return base;
}

function buildParams(form: FormState): Record<string, unknown> {
  switch (form.cadenceKind) {
    case "event":
      return { windowHours: Number(form.windowHours) };
    case "periodic_weekly":
      return { weekdays: [...form.weekdays].sort((a, b) => a - b) };
    case "periodic_decadal":
      return { monthDays: parseMonthDays(form.monthDays) };
    case "periodic_monthly":
      if (form.monthlyMode === "business") {
        return { businessDaysFromMonthStart: Number(form.businessDays) };
      }
      return { monthDays: parseMonthDays(form.monthDays) };
    default:
      return { windowHours: 48 };
  }
}

function validateForm(form: FormState): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors.name = copy.form.validation.nameRequired;

  switch (form.cadenceKind) {
    case "event": {
      const h = Number(form.windowHours);
      if (!Number.isFinite(h) || h <= 0) {
        errors.windowHours = copy.form.validation.windowHoursRequired;
      }
      break;
    }
    case "periodic_weekly":
      if (form.weekdays.length === 0) {
        errors.weekdays = copy.form.validation.weekdaysRequired;
      }
      break;
    case "periodic_decadal":
      if (parseMonthDays(form.monthDays).length === 0) {
        errors.monthDays = copy.form.validation.monthDaysRequired;
      }
      break;
    case "periodic_monthly":
      if (form.monthlyMode === "business") {
        const n = Number(form.businessDays);
        if (!Number.isInteger(n) || n < 1 || n > 15) {
          errors.businessDays = copy.form.validation.businessDaysRequired;
        }
      } else if (parseMonthDays(form.monthDays).length === 0) {
        errors.monthDays = copy.form.validation.monthDaysRequired;
      }
      break;
  }
  return errors;
}

/**
 * H-2 · A1-F5: si el ritmo o sus parámetros difieren de lo guardado (`initial`),
 * no usar period-preview/calendario de la API (se contradicen con «Así se vería»).
 */
function isCadenceDraftDiverged(form: FormState, initial: FormState): boolean {
  if (form.cadenceKind !== initial.cadenceKind) return true;

  switch (form.cadenceKind) {
    case "event":
      return form.windowHours !== initial.windowHours;
    case "periodic_weekly": {
      const a = [...form.weekdays].sort((x, y) => x - y).join(",");
      const b = [...initial.weekdays].sort((x, y) => x - y).join(",");
      return a !== b;
    }
    case "periodic_decadal":
      return (
        parseMonthDays(form.monthDays).join(",") !==
        parseMonthDays(initial.monthDays).join(",")
      );
    case "periodic_monthly":
      if (form.monthlyMode !== initial.monthlyMode) return true;
      if (form.monthlyMode === "business") {
        return form.businessDays !== initial.businessDays;
      }
      return (
        parseMonthDays(form.monthDays).join(",") !==
        parseMonthDays(initial.monthDays).join(",")
      );
    default:
      return false;
  }
}

interface SchemeListRowProps {
  scheme: BillingScheme;
  selected: boolean;
  onSelect: () => void;
}

/**
 * W19 (P1-N4 · `Operate-Frecuencias`): cada ítem = nombre + «regla · N
 * clientes», sin acciones (viven en el header del detalle). El seleccionado
 * lleva el borde teal a la izquierda.
 */
function SchemeListRow({ scheme, selected, onSelect }: SchemeListRowProps) {
  const { data: clients } = useBillingSchemeClients(scheme.id);
  const summary = formatBillingSchemeCadenceSummary(scheme);
  const clientsLabel =
    clients == null ? null : copy.list.clientsCount(clients.length);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "w-full rounded-md border border-transparent px-4 py-3 text-left transition-colors",
        selected
          ? "border-l-[3px] border-l-primary bg-primary/5"
          : "hover:bg-muted/40",
        !scheme.isActive && "text-muted-foreground",
      )}
    >
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{scheme.name}</span>
        {scheme.isDefault ? (
          <Badge variant="secondary" className="text-xs font-normal">
            {copy.list.defaultBadge}
          </Badge>
        ) : null}
        {!scheme.isActive ? (
          <Badge variant="outline" className="text-xs font-normal">
            {copy.list.inactiveBadge}
          </Badge>
        ) : null}
      </span>
      <span className="mt-0.5 block text-sm text-muted-foreground">
        {clientsLabel ? `${summary} · ${clientsLabel}` : summary}
      </span>
    </button>
  );
}

/** `YYYY-MM-DD` civil → «12 nov» (sin desfase de zona). */
function civilDayMonth(ymd: string | null | undefined): string | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return null;
  const [, m, d] = ymd.slice(0, 10).split("-").map(Number);
  const month = copy.monthsShort[(m ?? 0) - 1];
  if (!d || !month) return null;
  return `${d} ${month}`;
}

/**
 * W19 — «Próximo corte · entran del … al …» desde `period-preview`
 * (`next_cut_at`; el rango solo si corresponde a ese corte).
 */
function SchemeNextCut({ scheme }: { scheme: BillingScheme }) {
  const { data: preview, isLoading } = useBillingDispatchPeriodPreview(
    scheme.id,
  );
  if (scheme.cadenceKind === "event") {
    return <>{copy.detail.nextCutEvent}</>;
  }
  if (isLoading) return <>{copy.calendar.loading}</>;
  const nextWindow = resolveNextCutWindow(preview);
  const nextCutLabel = formatNextCutLabel(nextWindow.cutDate);
  if (!nextCutLabel) return <>{copy.detail.nextCutUnknown}</>;
  const from = civilDayMonth(nextWindow.inclusiveStart);
  const to = civilDayMonth(nextWindow.inclusiveEnd);
  return (
    <>
      {from && to
        ? copy.detail.nextCutWithRange(nextCutLabel, from, to)
        : nextCutLabel}
    </>
  );
}

interface BillingSchemeFormPanelProps {
  initial: FormState;
  isPending: boolean;
  canMutate: boolean;
  /** Edit: id para period-preview / calendario. Create: null. */
  schemeId: string | null;
  onSave: (form: FormState) => Promise<void>;
  onCancel: () => void;
}

function BillingSchemeFormPanel({
  initial,
  isPending,
  canMutate,
  schemeId,
  onSave,
  onCancel,
}: BillingSchemeFormPanelProps) {
  const [form, setForm] = useState(initial);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const cadenceDraftDiverged = isCadenceDraftDiverged(form, initial);
  const useSavedPeriodPreview = Boolean(schemeId) && !cadenceDraftDiverged;
  const { data: periodPreview, isLoading: previewLoading } =
    useBillingDispatchPeriodPreview(
      useSavedPeriodPreview ? (schemeId ?? undefined) : undefined,
    );

  const monthDays = parseMonthDays(form.monthDays);
  const windowHours = Number(form.windowHours);
  const businessDays = Number(form.businessDays);
  const previewText = formatBillingSchemeNaturalDescription({
    cadenceKind: form.cadenceKind,
    params: buildBillingSchemePreviewParams({
      cadenceKind: form.cadenceKind,
      windowHours:
        Number.isFinite(windowHours) && windowHours > 0 ? windowHours : 48,
      weekdays: form.weekdays,
      monthDays,
      monthlyMode: form.monthlyMode,
      businessDays:
        Number.isInteger(businessDays) && businessDays >= 1 ? businessDays : 3,
    }),
  });

  const nextCutLine = (() => {
    if (form.cadenceKind === "event") return null;
    // Crear o borrador divergente: no mezclar corte/calendario de la API guardada.
    if (!useSavedPeriodPreview) return copy.form.previewNextCutPending;
    if (previewLoading) return copy.calendar.loading;
    const nextWindow = resolveNextCutWindow(periodPreview);
    const nextCutLabel = formatNextCutLabel(nextWindow.cutDate);
    if (!nextCutLabel) return copy.detail.nextCutUnknown;
    const from = civilDayMonth(nextWindow.inclusiveStart);
    const to = civilDayMonth(nextWindow.inclusiveEnd);
    return from && to
      ? copy.detail.nextCutWithRange(nextCutLabel, from, to)
      : nextCutLabel;
  })();

  const handleSave = async () => {
    const errors = validateForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    await onSave(form);
  };

  const toggleWeekday = (day: number) => {
    setForm((prev) => {
      const has = prev.weekdays.includes(day);
      return {
        ...prev,
        weekdays: has
          ? prev.weekdays.filter((d) => d !== day)
          : [...prev.weekdays, day],
      };
    });
  };

  const summaryMessages = Object.values(fieldErrors).filter(
    (message): message is string => Boolean(message),
  );

  const cadenceOptions = BILLING_CADENCE_KINDS.map((kind) => ({
    value: kind,
    title: copy.cadence[kind],
    hint: copy.cadenceCardHint[kind],
  }));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
    <div className={SETTINGS_SHEET_BODY_CLASS}>
      {summaryMessages.length > 0 ? (
        <FormValidationSummary
          title={copy.form.validation.summaryTitle}
          messages={summaryMessages}
        />
      ) : null}

      <FormFieldShell
        fieldId="billing-scheme-name"
        label={copy.form.name}
        required
        description={copy.form.nameHint}
        errorMessage={fieldErrors.name}
      >
        <Input
          id="billing-scheme-name"
          value={form.name}
          disabled={isPending || !canMutate}
          aria-invalid={Boolean(fieldErrors.name)}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, name: e.target.value }));
            if (fieldErrors.name) {
              setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }
          }}
        />
      </FormFieldShell>

      <ChoiceCardGroup
        name="billing-scheme-cadence"
        legend={copy.form.cadence}
        value={form.cadenceKind}
        disabled={isPending || !canMutate}
        columns={2}
        options={cadenceOptions}
        onChange={(value) =>
          setForm((prev) => ({
            ...prev,
            cadenceKind: value,
          }))
        }
      />
      <p className="text-xs text-muted-foreground">{copy.form.cadenceHint}</p>

      {form.cadenceKind === "event" ? (
        <FormFieldShell
          fieldId="billing-scheme-window-hours"
          label={copy.form.params.windowHours}
          description={copy.form.params.windowHoursHint}
          errorMessage={fieldErrors.windowHours}
        >
          <Input
            id="billing-scheme-window-hours"
            type="number"
            min={1}
            value={form.windowHours}
            disabled={isPending || !canMutate}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, windowHours: e.target.value }))
            }
          />
        </FormFieldShell>
      ) : null}

      {form.cadenceKind === "periodic_weekly" ? (
        <FormFieldShell
          fieldId="billing-scheme-weekdays"
          label={copy.form.params.weekdays}
          errorMessage={fieldErrors.weekdays}
        >
          <div className="flex flex-wrap gap-3">
            {copy.weekdays.map((label, index) => (
              <label key={label} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.weekdays.includes(index)}
                  disabled={isPending || !canMutate}
                  onCheckedChange={() => toggleWeekday(index)}
                />
                {label}
              </label>
            ))}
          </div>
        </FormFieldShell>
      ) : null}

      {form.cadenceKind === "periodic_decadal" ? (
        <FormFieldShell
          fieldId="billing-scheme-month-days"
          label={copy.form.params.monthDays}
          description={copy.form.params.monthDaysHint}
          errorMessage={fieldErrors.monthDays}
        >
          <Input
            id="billing-scheme-month-days"
            value={form.monthDays}
            disabled={isPending || !canMutate}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, monthDays: e.target.value }))
            }
          />
        </FormFieldShell>
      ) : null}

      {form.cadenceKind === "periodic_monthly" ? (
        <div className="space-y-3">
          <FormFieldShell
            fieldId="billing-scheme-monthly-mode"
            label={copy.form.params.monthlyMode}
          >
            <Select
              value={form.monthlyMode}
              disabled={isPending || !canMutate}
              onValueChange={(value) =>
                setForm((prev) => ({
                  ...prev,
                  monthlyMode: value as "days" | "business",
                }))
              }
            >
              <SelectTrigger id="billing-scheme-monthly-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="days">
                  {copy.form.params.monthlyByDays}
                </SelectItem>
                <SelectItem value="business">
                  {copy.form.params.monthlyByBusiness}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormFieldShell>
          {form.monthlyMode === "days" ? (
            <FormFieldShell
              fieldId="billing-scheme-month-days-m"
              label={copy.form.params.monthDays}
              description={copy.form.params.monthDaysHint}
              errorMessage={fieldErrors.monthDays}
            >
              <Input
                id="billing-scheme-month-days-m"
                value={form.monthDays}
                disabled={isPending || !canMutate}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, monthDays: e.target.value }))
                }
              />
            </FormFieldShell>
          ) : (
            <FormFieldShell
              fieldId="billing-scheme-business-days"
              label={copy.form.params.businessDays}
              description={copy.form.params.businessDaysHint}
              errorMessage={fieldErrors.businessDays}
            >
              <Input
                id="billing-scheme-business-days"
                type="number"
                min={1}
                max={15}
                value={form.businessDays}
                disabled={isPending || !canMutate}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, businessDays: e.target.value }))
                }
              />
            </FormFieldShell>
          )}
        </div>
      ) : null}

      {/* Q-14: texto e interruptor sin solaparse. */}
      <div className="flex items-start gap-4 rounded-md border p-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <Label htmlFor="billing-scheme-default">{copy.form.isDefault}</Label>
          <p className="text-xs text-muted-foreground">
            {copy.form.isDefaultHint}
          </p>
        </div>
        <Switch
          id="billing-scheme-default"
          className="mt-0.5 shrink-0"
          checked={form.isDefault}
          disabled={isPending || !canMutate}
          onCheckedChange={(checked) =>
            setForm((prev) => ({ ...prev, isDefault: checked }))
          }
        />
      </div>

      <div className="space-y-3 rounded-md border bg-muted/20 px-3 py-3">
        <div className="flex items-start gap-2">
          <CalendarClock
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-foreground">
              {copy.form.previewLabel}
            </p>
            <p className="text-xs text-foreground">{previewText}</p>
            {nextCutLine ? (
              <p className="text-xs text-muted-foreground">
                {copy.detail.nextCutLabel}: {nextCutLine}
              </p>
            ) : null}
          </div>
        </div>
        {useSavedPeriodPreview && form.cadenceKind !== "event" && schemeId ? (
          <BillingSchemeCalendar schemeId={schemeId} />
        ) : null}
      </div>
    </div>

      {/* Q-14: botones al pie del panel (fuera del scroll). */}
      {canMutate ? (
        <SheetFooter className={SETTINGS_SHEET_FOOTER_CLASS}>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isPending}
          >
            {copy.form.cancel}
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={isPending}
            className={SETTINGS_SHEET_PRIMARY_BUTTON_CLASS}
          >
            {isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            {copy.form.save}
          </Button>
        </SheetFooter>
      ) : null}
    </div>
  );
}

interface BillingSchemeFormSheetProps {
  open: boolean;
  mode: SheetMode | null;
  scheme: BillingScheme | null;
  isPending: boolean;
  canMutate: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (form: FormState) => Promise<void>;
}

function BillingSchemeFormSheet({
  open,
  mode,
  scheme,
  isPending,
  canMutate,
  onOpenChange,
  onSave,
}: BillingSchemeFormSheetProps) {
  const isCreating = mode === "create";
  const formInitial = isCreating
    ? emptyForm()
    : scheme
      ? schemeToForm(scheme)
      : emptyForm();
  const formKey = isCreating ? "create" : (scheme?.id ?? "edit");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={SETTINGS_SHEET_CONTENT_CLASS}
        side="right"
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className={SETTINGS_SHEET_HEADER_CLASS}>
          <SheetTitle>
            {isCreating ? copy.form.createTitle : copy.form.editTitle}
          </SheetTitle>
          <SheetDescription>
            {isCreating
              ? copy.form.createDescription
              : copy.form.editDescription}
          </SheetDescription>
        </SheetHeader>
        {open ? (
          <BillingSchemeFormPanel
            key={formKey}
            initial={formInitial}
            isPending={isPending}
            canMutate={canMutate}
            schemeId={isCreating ? null : (scheme?.id ?? null)}
            onSave={onSave}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export function BillingSchemesCompactCard() {
  const { hasPermission } = usePermissions();
  const canMutate = hasPermission("invoices", "update");
  const { data: schemes = [], isLoading, isError } = useBillingSchemes();
  const createMutation = useCreateBillingScheme();
  const updateMutation = useUpdateBillingScheme();
  const deleteMutation = useDeleteBillingScheme();

  const sorted = useMemo(() => sortSchemes(schemes), [schemes]);
  const [selectedSchemeId, setSelectedSchemeId] = useState<string | null>(null);
  const [editingScheme, setEditingScheme] = useState<BillingScheme | null>(
    null,
  );
  const [sheetMode, setSheetMode] = useState<SheetMode | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BillingScheme | null>(null);

  const selectedScheme =
    sorted.find((s) => s.id === selectedSchemeId) ?? sorted[0] ?? null;

  const isEmpty = sorted.length === 0;
  const sheetOpen = sheetMode != null;
  const sheetScheme = sheetMode === "edit" ? editingScheme : null;

  const isPending =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  const handleOpenCreate = () => {
    setEditingScheme(null);
    setSheetMode("create");
  };

  const handleOpenEdit = (scheme: BillingScheme) => {
    setEditingScheme(scheme);
    setSheetMode("edit");
  };

  const handleSheetOpenChange = (open: boolean) => {
    if (!open) {
      setSheetMode(null);
      setEditingScheme(null);
    }
  };

  const handleSave = async (form: FormState) => {
    const payload = {
      name: form.name.trim(),
      cadenceKind: form.cadenceKind,
      params: buildParams(form),
      isDefault: form.isDefault,
    };

    if (sheetMode === "edit" && editingScheme) {
      await updateMutation.mutateAsync({ id: editingScheme.id, payload });
      setSheetMode(null);
      setEditingScheme(null);
      return;
    }

    await createMutation.mutateAsync(payload);
    setSheetMode(null);
    setEditingScheme(null);
  };

  const confirmDeactivate = async () => {
    if (!deleteTarget) return;
    await deleteMutation.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
    if (editingScheme?.id === deleteTarget.id) {
      setEditingScheme(null);
      setSheetMode(null);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle>{copy.list.title}</CardTitle>
            {/* P2-25: un solo subtítulo (el de la page); aquí solo el enlace. */}
            <CardDescription>
              <Button type="button" variant="link" className="h-auto p-0" asChild>
                <Link to="/clients">{copy.page.clientsCta}</Link>
              </Button>
            </CardDescription>
          </div>
          {/* W19: «Ir a Correo del periodo» + «Nueva frecuencia» secundaria. */}
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" size="sm" asChild>
              <Link to={copy.page.periodMailHref}>
                {copy.page.periodMailCta}
              </Link>
            </Button>
            {canMutate && !isEmpty ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenCreate}
              >
                {copy.list.add}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              {copy.list.loading}
            </div>
          ) : isError ? (
            <EmptyState
              icon={
                <CalendarClock className="h-10 w-10 text-muted-foreground" />
              }
              title={copy.toast.error}
            />
          ) : isEmpty ? (
            <EmptyState
              size="sm"
              icon={
                <CalendarClock className="h-8 w-8 text-muted-foreground" />
              }
              title={copy.list.emptyTitle}
              description={copy.list.emptyDescription}
              cta={
                canMutate
                  ? {
                      label: copy.list.emptyCta,
                      onClick: handleOpenCreate,
                    }
                  : undefined
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(16rem,2fr)_3fr]">
              <div className="space-y-1 self-start rounded-md border p-2">
                {sorted.map((scheme) => (
                  <SchemeListRow
                    key={scheme.id}
                    scheme={scheme}
                    selected={selectedScheme?.id === scheme.id}
                    onSelect={() => setSelectedSchemeId(scheme.id)}
                  />
                ))}
              </div>
              {selectedScheme ? (
                <div className="space-y-6 rounded-md border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">
                        {selectedScheme.name}
                      </h3>
                      {selectedScheme.isDefault ? (
                        <Badge variant="secondary" className="text-xs font-normal">
                          {copy.list.defaultBadge}
                        </Badge>
                      ) : null}
                    </div>
                    {canMutate ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEdit(selectedScheme)}
                        >
                          {copy.detail.edit}
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" variant="ghost" size="sm">
                              {copy.detail.more}
                              <ChevronDown
                                className="ml-1 h-4 w-4"
                                aria-hidden
                              />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() => setDeleteTarget(selectedScheme)}
                            >
                              {copy.detail.deactivate}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    ) : null}
                  </div>
                  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
                    <dt className="text-muted-foreground">
                      {copy.detail.periodRuleTitle}
                    </dt>
                    <dd>
                      {formatBillingSchemeNaturalDescription(selectedScheme)}
                    </dd>
                    <dt className="text-muted-foreground">
                      {copy.detail.nextCutLabel}
                    </dt>
                    <dd>
                      <SchemeNextCut scheme={selectedScheme} />
                    </dd>
                    {selectedScheme.isDefault ? (
                      <>
                        <dt className="text-muted-foreground">
                          {copy.list.defaultBadge}
                        </dt>
                        <dd>{copy.detail.defaultHint}</dd>
                      </>
                    ) : null}
                  </dl>
                  {/* «Al vuelo» no tiene corte de calendario: la regla lo explica. */}
                  {selectedScheme.cadenceKind === "event" ? null : (
                    <BillingSchemeCalendar schemeId={selectedScheme.id} />
                  )}
                  <BillingSchemeClientsPanel schemeId={selectedScheme.id} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {copy.list.selectPrompt}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <BillingSchemeFormSheet
        open={sheetOpen}
        mode={sheetMode}
        scheme={sheetScheme}
        isPending={isPending}
        canMutate={canMutate}
        onOpenChange={handleSheetOpenChange}
        onSave={handleSave}
      />

      <AlertDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.delete.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {copy.delete.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.delete.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDeactivate()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {copy.delete.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
