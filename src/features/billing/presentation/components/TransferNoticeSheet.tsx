import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { AlertTriangle, FileText, Loader2, Upload, X } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { DateField, FieldInlineError } from "@shared/ui/form";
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
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useCorrectTransferNotice,
  useCreateTransferNotice,
  useRefreshTransferCharges,
  useWithdrawTransferNotice,
} from "../../application/hooks/useTransferNotices";
import type {
  BillingArrearsInvoice,
  BillingTransferNotice,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "../utils/billingFormatters";
import {
  chargeMonths,
  hasSeveralPending,
  notFoundInvoices,
  REPORT_TRANSFER_ID,
  sumAmountDueCents,
  transferNoticeAlertId,
} from "../utils/transferNotice";
import {
  cleanTrackingKey,
  eligibleInvoices,
  formatReceiptSize,
  initialTransferNoticeValues,
  isReceiptAccepted,
  RECEIPT_ACCEPT,
  receiptActionFor,
  resolveTransferNoticeFailure,
  TRANSFER_NOTICE_FIELDS,
  validateTransferNotice,
  type TransferNoticeErrors,
  type TransferNoticeField,
  type TransferNoticeFormValues,
  type TransferReceiptValue,
} from "../utils/transferNoticeForm";
import { WithdrawTransferNoticeDialog } from "./WithdrawTransferNoticeDialog";

interface TransferNoticeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Con aviso se corrige; sin él, se avisa. */
  notice: BillingTransferNotice | null;
  invoices: readonly BillingArrearsInvoice[];
  /** Se pueden enviar avisos nuevos. */
  noticesEnabled: boolean;
}

type FormProps = Omit<TransferNoticeSheetProps, "open"> & {
  onBusyChange: (busy: boolean) => void;
  /** Id del elemento que recibe el foco al cerrar. */
  onFinished: (focusId: string) => void;
};

const copy = billingCopy.transferNotice.sheet;
const HINT_CLASS = "text-[13px] leading-5 text-muted-foreground";

function focusById(id: string): boolean {
  const target = document.getElementById(id);
  target?.focus();
  return Boolean(target);
}

function TransferNoticeForm({
  onOpenChange,
  notice,
  invoices,
  noticesEnabled,
  onBusyChange,
  onFinished,
}: FormProps) {
  const uid = useId();
  const errorCopy = billingCopy.transferNotice.errors;
  const create = useCreateTransferNotice();
  const correct = useCorrectTransferNotice();
  const withdraw = useWithdrawTransferNotice();
  const refresh = useRefreshTransferCharges();

  /**
   * Los cargos se fijan al abrir. Si la página se actualiza sola, un reintento
   * manda lo mismo y la API reconoce el envío que sí llegó.
   */
  const [rows, setRows] = useState(() =>
    eligibleInvoices(invoices, notice?.id ?? null),
  );
  const [values, setValues] = useState<TransferNoticeFormValues>(() =>
    initialTransferNoticeValues(rows, notice),
  );
  /** Cargos que la API rechazó, y los que ya no se pueden marcar. */
  const [rejected, setRejected] = useState<{ ids: string[]; message: string }>({
    ids: [],
    message: "",
  });
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [errors, setErrors] = useState<TransferNoticeErrors>({});
  const [alert, setAlert] = useState<{ text: string; blocked: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [receiptStatus, setReceiptStatus] = useState("");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const sendingRef = useRef(false);
  const attemptRef = useRef<{
    content: string;
    file: File | null;
    key: string;
  } | null>(null);
  const focusRef = useRef<TransferNoticeField | "alert" | "receipt" | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const withdrawRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const id = (name: string) => `${uid}-${name}`;
  const focusIds: Record<TransferNoticeField, string> = {
    charges: id("charges"),
    paidOn: id("paidOn"),
    evidence: id("trackingKey"),
    trackingKey: id("trackingKey"),
    receipt: id("receipt"),
  };

  /** Los campos se bloquean al enviar: el foco se mueve cuando ya se liberaron. */
  useEffect(() => {
    if (busy || !focusRef.current) return;
    const target = focusRef.current;
    focusRef.current = null;
    if (target === "alert") alertRef.current?.focus();
    else focusById(focusIds[target]);
  });

  const setSending = (next: boolean) => {
    sendingRef.current = next;
    setBusy(next);
    onBusyChange(next);
  };

  const selected = rows.filter(
    (row) =>
      values.invoiceIds.includes(row.id) && !unavailable.includes(row.id),
  );
  const receipt = values.receipt;
  const isNotFound = notice?.status === "not_found";
  const submitLabel = !notice
    ? copy.send
    : isNotFound
      ? copy.resend
      : copy.save;
  const failedText =
    notice && !isNotFound ? errorCopy.saveFailed : errorCopy.sendFailed;
  const description =
    notice?.status === "other_amount" && notice.receivedAmountCents != null
      ? copy.descriptionOtherAmount(
          formatBillingPriceCents(notice.receivedAmountCents),
        )
      : copy.description;
  /** Al avisar: lo no encontrado se corrige, no se avisa de nuevo. */
  const notFound = notice ? [] : notFoundInvoices(invoices);

  const patch = (
    next: Partial<TransferNoticeFormValues>,
    ...clear: TransferNoticeField[]
  ) => {
    setValues((current) => ({ ...current, ...next }));
    setErrors((current) => {
      const rest = { ...current };
      for (const field of clear) delete rest[field];
      return rest;
    });
  };

  const toggle = (invoiceId: string, checked: boolean) =>
    patch(
      {
        invoiceIds: checked
          ? [...values.invoiceIds, invoiceId]
          : values.invoiceIds.filter((item) => item !== invoiceId),
      },
      "charges",
    );

  const pickReceipt = (file: File | undefined) => {
    if (!file || busy) return;
    if (!isReceiptAccepted(file)) {
      setErrors((current) => ({
        ...current,
        receipt: errorCopy.receiptInvalid,
      }));
      focusRef.current = "receipt";
      return;
    }
    patch({ receipt: { kind: "new", file } }, "receipt", "evidence");
    setReceiptStatus(copy.receiptReady(file.name));
    focusRef.current = "receipt";
  };

  const removeReceipt = () => {
    patch({ receipt: { kind: "none" } }, "receipt");
    setReceiptStatus(copy.receiptRemoved);
    focusRef.current = "receipt";
  };

  const dropReceipt = (event: DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    pickReceipt(event.dataTransfer.files[0]);
  };

  /** La misma llave mientras no cambie el contenido, también tras un corte. */
  const idempotencyKeyFor = (content: string, file: File | null): string => {
    const last = attemptRef.current;
    if (last && last.content === content && last.file === file) return last.key;
    const key = crypto.randomUUID();
    attemptRef.current = { content, file, key };
    return key;
  };

  const showRejectedCharges = async (ids: string[], message: string) => {
    const fresh = await refresh();
    const live = fresh
      ? eligibleInvoices(fresh.invoices, notice?.id ?? null)
      : rows;
    const known = new Set(rows.map((row) => row.id));
    /** El señalado se queda a la vista, con su motivo, aunque ya no se pueda marcar. */
    setRows([
      ...rows.flatMap(
        (row) =>
          live.find((item) => item.id === row.id) ??
          (ids.includes(row.id) ? row : []),
      ),
      ...live.filter((item) => !known.has(item.id)),
    ]);
    setUnavailable(
      ids.filter((item) => !live.some((invoice) => invoice.id === item)),
    );
    setValues((current) => ({
      ...current,
      invoiceIds: current.invoiceIds.filter(
        (item) =>
          !ids.includes(item) && live.some((invoice) => invoice.id === item),
      ),
    }));
    if (rows.some((row) => ids.includes(row.id))) {
      setRejected({ ids, message });
    } else {
      setErrors({ charges: message });
    }
    focusRef.current = "charges";
  };

  const showBlocked = async (text: string) => {
    setAlert({ text, blocked: true });
    focusRef.current = "alert";
    await refresh();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sendingRef.current || alert?.blocked) return;
    const sent: TransferNoticeFormValues = {
      ...values,
      invoiceIds: selected.map((row) => row.id),
      trackingKey: cleanTrackingKey(values.trackingKey),
    };
    const nextErrors = validateTransferNotice(sent, getTodayString());
    setValues(sent);
    setErrors(nextErrors);
    setRejected({ ids: [], message: "" });
    setAlert(null);
    const first = TRANSFER_NOTICE_FIELDS.find((field) => nextErrors[field]);
    if (first) {
      focusRef.current = first;
      return;
    }

    setSending(true);
    const file = sent.receipt.kind === "new" ? sent.receipt.file : null;
    const receiptAction = receiptActionFor(sent.receipt);
    const input = {
      invoiceIds: sent.invoiceIds,
      paidOn: sent.paidOn,
      trackingKey: sent.trackingKey || null,
      receipt: file,
      idempotencyKey: idempotencyKeyFor(
        JSON.stringify([
          [...sent.invoiceIds].sort(),
          sent.paidOn,
          sent.trackingKey,
          receiptAction,
        ]),
        file,
      ),
    };
    try {
      const result = notice
        ? await correct.mutateAsync({
            ...input,
            noticeId: notice.id,
            expectedVersion: notice.version,
            receiptAction,
          })
        : await create.mutateAsync(input);
      const noticeId = result?.id ?? notice?.id;
      onFinished(noticeId ? transferNoticeAlertId(noticeId) : "");
    } catch (error) {
      const failure = resolveTransferNoticeFailure(error, noticesEnabled);
      if (failure.kind === "field") {
        setErrors({ [failure.field]: failure.message });
        focusRef.current = failure.field;
      } else if (failure.kind === "charges") {
        await showRejectedCharges(failure.invoiceIds, failure.message);
      } else if (failure.kind === "blocked") {
        await showBlocked(failure.message);
      } else {
        setAlert({ text: failedText, blocked: false });
        focusRef.current = "alert";
      }
    } finally {
      setSending(false);
    }
  };

  const handleWithdraw = async () => {
    if (!notice || sendingRef.current) return;
    setWithdrawError(null);
    setSending(true);
    try {
      await withdraw.mutateAsync({
        noticeId: notice.id,
        expectedVersion: notice.version,
      });
      setWithdrawOpen(false);
      onFinished(REPORT_TRANSFER_ID);
    } catch (error) {
      const failure = resolveTransferNoticeFailure(error, noticesEnabled);
      if (failure.kind === "blocked") {
        await showBlocked(failure.message);
        setWithdrawOpen(false);
      } else {
        setWithdrawError(errorCopy.withdrawFailed);
      }
    } finally {
      setSending(false);
    }
  };

  const describedBy = (...ids: Array<string | false | undefined>) =>
    ids.filter(Boolean).join(" ") || undefined;
  const evidenceErrorId = `${id("evidence")}-error`;
  const keyInvalid = Boolean(errors.trackingKey || errors.evidence);
  const receiptInvalid = Boolean(errors.receipt || errors.evidence);
  const receiptDescribedBy = describedBy(
    errors.evidence && evidenceErrorId,
    errors.receipt && `${id("receipt")}-error`,
  );

  const renderCharge = (row: BillingArrearsInvoice) => {
    const gone = unavailable.includes(row.id);
    const message = rejected.ids.includes(row.id) ? rejected.message : null;
    const boxId = id(`charge-${row.id}`);
    return (
      <li key={row.id} className="space-y-1">
        <Label
          htmlFor={boxId}
          className={cn(
            "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 font-normal",
            message && "border-destructive",
            (gone || busy) && "cursor-not-allowed",
          )}
        >
          <Checkbox
            id={boxId}
            checked={!gone && values.invoiceIds.includes(row.id)}
            disabled={busy || gone}
            aria-describedby={message ? `${boxId}-error` : undefined}
            onCheckedChange={(checked) => toggle(row.id, checked === true)}
          />
          <span className="min-w-0 flex-1 space-y-1">
            <span className="block text-sm">
              {formatBillingPeriodKeyLong(row.periodKey)}
            </span>
            {row.folio ? (
              <span className="block font-mono text-xs text-muted-foreground">
                {row.folio}
              </span>
            ) : null}
          </span>
          <span className="shrink-0 font-mono text-sm">
            {formatBillingPriceCents(row.amountDueCents)}
          </span>
        </Label>
        <FieldInlineError fieldId={boxId} message={message ?? undefined} />
      </li>
    );
  };

  const renderReceipt = (value: TransferReceiptValue) => {
    if (value.kind === "none") {
      return (
        <button
          type="button"
          id={focusIds.receipt}
          disabled={busy}
          aria-describedby={describedBy(
            id("receipt-hint"),
            receiptDescribedBy,
          )}
          aria-labelledby={`${id("receipt-label")} ${id("receipt-cta")}`}
          className={cn(
            "flex w-full cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-4",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            "disabled:cursor-not-allowed disabled:opacity-50",
            receiptInvalid
              ? "border-destructive"
              : dragOver
                ? "border-primary bg-primary/5"
                : "border-border hover:border-primary/50",
          )}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={dropReceipt}
        >
          <Upload className="h-4 w-4" aria-hidden />
          <span id={id("receipt-cta")} className="text-sm">
            {copy.upload}
          </span>
          <span
            id={id("receipt-hint")}
            className="text-xs text-muted-foreground"
          >
            {copy.uploadHint}
          </span>
        </button>
      );
    }
    const name = value.kind === "new" ? value.file.name : value.name;
    const size = value.kind === "new" ? value.file.size : value.size;
    return (
      <div
        className={cn(
          "flex min-h-11 items-center gap-2 rounded-lg border pl-3 pr-1",
          receiptInvalid && "border-destructive",
        )}
      >
        <FileText className="h-4 w-4 shrink-0" aria-hidden />
        {/* Completo y en varios renglones: en un atributo llegaría a Sentry. */}
        <span className="min-w-0 flex-1 py-2 text-sm [overflow-wrap:anywhere]">
          {name}
        </span>
        {size != null ? (
          <span className="shrink-0 text-xs text-muted-foreground">
            {formatReceiptSize(size)}
          </span>
        ) : null}
        <Button
          type="button"
          id={focusIds.receipt}
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0"
          aria-label={copy.removeReceipt}
          aria-describedby={receiptDescribedBy}
          disabled={busy}
          onClick={removeReceipt}
        >
          <X className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    );
  };

  return (
    <>
      <SheetHeader className="shrink-0 space-y-1 border-b px-4 py-5 pr-14 text-left sm:px-6">
        <SheetTitle
          id={id("title")}
          tabIndex={-1}
          data-transfer-sheet-title=""
          className="text-xl focus:outline-none"
        >
          {notice ? copy.titleCorrect : copy.titleCreate}
        </SheetTitle>
        <SheetDescription>{description}</SheetDescription>
      </SheetHeader>

      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
          <div
            role="group"
            id={focusIds.charges}
            tabIndex={-1}
            aria-labelledby={id("charges-label")}
            aria-describedby={
              errors.charges ? `${focusIds.charges}-error` : undefined
            }
            className="space-y-2 outline-none"
          >
            <p id={id("charges-label")} className="text-sm font-medium">
              {copy.charges}
            </p>
            <FieldInlineError
              fieldId={focusIds.charges}
              message={errors.charges}
            />
            <ul className="space-y-2">{rows.map(renderCharge)}</ul>
            <div
              className="flex items-baseline justify-between gap-3 px-3 text-sm font-semibold"
              aria-live="polite"
              aria-atomic="true"
              data-testid="transfer-notice-total"
            >
              <span>{copy.total}</span>{" "}
              <span className="font-mono">
                {formatBillingPriceCents(sumAmountDueCents(selected))}
              </span>
            </div>
            <p className={HINT_CLASS}>
              {copy.totalHint}{" "}
              <a
                className="text-foreground underline underline-offset-4"
                href={`mailto:${billingCopy.contact.email}`}
              >
                {copy.totalContact}
              </a>
            </p>
            {notFound.length > 0 ? (
              <p className={HINT_CLASS}>
                {copy.alsoNotFound(chargeMonths(notFound), notFound.length > 1)}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={focusIds.paidOn} className="block">
              {copy.paidOn}
            </Label>
            <DateField
              id={focusIds.paidOn}
              value={values.paidOn}
              max={getTodayString()}
              disabled={busy}
              error={Boolean(errors.paidOn)}
              aria-describedby={
                errors.paidOn ? `${focusIds.paidOn}-error` : undefined
              }
              className="h-11 max-w-56 sm:h-10"
              onChange={(paidOn) => patch({ paidOn }, "paidOn")}
            />
            <FieldInlineError
              fieldId={focusIds.paidOn}
              message={errors.paidOn}
            />
          </div>

          <div
            role="group"
            aria-labelledby={id("evidence-label")}
            aria-describedby={id("evidence-hint")}
            className="space-y-4 border-t pt-5"
          >
            <div className="space-y-1">
              <p id={id("evidence-label")} className="text-sm font-semibold">
                {copy.evidence}
              </p>
              <p id={id("evidence-hint")} className={HINT_CLASS}>
                {copy.evidenceHint}
              </p>
              <FieldInlineError
                fieldId={id("evidence")}
                message={errors.evidence}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={focusIds.trackingKey} className="block">
                {copy.trackingKey}
              </Label>
              <Input
                id={focusIds.trackingKey}
                value={values.trackingKey}
                placeholder={copy.trackingKeyPlaceholder}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={busy}
                error={keyInvalid}
                aria-invalid={keyInvalid}
                aria-describedby={describedBy(
                  errors.evidence && evidenceErrorId,
                  errors.trackingKey && `${focusIds.trackingKey}-error`,
                  id("key-hint"),
                )}
                className="h-11 font-mono sm:h-10"
                onChange={(event) =>
                  patch(
                    { trackingKey: event.target.value },
                    "trackingKey",
                    "evidence",
                  )
                }
              />
              <FieldInlineError
                fieldId={focusIds.trackingKey}
                message={errors.trackingKey}
              />
              <p id={id("key-hint")} className={HINT_CLASS}>
                {copy.trackingKeyHint}
              </p>
            </div>

            <div className="space-y-1.5">
              <p id={id("receipt-label")} className="text-sm font-medium">
                {copy.receipt}
              </p>
              {renderReceipt(receipt)}
              <FieldInlineError
                fieldId={focusIds.receipt}
                message={errors.receipt}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept={RECEIPT_ACCEPT}
                className="hidden"
                tabIndex={-1}
                aria-hidden
                data-testid="transfer-receipt-input"
                onChange={(event) => {
                  pickReceipt(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <span className="sr-only" role="status">
                {receiptStatus}
              </span>
            </div>
          </div>

          {notice?.status === "in_review" ? (
            <Button
              ref={withdrawRef}
              type="button"
              variant="link"
              className="h-auto min-h-11 p-0 text-foreground underline sm:min-h-8"
              disabled={busy || alert?.blocked}
              onClick={() => {
                setWithdrawError(null);
                setWithdrawOpen(true);
              }}
            >
              {billingCopy.transferNotice.withdraw.cta}
            </Button>
          ) : null}
        </div>

        {alert ? (
          <div className="shrink-0 border-t px-4 py-3 sm:px-6">
            <Alert
              ref={alertRef}
              tabIndex={-1}
              variant={alert.blocked ? "warning" : "destructive"}
              className="outline-none [&>svg]:mt-0.5 [&>svg]:self-start"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden />
              <AlertDescription>{alert.text}</AlertDescription>
            </Alert>
          </div>
        ) : null}

        <SheetFooter className="shrink-0 flex-row gap-2 border-t px-4 py-3 sm:space-x-0 sm:px-6">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1 sm:min-h-9 sm:flex-none"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {copy.cancel}
          </Button>
          <Button
            type="submit"
            className="relative min-h-11 flex-1 sm:min-h-9 sm:flex-none"
            disabled={busy || alert?.blocked}
            aria-busy={busy}
          >
            {/* El texto conserva el ancho del botón mientras trabaja. */}
            <span className={cn(busy && "opacity-0")}>{submitLabel}</span>
            {busy ? (
              <Loader2 className="absolute animate-spin" aria-hidden />
            ) : null}
          </Button>
        </SheetFooter>
      </form>

      {notice ? (
        <WithdrawTransferNoticeDialog
          open={withdrawOpen}
          onOpenChange={setWithdrawOpen}
          several={hasSeveralPending(notice)}
          cardWillResume={notice.cardWillResume}
          busy={busy}
          error={withdrawError}
          onConfirm={() => void handleWithdraw()}
          onClosed={() => (alertRef.current ?? withdrawRef.current)?.focus()}
        />
      ) : null}
    </>
  );
}

/** Hoja para avisar una transferencia o corregir un aviso. */
export function TransferNoticeSheet({
  open,
  onOpenChange,
  ...form
}: TransferNoticeSheetProps) {
  const busyRef = useRef(false);
  const openerRef = useRef<Element | null>(null);
  const focusAfterRef = useRef<string | null>(null);
  const refresh = useRefreshTransferCharges();

  const requestClose = (next: boolean) => {
    if (busyRef.current) return;
    /** Un envío sin respuesta pudo llegar: la página se vuelve a leer. */
    if (!next) void refresh();
    onOpenChange(next);
  };

  return (
    <Sheet modal open={open} onOpenChange={requestClose}>
      <SheetContent
        side="right"
        className={cn(
          "flex h-full w-full flex-col gap-0 p-0 sm:max-w-lg",
          "[&>button]:right-2 [&>button]:top-3 [&>button]:inline-flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center",
        )}
        data-testid="billing-transfer-notice-sheet"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          openerRef.current = document.activeElement;
          focusAfterRef.current = null;
          (event.currentTarget as HTMLElement | null)
            ?.querySelector<HTMLElement>("[data-transfer-sheet-title]")
            ?.focus();
        }}
        /** Un clic fuera no descarta lo escrito. */
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const opener = openerRef.current;
          if (focusAfterRef.current !== null) {
            if (focusAfterRef.current && focusById(focusAfterRef.current)) {
              return;
            }
          } else if (opener instanceof HTMLElement && opener.isConnected) {
            opener.focus();
            return;
          }
          focusById(billingCopy.paymentMethods.howYouPayAnchor);
        }}
      >
        <TransferNoticeForm
          {...form}
          onOpenChange={requestClose}
          onBusyChange={(busy) => {
            busyRef.current = busy;
          }}
          onFinished={(focusId) => {
            focusAfterRef.current = focusId;
            onOpenChange(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
