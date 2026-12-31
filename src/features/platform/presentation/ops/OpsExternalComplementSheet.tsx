/**
 * Complemento que alguien hace a mano: con qué datos, para cuándo y con qué folio quedó. Se abre desde
 * Hoy, el detalle del cobro, el cierre del mes, la ficha de la cuenta y Registrar pago.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { isUnconfirmedRequest } from "@shared/api/sendOnce";
import { useToast } from "@shared/hooks";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import {
  useCaptureExternalFolio,
  useCheckExternalComplementSat,
  useExternalComplement,
  useVoidExternalFolio,
} from "../../application/hooks/usePlatformExternalComplements";
import type {
  CoexistingComplement,
  CoexistingSatStatus,
  ExternalComplementDetail,
  ExternalFolioVoidCause,
} from "../../domain/externalComplements";
import { closeExternalCopy } from "../copy/closeExternalCopy";
import {
  captureExternalFolioSchema,
  voidExternalFolioSchema,
  type CaptureExternalFolioFormData,
  type VoidExternalFolioFormData,
  type VoidExternalFolioInput,
} from "../validation";
import { joinFolios, SUM_MISMATCH } from "./externalCloseErrors";
import { complementTerm, confirmedResponsible } from "./externalCloseNotes";
import {
  cancelledComplementNotices,
  complementDataOf,
  complementDataText,
  complementReviewOf,
  paidOnDay,
} from "./externalComplementForm";
import { formatCollectionsCents, formatDeadlineDay } from "./opsCollectionsCopy";
import { hasResponsible, opsExternalComplementCopy as copy } from "./opsExternalComplementCopy";
import { OpsDataRows, OpsExternalComplementData } from "./OpsExternalComplementData";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { formatTodayTime } from "./opsTodayCopy";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import { parseAmountToCents, todayMexicoCity } from "./registerPaymentForm";
import {
  OpsAlert,
  OpsBadge,
  OpsButton,
  OpsCheckbox,
  OpsFieldError,
  OpsInput,
  OpsLabel,
  OpsRadio,
  OpsTextarea,
} from "./ui";
import { OpsProductChip } from "./ui/OpsProductChip";

const FORM = "ops-external-folio-form";
const field = (name: string) => `ops-external-folio-${name}`;
const NOTICE = field("sat");
const EMPTY_FOLIO: CaptureExternalFolioFormData = {
  uuid: "",
  issuedOn: "",
  amount: "",
  issuedByName: "",
  filesLocation: "",
  confirmed: false,
};
const EMPTY_VOID: VoidExternalFolioInput = { cause: null, reason: "" };
const CAUSES: readonly ExternalFolioVoidCause[] = ["capture_error", "complement_invalid"];

/** Campo del formulario que corresponde a `details.field` de la API. */
const FOLIO_FIELD: Record<string, keyof CaptureExternalFolioFormData> = {
  uuid: "uuid",
  issued_on: "issuedOn",
  issued_by_name: "issuedByName",
  files_location: "filesLocation",
  amount_cents: "amount",
  confirmed: "confirmed",
};

const errorField = (error: unknown): string => {
  const name = isApiError(error) ? error.details?.field : undefined;
  return typeof name === "string" ? name : "";
};

/** El del sistema sigue vigente en lo guardado: el hecho a mano no se rehace sin un contador. */
const isActive = (ours: CoexistingComplement | null): boolean =>
  ours !== null && ours.status !== "cancelled";

/** El SAT cambió entre abrir la captura y guardar. */
function changedInSat(error: unknown): CoexistingSatStatus | null {
  if (!isApiError(error) || error.code !== "SAAS_CFDI_COEXISTING_COMPLEMENT_NOT_VALID") return null;
  const status = error.details?.sat_status;
  return status === "cancelled" || status === "in_process" ? status : "unconfirmed";
}

function sumMismatch(error: unknown): string | null {
  if (!isApiError(error) || error.code !== "SAAS_CFDI_COMPLEMENTS_SUM_MISMATCH") return null;
  const { sum_cents: sum, paid_cents: paid } = error.details ?? {};
  return typeof sum === "number" && typeof paid === "number"
    ? copy.coexists.sumMismatch(formatCollectionsCents(sum), formatCollectionsCents(paid))
    : null;
}

export interface OpsExternalComplementSheetProps {
  /** null = cerrada. */
  complementId: string | null;
  onClose: () => void;
  canMutate: boolean;
}

export function OpsExternalComplementSheet({ complementId, onClose, canMutate }: OpsExternalComplementSheetProps) {
  // Cada apertura empieza limpia; al cerrar conserva el contenido mientras termina la animación.
  const [shown, setShown] = useState<{ id: string; open: boolean; session: number } | null>(null);
  const open = complementId !== null;
  if (open && (!shown?.open || shown.id !== complementId)) {
    setShown({ id: complementId, open: true, session: (shown?.session ?? 0) + 1 });
  } else if (!open && shown?.open) {
    setShown({ ...shown, open: false });
  }
  if (!shown) return null;
  return (
    <ComplementSheetSession key={shown.session} id={shown.id} open={open} onClose={onClose} canMutate={canMutate} />
  );
}

function PendingText({ complement, canMutate }: { complement: ExternalComplementDetail; canMutate: boolean }) {
  const { invoiceCount: n, responsibleName, deadline, replacesUuid, status, daysLeft, coexistsWith: ours } = complement;
  const active = isActive(ours);
  const cancelledNotices = cancelledComplementNotices(complement);
  const text = copy.pending;
  const day = deadline ? <strong className="font-semibold">{formatDeadlineDay(deadline)}</strong> : null;
  return (
    <>
      {status === "overdue" && deadline ? (
        <OpsAlert tone="danger" title={copy.overdue.title(deadline)}>
          {active ? null : copy.overdue.body(paidOnDay(complement))}
        </OpsAlert>
      ) : null}
      {status === "due_soon" ? <OpsAlert tone="warn" title={copy.dueSoon(daysLeft ?? 0)} /> : null}
      <p className="m-0 text-[14.5px] [overflow-wrap:anywhere]">
        {ours && active ? (
          closeExternalCopy.folioMissing(ours.uuid, complementTerm(deadline, daysLeft), canMutate, "del sistema")
        ) : ours ? (
          // Debe incluir todas las facturas de ese pago, no solo la hecha por fuera.
          closeExternalCopy.pendingComplement(
            confirmedResponsible(complement),
            complementTerm(deadline, daysLeft),
            responsibleName,
            { issuer: "El sistema", closedBy: (name) => (name ? text.closedBy(name) : "") },
          )
        ) : hasResponsible(complement) ? (
          <>
            <strong className="font-semibold">{responsibleName}</strong>
            {text.named(n)}
            {day}.{canMutate ? text.capture : null}
          </>
        ) : (
          <>
            {text.assumed(n)}
            {day}.{responsibleName ? text.closedBy(responsibleName) : null}
            {canMutate ? text.captureAssumed : null}
          </>
        )}
      </p>
      {cancelledNotices.map((notice) => (
        <p key={notice} className="m-0 text-[14.5px] [overflow-wrap:anywhere]">
          {notice}
        </p>
      ))}
      {replacesUuid && !ours && cancelledNotices.length === 0 ? (
        <p className="m-0 text-[14.5px] [overflow-wrap:anywhere]">
          {copy.replaces[0]}
          <span className="ops-font-mono text-[13.5px]">{replacesUuid}</span>
          {copy.replaces[1]}
        </p>
      ) : null}
      {ours ? (
        <OpsExternalComplementData data={complementReviewOf(complement)} testId="ops-external-complement-review" />
      ) : (
        <OpsExternalComplementData data={complementDataOf(complement)} />
      )}
    </>
  );
}

/** Cómo está el del sistema en el SAT, y si eso deja capturar el hecho a mano. */
function SatNotice({
  sat,
  ours,
  complement,
}: {
  sat: CoexistingSatStatus;
  ours: CoexistingComplement;
  complement: ExternalComplementDetail;
}) {
  const text = copy.coexists;
  const term = complementTerm(complement.deadline, complement.daysLeft);
  return (
    <div id={NOTICE} tabIndex={-1} className="outline-none [overflow-wrap:anywhere]">
      {sat === "valid" ? (
        <OpsAlert tone="notice">
          {text.valid.before}
          <span className="ops-font-mono whitespace-nowrap">{ours.uuid}</span>
          {text.valid.amount}
          <span className="whitespace-nowrap">{formatCollectionsCents(ours.amountCents)}</span>
          {text.valid.folios(joinFolios(ours.coveredFolios))}
        </OpsAlert>
      ) : sat === "cancelled" ? (
        <OpsAlert tone="warn">{text.cancelled(ours.uuid, joinFolios(ours.coveredFolios))}</OpsAlert>
      ) : sat === "in_process" ? (
        <OpsAlert tone="danger">{text.inProcess(ours.uuid, term)}</OpsAlert>
      ) : (
        <OpsAlert tone="warn">{text.unconfirmed(ours.uuid, term)}</OpsAlert>
      )}
    </div>
  );
}

function CapturedFolio({ folio }: { folio: NonNullable<ExternalComplementDetail["currentFolio"]> }) {
  const text = copy.captured;
  const capturedOn = folio.capturedAt
    ? `${formatDeadlineDay(todayMexicoCity(new Date(folio.capturedAt)))}, ${formatTodayTime(folio.capturedAt)}`
    : null;
  return (
    <>
      <OpsBadge tone="ok" className="self-start">{text.badge}</OpsBadge>
      <OpsDataRows
        rows={[
          { label: text.uuid, value: folio.uuid, mono: true },
          { label: text.issuedOn, value: folio.issuedOn ? formatDeadlineDay(folio.issuedOn) : "" },
          { label: text.issuedBy, value: folio.issuedByName ?? "" },
          { label: text.files, value: folio.filesLocation ?? "" },
          { label: text.capturedBy, value: [folio.capturedByName, capturedOn].filter(Boolean).join(" · ") },
        ].filter((r) => r.value)}
      />
    </>
  );
}

function ComplementSheetSession({
  id,
  open,
  onClose,
  canMutate,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  canMutate: boolean;
}) {
  const { toast } = useToast();
  const stacked = useMediaQuery("(max-width: 639px)");
  const products = useOpsProductScope()?.products ?? OPS_PRODUCT_FALLBACK;
  const query = useExternalComplement(id, open);
  const complement = query.data;
  const capture = useCaptureExternalFolio();
  const remove = useVoidExternalFolio();
  const checkSat = useCheckExternalComplementSat();
  const pending = capture.isPending || remove.isPending;
  const [view, setView] = useState<"data" | "capture" | "void">("data");
  const [apiError, setApiError] = useState<string | null>(null);
  // `isPending` llega un render tarde: el segundo clic no debe enviar otra vez.
  const submitting = useRef(false);

  // La API ya consideró el pago y cada factura; sin ese dato, manda el día del pago.
  const ours = complement?.coexistsWith ?? null;
  // Lo que respondió el SAT al abrir la captura; null = todavía no responde.
  const [checked, setChecked] = useState<CoexistingSatStatus | null>(null);
  const satRun = useRef(0);
  const sat = ours?.status === "cancelled" ? "cancelled" : checked;

  const issuedOnMin = complement ? (complement.issuedOnMin ?? paidOnDay(complement)) : null;
  const folioForm = useForm<CaptureExternalFolioFormData>({
    resolver: zodResolver(captureExternalFolioSchema(issuedOnMin, todayMexicoCity(), ours !== null && sat === "valid")),
    defaultValues: EMPTY_FOLIO,
  });
  const voidForm = useForm<VoidExternalFolioInput, unknown, VoidExternalFolioFormData>({
    resolver: zodResolver(voidExternalFolioSchema),
    defaultValues: EMPTY_VOID,
  });

  // Al cambiar de vista el botón que tenía el foco ya no existe; al fallar, el error está arriba.
  const topRef = useRef<HTMLDivElement>(null);
  const focusAfterRender = useRef<string | null>(null);
  useEffect(() => {
    const target = focusAfterRender.current;
    if (target === null) return;
    focusAfterRender.current = null;
    (target === "" ? topRef.current : document.getElementById(target))?.focus();
  });

  // La API anterior no tiene esta ruta: no es un error que la persona pueda resolver.
  const { error } = query;
  const missingRoute = isApiError(error) && error.status === 404 && error.code !== "SAAS_EXTERNAL_COMPLEMENT_NOT_FOUND";
  useEffect(() => {
    if (open && missingRoute) onClose();
  }, [open, missingRoute, onClose]);

  const show = (next: typeof view, focus = "") => {
    satRun.current += 1;
    setApiError(null);
    setView(next);
    focusAfterRender.current = focus;
  };

  /** El aviso manda: la casilla se marca después de leerlo. */
  const showSat = (status: CoexistingSatStatus) => {
    folioForm.resetField("confirmed", { defaultValue: false });
    setChecked(status);
    focusAfterRender.current = NOTICE;
  };

  const askSat = async () => {
    satRun.current += 1;
    const run = satRun.current;
    setChecked(null);
    focusAfterRender.current = "";
    const status = await checkSat.mutateAsync(id).then(
      (result) => result.sat,
      () => "unconfirmed" as const,
    );
    // Se salió de la captura mientras tanto.
    if (satRun.current === run) showSat(status);
  };

  const openCapture = (current: ExternalComplementDetail) => {
    // Lo escrito antes de «Volver» se conserva.
    if (!folioForm.formState.isDirty) {
      folioForm.reset({
        ...EMPTY_FOLIO,
        issuedByName: hasResponsible(current) ? (current.responsibleName ?? "") : "",
      });
    }
    show("capture", field("uuid"));
    if (isActive(current.coexistsWith)) void askSat();
    else if (current.coexistsWith) showSat("cancelled");
  };

  const send = async (request: () => Promise<void>, onFieldError: (name: string, message: string, failure: unknown) => boolean) => {
    if (submitting.current) return;
    submitting.current = true;
    setApiError(null);
    try {
      await request();
    } catch (failure) {
      const message = isUnconfirmedRequest(failure) ? copy.networkError : getErrorMessage(failure);
      if (!onFieldError(errorField(failure), message, failure)) {
        setApiError(message);
        focusAfterRender.current = "";
      }
    } finally {
      submitting.current = false;
    }
  };

  const onCapture = folioForm.handleSubmit((values) =>
    send(
      async () => {
        await capture.mutateAsync({
          complementId: id,
          expectedVersion: complement!.version,
          uuid: values.uuid.toUpperCase(),
          issuedOn: values.issuedOn,
          issuedByName: values.issuedByName,
          filesLocation: values.filesLocation,
          ...(ours && sat === "valid" ? { amountCents: parseAmountToCents(values.amount)! } : {}),
        });
        toast({ ...copy.capture.success, variant: "success" });
        folioForm.reset();
        show("data");
      },
      (name, message, failure) => {
        const changed = changedInSat(failure);
        if (ours && changed) {
          showSat(changed);
          return true;
        }
        const mismatch = sumMismatch(failure);
        if (mismatch) {
          folioForm.setError("amount", { type: SUM_MISMATCH, message: mismatch }, { shouldFocus: true });
          return true;
        }
        const target = FOLIO_FIELD[name];
        if (!target) return false;
        folioForm.setError(target, { message }, { shouldFocus: true });
        return true;
      },
    ),
  );

  const onVoid = voidForm.handleSubmit(({ cause, reason }) =>
    send(
      async () => {
        const detail = await remove.mutateAsync({
          complementId: id,
          folioId: complement!.currentFolio!.id,
          expectedVersion: complement!.version,
          cause,
          reason,
        });
        toast({
          ...(cause === "complement_invalid" && isActive(ours) ? copy.coexists.voided : copy.void.causes[cause].success),
          variant: "success",
        });
        voidForm.reset(EMPTY_VOID);
        if (cause === "capture_error") openCapture(detail);
        else show("data");
      },
      (name, message) => {
        if (name !== "cause" && name !== "reason") return false;
        voidForm.setError(name, { message }, { shouldFocus: true });
        return true;
      },
    ),
  );

  const copyData = async () => {
    try {
      await navigator.clipboard.writeText(complementDataText(complement!));
      toast({ title: copy.copied, variant: "success" });
    } catch {
      toast({ ...copy.copyFailed, variant: "error" });
    }
  };

  let body: ReactNode;
  /** El principal, al final; en móvil va primero, también para el tabulador. */
  let actions: ReactNode[] = [];
  if (!complement) {
    body = query.isError ? (
      <OpsEmptyState
        variant="error"
        title={isApiError(error) && error.code ? getErrorMessage(error) : copy.error}
        panel={false}
        action={
          <OpsButton variant="outline" size="sm" onClick={() => void query.refetch()}>
            {copy.retry}
          </OpsButton>
        }
      />
    ) : (
      <OpsEmptyState variant="loading" title={copy.loading} panel={false} />
    );
  } else if (view === "capture") {
    const canCapture = !ours || sat === "valid" || sat === "cancelled";
    body = (
      <>
        {!ours ? null : sat ? (
          <SatNotice sat={sat} ours={ours} complement={complement} />
        ) : (
          <p className="m-0 text-[13px] ops-text-muted">{copy.coexists.checking}</p>
        )}
        {ours && canCapture ? (
          <OpsExternalComplementData data={complementReviewOf(complement)} testId="ops-external-complement-review" />
        ) : null}
        {canCapture ? (
          <CaptureFields
            form={folioForm}
            count={complement.invoiceCount}
            issuedOnMin={issuedOnMin}
            coexists={ours && (sat === "valid" || sat === "cancelled") ? { ours, sat } : null}
            onSubmit={onCapture}
          />
        ) : null}
      </>
    );
  } else if (view === "void" && complement.currentFolio) {
    body = (
      <VoidFields
        form={voidForm}
        uuid={complement.currentFolio.uuid}
        deadline={complement.deadline}
        coexists={isActive(ours)}
        onSubmit={onVoid}
      />
    );
  } else if (complement.currentFolio) {
    body = <CapturedFolio folio={complement.currentFolio} />;
    if (canMutate) {
      actions = [
        <OpsButton key="void" variant="outline" onClick={() => show("void", field("capture_error"))}>
          {copy.void.submit}
        </OpsButton>,
      ];
    }
  } else {
    body = <PendingText complement={complement} canMutate={canMutate} />;
    actions = [
      // Con esos datos se haría otro complemento incompleto.
      ours ? null : (
        <OpsButton key="copy" variant="outline" onClick={() => void copyData()}>
          {copy.copyData}
        </OpsButton>
      ),
      canMutate ? (
        <OpsButton key="capture" onClick={() => openCapture(complement)}>
          {copy.capture.open}
        </OpsButton>
      ) : null,
    ];
  }
  const editing = Boolean(complement) && (view === "capture" || (view === "void" && complement?.currentFolio));
  if (editing) {
    actions = [
      <OpsButton key="back" variant="ghost" onClick={() => show("data")} disabled={pending}>
        {copy.back}
      </OpsButton>,
      view === "capture" && ours && sat !== "valid" && sat !== "cancelled" ? (
        sat ? (
          <OpsButton key="retry" onClick={() => void askSat()}>
            {copy.retry}
          </OpsButton>
        ) : null
      ) : (
        <OpsButton key="submit" type="submit" form={FORM} loading={pending} disabled={pending}>
          {view === "capture" ? copy.capture.submit : copy.void.submit}
        </OpsButton>
      ),
    ];
  }

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={(next) => {
        // Cerrarla a medio envío escondería el resultado.
        if (!next && !pending) onClose();
      }}
      title={editing && view === "void" ? copy.void.title : copy.title}
      titleClassName="ops-pay-title"
      description={
        complement ? (
          <span className="flex flex-wrap items-center gap-2">
            <span>
              {complement.accountName ? `${complement.accountName} · ` : null}
              <span className="whitespace-nowrap">{copy.invoices(complement.invoiceCount)}</span> ·{" "}
              {formatCollectionsCents(complement.amountCents)}
            </span>
            {complement.productCodes.map((code) => {
              const product = products.find((p) => p.code === code);
              return product ? <OpsProductChip key={code} name={product.name} monogram={product.monogram} /> : null;
            })}
          </span>
        ) : undefined
      }
      contentClassName="ops-pay-sheet"
      testId="ops-external-complement-sheet"
      footer={
        complement ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            {canMutate ? null : (
              <p className="m-0 text-[13px] ops-text-muted sm:mr-auto">{copy.ownerOnly}</p>
            )}
            {stacked ? [...actions].reverse() : actions}
          </div>
        ) : undefined
      }
    >
      <div ref={topRef} tabIndex={-1} className="flex flex-col gap-3.5 outline-none">
        {apiError ? <OpsAlert tone="danger">{apiError}</OpsAlert> : null}
        {body}
      </div>
    </OpsRiskSheetShell>
  );
}

function CaptureFields({
  form,
  count,
  issuedOnMin,
  coexists,
  onSubmit,
}: {
  form: UseFormReturn<CaptureExternalFolioFormData>;
  count: number;
  issuedOnMin: string | null;
  /** El del sistema para ese mismo pago. */
  coexists: { ours: CoexistingComplement; sat: "valid" | "cancelled" } | null;
  onSubmit: () => void;
}) {
  const text = copy.capture;
  const { errors } = form.formState;
  const amount = form.watch("amount");
  // La suma se dice al salir del campo, no con cada tecla.
  const [finishedAmount, setFinishedAmount] = useState<string | null>(null);
  const sumCents = coexists ? coexists.ours.amountCents + (parseAmountToCents(amount) ?? 0) : 0;
  const input = (
    name: "uuid" | "issuedOn" | "amount" | "issuedByName" | "filesLocation",
    { label, hint }: { label: string; hint?: string },
    props: { type?: string; inputMode?: "decimal"; className?: string; maxLength?: number; min?: string; max?: string } = {},
  ) => {
    const id = field(name);
    const message = errors[name]?.message;
    return (
      <div className="ops-pay-field">
        <OpsLabel htmlFor={id}>{label}</OpsLabel>
        <OpsInput
          id={id}
          autoComplete="off"
          {...props}
          {...form.register(name)}
          error={Boolean(message)}
          aria-invalid={Boolean(message)}
          aria-describedby={[hint ? `${id}-hint` : null, message ? `${id}-error` : null].filter(Boolean).join(" ") || undefined}
        />
        {hint ? (
          <p id={`${id}-hint`} className="ops-pay-hint">
            {hint}
          </p>
        ) : null}
        <OpsFieldError fieldId={id} message={message} />
      </div>
    );
  };
  const confirmId = field("confirmed");
  return (
    <form
      id={FORM}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {input("uuid", text.uuid, { className: "ops-font-mono", maxLength: 60 })}
      {input("issuedOn", text.issuedOn, {
        type: "date",
        className: "ops-font-mono sm:max-w-[234px]",
        min: issuedOnMin ?? undefined,
        max: todayMexicoCity(),
      })}
      {coexists?.sat === "valid" ? (
        <>
          <div onBlur={() => setFinishedAmount(amount)}>
            {input(
              "amount",
              { label: closeExternalCopy.complementAmount, hint: closeExternalCopy.complementAmountHelp },
              { inputMode: "decimal", className: "ops-font-mono" },
            )}
            <p
              className="m-0 mt-1.5 text-[13px] empty:hidden"
              aria-live="polite"
              data-testid="ops-external-folio-sum"
            >
              {finishedAmount === amount && !errors.amount && sumCents === coexists.ours.creditPaidCents
                ? copy.coexists.sumMatches(formatCollectionsCents(sumCents))
                : null}
            </p>
          </div>
          {errors.amount?.type === SUM_MISMATCH ? (
            <OpsAlert tone="warn">{copy.coexists.sumMismatchGuide}</OpsAlert>
          ) : null}
        </>
      ) : null}
      {input("issuedByName", text.issuedBy, { maxLength: 120 })}
      {input("filesLocation", text.files, { maxLength: 200 })}
      <div className="flex flex-col gap-1 [&_.ops-check-field]:items-start! [&_.ops-checkbox]:mt-0.5!">
        <OpsCheckbox
          id={confirmId}
          label={
            !coexists
              ? text.confirmed.label(count)
              : coexists.sat === "valid"
                ? copy.coexists.confirmValid
                : copy.coexists.confirmCancelled(joinFolios(coexists.ours.coveredFolios))
          }
          {...form.register("confirmed")}
          aria-invalid={errors.confirmed ? true : undefined}
          aria-describedby={errors.confirmed ? `${confirmId}-error` : undefined}
        />
        <OpsFieldError fieldId={confirmId} className="ml-[26px]" message={errors.confirmed?.message} />
      </div>
    </form>
  );
}

function VoidFields({
  form,
  uuid,
  deadline,
  coexists,
  onSubmit,
}: {
  form: UseFormReturn<VoidExternalFolioInput, unknown, VoidExternalFolioFormData>;
  uuid: string;
  deadline: string | null;
  /** El del sistema sigue vigente. */
  coexists: boolean;
  onSubmit: () => void;
}) {
  const text = copy.void;
  const { errors } = form.formState;
  const cause = form.watch("cause");
  const causeId = field("cause");
  const reasonId = field("reason");
  return (
    <form
      id={FORM}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <OpsDataRows rows={[{ label: copy.captured.uuid, value: uuid, mono: true }]} />
      <fieldset
        className="ops-pay-fieldset [&_.ops-check-field]:min-h-11 sm:[&_.ops-check-field]:min-h-0"
        aria-describedby={errors.cause ? `${causeId}-error` : undefined}
      >
        <legend className="ops-label ops-pay-legend">{text.cause.label}</legend>
        {CAUSES.map((value) => (
          <div key={value} className="flex flex-col gap-1">
            <OpsRadio
              id={field(value)}
              value={value}
              label={text.causes[value].label}
              {...form.register("cause")}
              aria-invalid={errors.cause ? true : undefined}
              aria-describedby={cause === value ? `${field(value)}-help` : undefined}
            />
            {cause === value ? (
              <p id={`${field(value)}-help`} className="m-0 ml-[26px] text-[13px]">
                {value === "complement_invalid" && coexists ? copy.coexists.voidHelp : text.causes[value].help}
              </p>
            ) : null}
          </div>
        ))}
        <OpsFieldError fieldId={causeId} message={errors.cause?.message} />
      </fieldset>
      <div className="ops-pay-field">
        <OpsLabel htmlFor={reasonId}>{text.reason.label}</OpsLabel>
        <OpsTextarea
          id={reasonId}
          rows={2}
          maxLength={500}
          {...form.register("reason")}
          error={Boolean(errors.reason)}
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={errors.reason ? `${reasonId}-hint ${reasonId}-error` : `${reasonId}-hint`}
        />
        <p id={`${reasonId}-hint`} className="ops-pay-hint">
          {text.reason.hint}
        </p>
        <OpsFieldError fieldId={reasonId} message={errors.reason?.message} />
      </div>
      <OpsAlert tone="notice" title={text.consequence.title(deadline)}>
        {text.consequence.body}
      </OpsAlert>
    </form>
  );
}
