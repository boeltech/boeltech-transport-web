/** QA-43 · Marcar viajes que la empresa ya pagó completos fuera de Tlamx. */

import { useId, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@shared/ui/dialog";
import { DateField, FieldInlineError, getFieldErrorAriaProps } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Skeleton } from "@shared/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@shared/ui/table";
import { useToast } from "@shared/hooks";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { isUnconfirmedRequest, UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { getTodayString } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { MARK_TRIPS_MAX, type ExternalTripCandidate } from "../../../domain/externalPayments";
import { roundCents } from "../../../domain/settlementTotals";
import {
  useExternalTripCandidates,
  useMarkTripsPaidOutside,
} from "../../../application/hooks/useExternalPayments";
import { externalPaymentsCopy } from "../../copy/externalPaymentsCopy";
import { formatPayDay } from "../../utils/payRunFormat";
import { parseTripInActiveSettlementError } from "../../utils/settlementCreateConflicts";
import { formatRoute } from "../../utils/externalPaymentsFormat";

const copy = externalPaymentsCopy.dialog;
const REASON_MIN = 5;
const REASON_MAX = 300;

interface FieldErrors {
  trips?: string;
  paidOn?: string;
  reason?: string;
}

export interface MarkTripsPaidOutsideDialogProps {
  /** `null` = cerrado. */
  employee: { id: string; name: string } | null;
  /** Viaje desde el que se llegó; en otro caso no se elige ninguno. */
  initialTripIds?: readonly string[];
  onClose: () => void;
  onMarked?: () => void;
}

function describeMarkError(error: unknown): { title?: string; message: string } {
  if (isUnconfirmedRequest(error)) {
    return {
      title: UNCONFIRMED_REQUEST_COPY.title,
      message: UNCONFIRMED_REQUEST_COPY.description,
    };
  }
  const conflicts = parseTripInActiveSettlementError(error);
  return {
    title: copy.errors.title,
    message: conflicts?.length ? copy.errors.inPayment(conflicts) : getErrorMessage(error),
  };
}

const sum = (values: readonly number[]) =>
  roundCents(values.reduce((total, value) => total + value, 0));

export function MarkTripsPaidOutsideDialog({
  employee,
  initialTripIds,
  onClose,
  onMarked,
}: MarkTripsPaidOutsideDialogProps) {
  const mutation = useMarkTripsPaidOutside();
  return (
    <Dialog
      open={employee !== null}
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[680px] overflow-y-auto">
        {employee ? (
          <MarkTripsForm
            employee={employee}
            initialTripIds={initialTripIds}
            mutation={mutation}
            onClose={onClose}
            onMarked={onMarked}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function MarkTripsForm({
  employee,
  initialTripIds,
  mutation,
  onClose,
  onMarked,
}: Omit<MarkTripsPaidOutsideDialogProps, "employee"> & {
  employee: { id: string; name: string };
  mutation: ReturnType<typeof useMarkTripsPaidOutside>;
}) {
  const id = useId();
  const { toast } = useToast();
  const candidatesQuery = useExternalTripCandidates(employee.id, true);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(initialTripIds ?? []),
  );
  const [paidOn, setPaidOn] = useState("");
  const [reason, setReason] = useState("");
  const [expenses, setExpenses] = useState<"pending" | "paid">("pending");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [apiError, setApiError] = useState<{ title?: string; message: string } | null>(null);

  const firstName = employee.name.trim().split(/\s+/)[0] ?? employee.name;
  const candidates = candidatesQuery.data ?? [];
  const selected = candidates.filter((trip) => selectedIds.has(trip.tripId));
  const pendingExpenses = sum(selected.map((trip) => trip.pendingExpensesAmount));
  const tripsPay = selected.some((trip) => trip.estimatedPay === null)
    ? null
    : sum(selected.map((trip) => trip.estimatedPay ?? 0));
  const expensesPaidExternally = expenses === "paid" && pendingExpenses > 0;
  const isPending = mutation.isPending;
  const tripsErrorId = `${id}-trips`;
  const paidOnId = `${id}-paid-on`;
  const reasonId = `${id}-reason`;

  const toggle = (trip: ExternalTripCandidate, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) next.add(trip.tripId);
    else next.delete(trip.tripId);
    setSelectedIds(next);
    setErrors((current) => ({ ...current, trips: undefined }));
    setApiError(null);
  };

  const validate = (): FieldErrors => ({
    trips:
      selected.length === 0
        ? copy.errors.noTrips
        : selected.length > MARK_TRIPS_MAX
          ? copy.errors.tooMany(MARK_TRIPS_MAX)
          : undefined,
    paidOn: !paidOn
      ? copy.errors.dateRequired
      : paidOn > getTodayString()
        ? copy.errors.dateFuture
        : undefined,
    reason: !reason.trim()
      ? copy.errors.reasonRequired
      : reason.trim().length < REASON_MIN
        ? copy.errors.reasonShort
        : undefined,
  });

  const handleSubmit = async () => {
    const nextErrors = validate();
    setErrors(nextErrors);
    setApiError(null);
    if (Object.values(nextErrors).some(Boolean)) return;
    try {
      await mutation.mutateAsync({
        employeeId: employee.id,
        tripIds: selected.map((trip) => trip.tripId),
        paidOn,
        reason: reason.trim(),
        expensesPaidExternally,
        ...(expensesPaidExternally && { expectedExpensesAmount: pendingExpenses }),
      });
      toast({ title: copy.success(selected.length), variant: "success" });
      onMarked?.();
      onClose();
    } catch (error) {
      setApiError(describeMarkError(error));
      if (isApiError(error) && error.code === "TRIP_EXPENSES_CHANGED") {
        void candidatesQuery.refetch();
      }
    }
  };

  const isEmpty = candidatesQuery.isSuccess && candidates.length === 0;

  return (
    <form
      className="min-w-0 space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!isPending) void handleSubmit();
      }}
    >
      <DialogHeader className="pr-6">
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>
          {candidatesQuery.data ? copy.subtitle(employee.name, candidates.length) : employee.name}
        </DialogDescription>
      </DialogHeader>

      {candidatesQuery.isError && !candidatesQuery.data ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden />
          <AlertDescription className="flex flex-wrap items-center gap-2">
            {copy.loadError}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void candidatesQuery.refetch()}
            >
              {externalPaymentsCopy.retry}
            </Button>
          </AlertDescription>
        </Alert>
      ) : !candidatesQuery.data ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : isEmpty ? (
        <div className="rounded-lg border border-border bg-muted/40 px-4 py-8 text-center text-sm">
          <p className="font-semibold">{copy.emptyTitle}</p>
          <p className="text-muted-foreground">{copy.empty(firstName)}</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <p className="text-sm">{copy.help}</p>
            <div className="max-h-72 overflow-auto rounded-lg border border-border">
              <Table aria-label={copy.tableLabel}>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10" />
                    <TableHead>{copy.trip}</TableHead>
                    <TableHead>{copy.route}</TableHead>
                    <TableHead className="text-right">{copy.pay}</TableHead>
                    <TableHead className="text-right">{copy.expenses}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {candidates.map((trip) => (
                    <TableRow key={trip.tripId}>
                      <TableCell>
                        <Checkbox
                          aria-label={copy.select(trip.tripCode)}
                          checked={selectedIds.has(trip.tripId)}
                          disabled={isPending}
                          onCheckedChange={(checked) => toggle(trip, checked === true)}
                          {...getFieldErrorAriaProps(tripsErrorId, errors.trips)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {trip.tripCode}
                      </TableCell>
                      <TableCell>
                        <span className="block">
                          {formatRoute(trip.originCity, trip.destinationCity)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {copy.departed(formatPayDay(trip.departureDay).toLowerCase())}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {trip.estimatedPay === null ? (
                          <span className="text-muted-foreground">{copy.notCalculated}</span>
                        ) : (
                          formatMxCurrency(trip.estimatedPay)
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {trip.pendingExpensesAmount > 0
                          ? formatMxCurrency(trip.pendingExpensesAmount)
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <FieldInlineError fieldId={tripsErrorId} message={errors.trips} />
          </div>

          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor={paidOnId}>{copy.paidOn} *</Label>
              <DateField
                id={paidOnId}
                value={paidOn}
                max={getTodayString()}
                disabled={isPending}
                error={Boolean(errors.paidOn)}
                onChange={(value) => {
                  setPaidOn(value);
                  setErrors((current) => ({ ...current, paidOn: undefined }));
                }}
                {...getFieldErrorAriaProps(paidOnId, errors.paidOn)}
              />
              <FieldInlineError fieldId={paidOnId} message={errors.paidOn} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={reasonId}>{copy.reason} *</Label>
              <Input
                id={reasonId}
                value={reason}
                maxLength={REASON_MAX}
                disabled={isPending}
                error={Boolean(errors.reason)}
                onChange={(event) => {
                  setReason(event.target.value);
                  setErrors((current) => ({ ...current, reason: undefined }));
                }}
                {...getFieldErrorAriaProps(reasonId, errors.reason)}
              />
              <FieldInlineError fieldId={reasonId} message={errors.reason} />
            </div>
          </div>

          {pendingExpenses > 0 ? (
            <ChoiceCardGroup
              name={`${id}-expenses`}
              columns={2}
              value={expenses}
              onChange={setExpenses}
              disabled={isPending}
              legend={
                <>
                  {copy.expensesQuestion}{" "}
                  <span className="font-mono tabular-nums">{formatMxCurrency(pendingExpenses)}</span>
                </>
              }
              options={[
                {
                  value: "pending",
                  title: copy.expensesPending,
                  hint: copy.expensesPendingHint(firstName),
                },
                { value: "paid", title: copy.expensesPaid, hint: copy.expensesPaidHint },
              ]}
            />
          ) : null}

          {selected.length > 0 ? (
            <div
              className="space-y-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
              data-testid="mark-trips-effect"
            >
              <p className="font-semibold">{copy.effectTitle}</p>
              <div className="flex justify-between gap-2">
                <span>{copy.leaves(selected.length)}</span>
                <span className="font-mono tabular-nums">
                  {tripsPay === null ? copy.notCalculated : formatMxCurrency(tripsPay)}
                </span>
              </div>
              {pendingExpenses > 0 ? (
                <div className="flex justify-between gap-2">
                  <span>{expensesPaidExternally ? copy.expensesClosed : copy.expensesRemain}</span>
                  <span className="font-mono tabular-nums">{formatMxCurrency(pendingExpenses)}</span>
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground">{copy.effectNote}</p>
            </div>
          ) : null}
        </>
      )}

      {apiError ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden />
          {apiError.title ? <AlertTitle>{apiError.title}</AlertTitle> : null}
          <AlertDescription>{apiError.message}</AlertDescription>
        </Alert>
      ) : null}

      <DialogFooter className="gap-2 sm:gap-0">
        <Button type="button" variant="outline" disabled={isPending} onClick={onClose}>
          {externalPaymentsCopy.cancel}
        </Button>
        {!isEmpty ? (
          <Button type="submit" disabled={isPending || !candidatesQuery.data}>
            {isPending ? externalPaymentsCopy.saving : copy.submit(selected.length)}
          </Button>
        ) : null}
      </DialogFooter>
    </form>
  );
}
