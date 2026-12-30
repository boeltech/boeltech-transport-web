import { useEffect, useRef, useState } from "react";

import {
  usePatchTripBaseRate,
  useTripChange,
} from "@features/trips/application";
import {
  isTripChangeBlockedError,
  isTripChangeEngineOn,
  type Trip,
} from "@features/trips/domain";
import { useToast } from "@shared/hooks";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { InfoRow } from "@shared/ui/data-display";
import {
  FormFieldShell,
  MoneyInput,
  getFieldErrorAriaProps,
  stopOnUnreadMoney,
} from "@shared/ui/form";
import {
  validateCostsStep,
  wizardHasContractingClient,
} from "../../pages/create/components/validation";
import { resolveTripChangeControl } from "../../pages/resolveTripChangeControl";
import {
  countsInTripTotals,
  formatMxCurrency,
  type TripWizardExpenseLine,
} from "../trip-financial";
import { tripDetailCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import {
  TripChangeConfirmDialog,
  TripChangeControlBanner,
} from "../trip-change";

const copy = tripDetailCopy.costs;

export interface TripBaseRateCardProps {
  tripId: string;
  baseRate: number;
  cfdiDocumentIntent: "ingreso" | "traslado";
  clientId?: string;
  expenseLines: TripWizardExpenseLine[];
  readOnly: boolean;
  /** PD-D: Facturado vs Tarifa registrada en completed. */
  incomeSourceLabel?: string | null;
  /** M2-3b — motor de edición (preview/motivo/banner). */
  trip?: Trip | null;
}

function TripBaseRateCardEditor({
  tripId,
  baseRate,
  cfdiDocumentIntent,
  clientId,
  expenseLines,
  trip,
  onCancel,
}: Omit<TripBaseRateCardProps, "readOnly" | "incomeSourceLabel"> & {
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const editorRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<number | undefined>(
    baseRate > 0 ? baseRate : undefined,
  );
  const [fieldError, setFieldError] = useState<string | null>(null);
  const changeFlow = useTripChange(trip);
  const engineOn = isTripChangeEngineOn(trip?.changePolicy);
  const expectedUpdatedAtRef = useRef(
    trip?.updatedAt?.toISOString() ?? new Date().toISOString(),
  );

  useEffect(() => {
    if (changeFlow.dialog.open) return;
    if (trip?.updatedAt) {
      expectedUpdatedAtRef.current = trip.updatedAt.toISOString();
    }
  }, [trip?.updatedAt, changeFlow.dialog.open]);

  const patchBaseRate = usePatchTripBaseRate(tripId, {
    onSuccess: () => {
      toast({ title: copy.toast.baseRateUpdated, variant: "success" });
      onCancel();
    },
    onError: (error) => {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code)
          : null;
      if (code === "TRIP_CHANGED_CONCURRENTLY") {
        toast({
          title: tripChangeCopy.dialog.concurrentConflict,
          variant: "error",
        });
        return;
      }
      if (isTripChangeBlockedError(error) || code === "TRIP_CHANGE_BLOCKED") {
        return;
      }
      toast({
        title: copy.toast.baseRateSaveError,
        description: error.message,
        variant: "error",
      });
    },
  });

  const baseRateRequired =
    cfdiDocumentIntent === "ingreso" && wizardHasContractingClient(clientId);

  const persistedValue = baseRate > 0 ? baseRate : undefined;
  const isDirty =
    (draft ?? undefined) !== persistedValue &&
    !(draft === undefined && persistedValue === undefined);

  const isPending = patchBaseRate.isPending || changeFlow.dialog.confirming;

  const handleSave = async () => {
    if (stopOnUnreadMoney(editorRef.current)) return;
    setFieldError(null);

    const validation = validateCostsStep({
      baseRate: draft,
      expenses: expenseLines.filter(countsInTripTotals),
      cfdiDocumentIntent,
      clientId,
    });

    if (!validation.isValid) {
      setFieldError(validation.message ?? copy.error.invalidBaseRate);
      return;
    }

    if (validation.warning) {
      toast({
        title: copy.toast.baseRateSavedWithWarning,
        description: validation.warning,
        variant: "warning",
      });
    }

    const nextRate = draft ?? 0;
    const diffs = [
      {
        label: copy.label.baseRate,
        before: formatMxCurrency(baseRate),
        after: formatMxCurrency(nextRate),
      },
    ];

    try {
      if (!trip || !engineOn) {
        await patchBaseRate.mutateAsync(nextRate);
        return;
      }

      await changeFlow.run({
        kind: "rate",
        changeType: "rate",
        expectedUpdatedAt: expectedUpdatedAtRef.current,
        diffs,
        execute: async (meta) => {
          await patchBaseRate.mutateAsync({
            baseRate: nextRate,
            meta,
          });
        },
      });
    } catch {
      // Toast en onError del mutation / concurrent
    }
  };

  const handleCancel = () => {
    setDraft(baseRate > 0 ? baseRate : undefined);
    setFieldError(null);
    onCancel();
  };

  return (
    <div ref={editorRef} className="space-y-4">
      <TripChangeControlBanner trip={trip} />
      <FormFieldShell
        fieldId="trip-detail-base-rate"
        className="max-w-sm"
        label={copy.label.baseRateInput}
        required={baseRateRequired}
        description={
          cfdiDocumentIntent === "traslado"
            ? copy.hint.baseRateTraslado
            : baseRateRequired
              ? copy.hint.baseRateIngresoRequired
              : copy.hint.baseRateIngresoOptional
        }
        errorMessage={fieldError ?? undefined}
      >
        <MoneyInput
          id="trip-detail-base-rate"
          value={draft}
          onValueChange={setDraft}
          disabled={isPending}
          error={Boolean(fieldError)}
          {...getFieldErrorAriaProps(
            "trip-detail-base-rate",
            fieldError ?? undefined,
          )}
        />
      </FormFieldShell>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => void handleSave()}
          disabled={isPending || !isDirty}
        >
          {isPending ? copy.action.savingBaseRate : copy.action.saveBaseRate}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleCancel}
          disabled={isPending}
        >
          {copy.action.cancel}
        </Button>
      </div>

      {trip ? (
        <TripChangeConfirmDialog
          trip={trip}
          state={changeFlow.dialog}
          onReasonChange={changeFlow.setReason}
          onCancel={changeFlow.cancel}
          onConfirm={() => {
            // El aviso de error ya lo muestra onError de usePatchTripBaseRate.
            void changeFlow.confirm().catch(() => undefined);
          }}
        />
      ) : null}
    </div>
  );
}

function baseRateHint(
  cfdiDocumentIntent: "ingreso" | "traslado",
  clientId: string | undefined,
): string {
  if (cfdiDocumentIntent === "traslado") return copy.hint.baseRateTraslado;
  if (wizardHasContractingClient(clientId)) {
    return copy.hint.baseRateIngresoRequired;
  }
  return copy.hint.baseRateIngresoOptional;
}

export function TripBaseRateCard({
  tripId,
  baseRate,
  cfdiDocumentIntent,
  clientId,
  expenseLines,
  readOnly,
  incomeSourceLabel,
  trip,
}: TripBaseRateCardProps) {
  const [editing, setEditing] = useState(false);
  const engineOn = isTripChangeEngineOn(trip?.changePolicy);
  const rateControl = resolveTripChangeControl(
    engineOn ? trip?.changePolicy : null,
    "rate",
  );
  /** D-5: blocked visible (timbrando) — «Editar» + banner, sin abrir editor. */
  const rateBlockedVisible =
    engineOn &&
    rateControl.visible &&
    rateControl.outcome === "blocked";
  const showEditChrome = !readOnly || rateBlockedVisible;
  const editDisabled = readOnly || rateBlockedVisible;
  /** F-2: si el editor ya estaba abierto, no se desmonta al pasar a blocked visible. */
  const showEditor = editing && (!editDisabled || rateBlockedVisible);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          {copy.section.baseRate}
          {incomeSourceLabel ? (
            <Badge variant="neutral" tone="soft" className="text-xs font-medium">
              {incomeSourceLabel}
            </Badge>
          ) : null}
        </CardTitle>
        {showEditChrome && !editing ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={editDisabled}
            onClick={() => setEditing(true)}
          >
            {copy.action.edit}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {showEditor ? (
          <TripBaseRateCardEditor
            key={baseRate}
            tripId={tripId}
            baseRate={baseRate}
            cfdiDocumentIntent={cfdiDocumentIntent}
            clientId={clientId}
            expenseLines={expenseLines}
            trip={trip}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className="space-y-2">
            {showEditChrome ? <TripChangeControlBanner trip={trip} /> : null}
            <InfoRow
              variant="inline"
              label={copy.label.baseRate}
              value={formatMxCurrency(baseRate)}
            />
            <p className="text-xs text-muted-foreground">
              {baseRateHint(cfdiDocumentIntent, clientId)}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
