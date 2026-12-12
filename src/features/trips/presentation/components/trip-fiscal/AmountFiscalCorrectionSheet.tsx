import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Minus } from "lucide-react";
import { recomputeInvoiceAmountsFromConcepts } from "@boeltech/cfdi-domain";
import { usePatchAmountFiscal } from "@features/trips/application";
import type { Invoice } from "@features/invoicing/domain";
import { mapInvoiceConceptToFormInput } from "@features/invoicing/presentation/validation/invoiceFormSchema";
import { usePermissions } from "@shared/permissions";
import { useOverlayMutationFeedback, useToast } from "@shared/hooks";
import {
  getErrorMessage,
  isApiError,
} from "@shared/api/interceptors/error-handler";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";
import {
  FiscalCorrectionReasonField,
  isFiscalCorrectionReasonValid,
} from "./sections/FiscalCorrectionReasonField";
import {
  FISCAL_CORRECTION_SHEET_BODY_CLASS,
  FISCAL_CORRECTION_SHEET_CONTENT_CLASS,
  FISCAL_CORRECTION_SHEET_FOOTER_CLASS,
  FISCAL_CORRECTION_SHEET_HEADER_CLASS,
  FISCAL_CORRECTION_SHEET_PRIMARY_BUTTON_CLASS,
} from "./fiscalCorrectionSheetLayout";

const copy = tripFiscalCopy.postClose;

function parseMoneyInput(raw: string): number | null {
  const normalized = raw.replace(/,/g, "").trim();
  if (!normalized) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100) / 100;
}

function formatInputMoney(value: number): string {
  return value.toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export interface AmountFiscalCorrectionSheetProps {
  tripId: string;
  tripCode: string;
  currentBaseRate: number;
  expectedUpdatedAt: string;
  /** Borrador de flete ligado (scope primary / false_trip), o null. */
  draftInvoice: Invoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (result: {
    afterTotal: number | null;
    draftFolio: string | null;
  }) => void;
  canExecute?: boolean;
}

type SheetBodyProps = Omit<AmountFiscalCorrectionSheetProps, "open">;

function AmountFiscalCorrectionSheetBody({
  tripId,
  tripCode,
  currentBaseRate,
  expectedUpdatedAt,
  draftInvoice,
  onOpenChange,
  onSuccess,
  canExecute: canExecuteOverride,
}: SheetBodyProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const canExecute =
    canExecuteOverride ?? hasPermission("trips_fiscal_edit", "execute");

  const [baseRateInput, setBaseRateInput] = useState(
    formatInputMoney(currentBaseRate),
  );
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [expectedAt, setExpectedAt] = useState(expectedUpdatedAt);
  const [beforeRate, setBeforeRate] = useState(currentBaseRate);
  const [concurrentMode, setConcurrentMode] = useState(false);

  const { submissionError, showOverlayError, clearOverlayError } =
    useOverlayMutationFeedback({
      errorTitle: tripFiscalCopy.stamp.errorTitle,
      seeInlineCopy: tripFiscalCopy.overlayErrorSeeInline,
      toast,
    });

  const mutation = usePatchAmountFiscal(tripId, {
    onSuccess: (result) => {
      toast({ variant: "success", title: copy.correctAmount.successTitle });
      onSuccess?.({
        afterTotal: result.draft?.afterTotal ?? null,
        draftFolio: result.draft?.folio ?? null,
      });
      onOpenChange(false);
    },
    onError: (error) => {
      if (isApiError(error) && error.code === "TRIP_CHANGED_CONCURRENTLY") {
        setConcurrentMode(true);
        showOverlayError(copy.concurrent.body);
        return;
      }
      showOverlayError(getErrorMessage(error));
    },
  });

  const parsedRate = parseMoneyInput(baseRateInput);
  const rateUnchanged =
    parsedRate != null && Math.abs(parsedRate - beforeRate) < 0.005;

  const freightLines = useMemo(() => {
    if (!draftInvoice?.concepts?.length) return [];
    return draftInvoice.concepts.filter((c) => c.conceptType === "flete");
  }, [draftInvoice]);

  const freightAmbiguous = Boolean(
    draftInvoice && freightLines.length !== 1,
  );

  const preview = useMemo(() => {
    if (!draftInvoice || freightAmbiguous || parsedRate == null) return null;
    const formConcepts = draftInvoice.concepts.map(mapInvoiceConceptToFormInput);
    const taxRate =
      formConcepts.find((line) => line.concept_type === "flete")?.iva_rate ??
      formConcepts[0]?.iva_rate ??
      0.16;
    const discount = draftInvoice.discount ?? 0;

    const today = recomputeInvoiceAmountsFromConcepts(formConcepts, discount, {
      tasaIva: taxRate,
      retainedTaxRate: 0,
    });

    const afterConcepts = formConcepts.map((line) => {
      if (line.concept_type !== "flete") return line;
      return {
        ...line,
        quantity: 1,
        unit_price: parsedRate,
        amount: parsedRate,
      };
    });
    const after = recomputeInvoiceAmountsFromConcepts(afterConcepts, discount, {
      tasaIva: taxRate,
      retainedTaxRate: 0,
    });

    const otherLines = formConcepts.filter((l) => l.concept_type !== "flete");
    const todayFreight = formConcepts.find((l) => l.concept_type === "flete");

    return {
      folio: draftInvoice.serie
        ? `${draftInvoice.serie}-${draftInvoice.folio}`
        : String(draftInvoice.folio),
      todayFreight: todayFreight?.amount ?? beforeRate,
      afterFreight: parsedRate,
      otherLines: otherLines.map((l) => ({
        description: l.description,
        amount: l.amount,
      })),
      discount,
      todayIva: today.total_tax,
      afterIva: after.total_tax,
      todayRetained: today.retained_tax ?? 0,
      afterRetained: after.retained_tax ?? 0,
      todayTotal: today.total,
      afterTotal: after.total,
    };
  }, [draftInvoice, freightAmbiguous, parsedRate, beforeRate]);

  const handleReload = () => {
    setExpectedAt(expectedUpdatedAt);
    setBeforeRate(currentBaseRate);
    setConcurrentMode(false);
    clearOverlayError();
  };

  const handleSubmit = () => {
    clearOverlayError();
    setReasonError(null);
    if (freightAmbiguous) return;
    if (parsedRate == null) {
      showOverlayError("El flete debe ser mayor que 0.");
      return;
    }
    if (rateUnchanged) return;
    if (!isFiscalCorrectionReasonValid(reason)) {
      setReasonError(copy.reason.tooShort);
      return;
    }
    mutation.mutate({
      baseRate: parsedRate,
      reason: reason.trim(),
      expectedUpdatedAt: expectedAt,
    });
  };

  if (!canExecute) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <SheetHeader className={FISCAL_CORRECTION_SHEET_HEADER_CLASS}>
          <SheetTitle>{copy.correctAmount.title}</SheetTitle>
        </SheetHeader>
        <div className={FISCAL_CORRECTION_SHEET_BODY_CLASS}>
          <p className="text-sm text-muted-foreground">
            Tu rol no permite corregir el flete del viaje.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <SheetHeader className={FISCAL_CORRECTION_SHEET_HEADER_CLASS}>
        <p className="text-xs text-muted-foreground">
          {copy.correctAmount.context(tripCode)}
        </p>
        <SheetTitle className="pr-8">{copy.correctAmount.title}</SheetTitle>
        <SheetDescription>{copy.correctAmount.description}</SheetDescription>
      </SheetHeader>

      <div className={FISCAL_CORRECTION_SHEET_BODY_CLASS}>
        {submissionError ? (
          <Alert variant="destructive">
            <AlertTitle>
              {concurrentMode
                ? copy.concurrent.title
                : tripFiscalCopy.stamp.errorTitle}
            </AlertTitle>
            <AlertDescription className="select-text whitespace-pre-wrap break-words">
              {submissionError}
            </AlertDescription>
            {concurrentMode ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={handleReload}
              >
                {copy.concurrent.reload}
              </Button>
            ) : null}
          </Alert>
        ) : null}

        {freightAmbiguous && draftInvoice ? (
          <Alert className="border-warning/50 bg-warning/5">
            <AlertTitle>{copy.correctAmount.ambiguousTitle}</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>{copy.correctAmount.ambiguousBody}</p>
              <Button asChild variant="outline" size="sm">
                <Link to={`/invoices/${draftInvoice.id}/edit`}>
                  {copy.correctAmount.openDraft}
                </Link>
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="amount-fiscal-rate">
                {copy.correctAmount.fieldLabel}
              </Label>
              <div className="relative">
                <Input
                  id="amount-fiscal-rate"
                  inputMode="decimal"
                  value={baseRateInput}
                  onChange={(event) => setBaseRateInput(event.target.value)}
                  className="pr-14"
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
                  {copy.currencySuffix}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {copy.correctAmount.beforeHint(formatMxCurrency(beforeRate))}
              </p>
            </div>

            {preview ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  {copy.correctAmount.draftTableTitle(preview.folio)}
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                        <th className="px-3 py-2 font-medium">
                          {copy.correctAmount.draftColConcept}
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          {copy.correctAmount.draftColToday}
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          {copy.correctAmount.draftColAfter}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="px-3 py-2">
                          {copy.correctAmount.draftRowFreight}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatInputMoney(preview.todayFreight)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">
                          {formatInputMoney(preview.afterFreight)}
                        </td>
                      </tr>
                      {preview.otherLines.map((line) => (
                        <tr key={line.description} className="border-b">
                          <td className="px-3 py-2">{line.description}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatInputMoney(line.amount)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatInputMoney(line.amount)}
                          </td>
                        </tr>
                      ))}
                      {preview.discount > 0 ? (
                        <tr className="border-b">
                          <td className="px-3 py-2">
                            {copy.correctAmount.draftRowDiscount}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            −{formatInputMoney(preview.discount)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            −{formatInputMoney(preview.discount)}
                          </td>
                        </tr>
                      ) : null}
                      <tr className="border-b">
                        <td className="px-3 py-2">
                          {copy.correctAmount.draftRowIva}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatInputMoney(preview.todayIva)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right tabular-nums ${
                            preview.afterIva !== preview.todayIva
                              ? "font-medium"
                              : ""
                          }`}
                        >
                          {formatInputMoney(preview.afterIva)}
                        </td>
                      </tr>
                      {(preview.todayRetained > 0 ||
                        preview.afterRetained > 0) && (
                        <tr className="border-b">
                          <td className="px-3 py-2">
                            {copy.correctAmount.draftRowRetained}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            −{formatInputMoney(preview.todayRetained)}
                          </td>
                          <td
                            className={`px-3 py-2 text-right tabular-nums ${
                              preview.afterRetained !== preview.todayRetained
                                ? "font-medium"
                                : ""
                            }`}
                          >
                            −{formatInputMoney(preview.afterRetained)}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="px-3 py-2 font-medium">
                          {copy.correctAmount.draftRowTotal}
                        </td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">
                          {formatMxCurrency(preview.todayTotal)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">
                          {formatMxCurrency(preview.afterTotal)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            <FiscalCorrectionReasonField
              id="amount-fiscal-reason"
              value={reason}
              onChange={setReason}
              error={reasonError}
              label={copy.reason.label}
              onBlur={() => {
                if (
                  reason.trim().length > 0 &&
                  !isFiscalCorrectionReasonValid(reason)
                ) {
                  setReasonError(copy.reason.tooShort);
                }
              }}
            />
            <p className="text-xs text-muted-foreground">{copy.reason.hint}</p>

            <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
              <p className="text-sm font-medium">{copy.impact.title}</p>
              <ul className="space-y-2 text-sm">
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <div>
                    <p>
                      {copy.correctAmount.impactRate(
                        formatMxCurrency(parsedRate ?? beforeRate),
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {copy.correctAmount.impactRateHint}
                    </p>
                  </div>
                </li>
                {preview ? (
                  <li className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <div>
                      <p>
                        {copy.correctAmount.impactDraft(preview.folio)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {copy.correctAmount.impactDraftHint}
                      </p>
                    </div>
                  </li>
                ) : null}
                <li className="flex gap-2 text-muted-foreground">
                  <Minus className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p>{copy.correctAmount.impactNoOperatorPay}</p>
                    <p className="text-xs">
                      {copy.correctAmount.impactNoOperatorPayHint}
                    </p>
                  </div>
                </li>
                <li className="flex gap-2 text-muted-foreground">
                  <Minus className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{copy.correctAmount.impactNoStamp}</span>
                </li>
              </ul>
            </div>
          </>
        )}
      </div>

      <SheetFooter className={FISCAL_CORRECTION_SHEET_FOOTER_CLASS}>
        <Button
          type="button"
          variant="outline"
          className={FISCAL_CORRECTION_SHEET_PRIMARY_BUTTON_CLASS}
          disabled={mutation.isPending}
          onClick={() => onOpenChange(false)}
        >
          {copy.cancel}
        </Button>
        {!freightAmbiguous ? (
          <Button
            type="button"
            className={FISCAL_CORRECTION_SHEET_PRIMARY_BUTTON_CLASS}
            disabled={
              mutation.isPending ||
              parsedRate == null ||
              rateUnchanged
            }
            onClick={handleSubmit}
          >
            {copy.correctAmount.submit}
          </Button>
        ) : null}
      </SheetFooter>
    </div>
  );
}

export function AmountFiscalCorrectionSheet({
  open,
  ...props
}: AmountFiscalCorrectionSheetProps) {
  return (
    <Sheet open={open} onOpenChange={props.onOpenChange}>
      <SheetContent side="right" className={FISCAL_CORRECTION_SHEET_CONTENT_CLASS}>
        {open ? (
          <AmountFiscalCorrectionSheetBody
            key={`${props.tripId}-${props.expectedUpdatedAt}-${props.currentBaseRate}`}
            {...props}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
