/** Libera por hoy una factura sustituta detenida, tras confirmar que no hay otra del mismo cobro. */
import { Fragment, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getErrorMessage, isApiError, isAxiosError } from "@shared/api/interceptors/error-handler";
import { isUnconfirmedRequest, UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { useToast } from "@shared/hooks";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import { formatDate } from "@shared/utils/dateUtils";
import { useReleasePlatformSaasCfdi } from "../../application/hooks/usePlatformSaasCfdi";
import type {
  PlatformSaasCfdiReleasePreview,
  SaasCfdiCancelReason,
  SaasCfdiSearchResult,
} from "../../domain/saasCfdi";
import { platformCopy } from "../copy/platformCopy";
import { releaseCfdiSchema, type ReleaseCfdiFormData } from "../validation";
import { formatCollectionsCents } from "./opsCollectionsCopy";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import { todayMexicoCity } from "./registerPaymentForm";
import {
  OpsAlert,
  OpsButton,
  OpsCheckbox,
  OpsFieldError,
  OpsInput,
  OpsLabel,
  OpsRadio,
  OpsRadioGroup,
  OpsTextarea,
} from "./ui";
import { OpsProductChip } from "./ui/OpsProductChip";

const copy = platformCopy.ar.releaseCfdi;
const held = platformCopy.ar.heldCfdi;
const [TLAMX] = OPS_PRODUCT_FALLBACK;

const EMPTY: ReleaseCfdiFormData = {
  cancelReason: null,
  cancelAckRef: "",
  searchResult: null,
  searchRef: "",
  serviceProof: "",
  noOtherInProgress: false,
  serviceGiven: false,
  dataCorrect: false,
  accountantNotified: false,
};

const REASON_BLOCK: Record<string, string> = {
  "01": held.substitutedReason,
  "04": copy.globalReason,
  unknown: copy.unknownReason,
};

const SEARCH_BLOCK: Record<string, string> = {
  other_active: held.otherActive,
  other_cancelled: copy.otherCancelled,
};

/** Por código del API, al abrir o al confirmar. */
const ERROR_TEXT: Record<string, string> = {
  VALIDATION_ERROR: copy.errors.missingData,
  SAAS_CFDI_NOT_RELEASABLE: copy.errors.notHeld,
  SAAS_CFDI_RELEASE_ORIGINAL_NOT_CANCELLED: copy.errors.originalNotCancelled,
  SAAS_CFDI_STAMP_UNCONFIRMED: copy.errors.stampUnconfirmed,
  SAAS_CFDI_RELEASE_RFC_CHANGED: held.rfcChanged,
  SAAS_CFDI_RELEASE_CHARGE_INACTIVE: copy.errors.chargeInactive,
  SAAS_CFDI_RELEASE_REASON_NOT_ALLOWED: copy.errors.reasonNotAllowed,
  SAAS_CFDI_ALREADY_RELEASED: copy.errors.alreadyReleased,
  SAAS_CFDI_RELEASE_DAY_CHANGED: copy.errors.dayChanged,
  SAAS_CFDI_ACCOUNT_NOT_ENABLED: copy.errors.accountNotEnabled,
  // No todo 403: al propietario sin verificación en dos pasos le responde el API.
  PLATFORM_ROLE_FORBIDDEN: copy.errors.ownerOnly,
};

function releaseErrorText(error: unknown): string {
  if (isUnconfirmedRequest(error)) return UNCONFIRMED_REQUEST_COPY.description;
  // El 401, el 402 y el 403 llegan sin convertir a `ApiError`.
  const code = isAxiosError(error)
    ? error.response?.data?.code
    : isApiError(error)
      ? error.code
      : undefined;
  return ERROR_TEXT[code ?? ""] ?? getErrorMessage(error);
}

const describedBy = (id: string, error?: string) =>
  [`${id}-help`, error ? `${id}-error` : null].filter(Boolean).join(" ");

function Help({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={`${id}-help`} className="m-0 ops-type-caption ops-text-muted">
      {children}
    </p>
  );
}

/** Dónde quedó un comprobante. Aquí no se sube. */
function FileRefField({
  id,
  label,
  help,
  error,
  field,
}: {
  id: string;
  label: string;
  help: string;
  error?: string;
  field: UseFormRegisterReturn;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <OpsLabel htmlFor={id}>{label}</OpsLabel>
      <OpsInput
        id={id}
        autoComplete="off"
        {...field}
        error={Boolean(error)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error)}
      />
      <Help id={id}>{help}</Help>
      <OpsFieldError fieldId={id} message={error} />
    </div>
  );
}

function ChoiceField({
  id,
  label,
  help,
  helpFirst = false,
  options,
  error,
  block,
  field,
}: {
  id: string;
  label: string;
  help: string;
  /** La ayuda dice cómo responder: va antes de las opciones. */
  helpFirst?: boolean;
  options: readonly { value: string; label: string }[];
  error?: string;
  /** Con esta respuesta no se puede liberar. */
  block?: string;
  field: UseFormRegisterReturn;
}) {
  const helpText = <Help id={id}>{help}</Help>;
  return (
    <div className="flex flex-col gap-2">
      <OpsRadioGroup legend={label} aria-describedby={describedBy(id, error)}>
        {helpFirst ? helpText : null}
        {options.map((option) => (
          <OpsRadio
            key={option.value}
            value={option.value}
            label={option.label}
            {...field}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        ))}
        {helpFirst ? null : helpText}
      </OpsRadioGroup>
      <OpsFieldError fieldId={id} message={error} />
      {block ? <OpsAlert tone="danger">{block}</OpsAlert> : null}
    </div>
  );
}

function ConfirmField({
  id,
  label,
  error,
  field,
}: {
  id: string;
  label: string;
  error?: string;
  field: UseFormRegisterReturn;
}) {
  return (
    <div className="flex flex-col gap-1">
      <OpsCheckbox
        id={id}
        label={label}
        {...field}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <OpsFieldError fieldId={id} message={error} />
    </div>
  );
}

/** Motivo con que se canceló la anterior y su acuse. */
function CancelReasonFields({
  reason,
  ackRef,
  block,
}: {
  reason: Pick<ComponentProps<typeof ChoiceField>, "field" | "error">;
  ackRef: Pick<ComponentProps<typeof FileRefField>, "field" | "error">;
  block?: string;
}) {
  return (
    <>
      <ChoiceField
        id="ops-release-reason"
        label={copy.reason}
        help={copy.reasonHelp}
        options={copy.reasons}
        block={block}
        {...reason}
      />
      <FileRefField
        id="ops-release-ack"
        label={copy.ackRef}
        help={copy.ackRefHelp}
        {...ackRef}
      />
    </>
  );
}

function PreviewLine({ preview }: { preview: PlatformSaasCfdiReleasePreview }) {
  const parts: ReactNode[] = [
    preview.legalName,
    preview.rfc ? <span className="ops-font-mono">{preview.rfc}</span> : null,
    preview.totalCents === null ? null : formatCollectionsCents(preview.totalCents),
    preview.paymentMethod ? copy.paymentMethod[preview.paymentMethod] : null,
  ].filter(Boolean);
  return (
    <p className="m-0 break-words rounded-[3px] border border-[var(--ops-border)] bg-[var(--ops-surface)] px-3 py-2.5 text-[13.5px]">
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 ? " · " : null}
          {/* Solo la razón social se parte: «a crédito» y el RFC no. */}
          <span className={part === preview.legalName ? undefined : "whitespace-nowrap"}>{part}</span>
        </Fragment>
      ))}
    </p>
  );
}

export interface OpsReleaseCfdiSheetProps {
  cfdiId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Folio de cobro. */
  folio: string | null;
  accountName: string | null;
  totalCents: number | null;
  /** Con qué datos saldría. */
  preview: PlatformSaasCfdiReleasePreview | null;
  /** Código de lo que hoy impide liberarla. */
  blockedCode: string | null;
}

export function OpsReleaseCfdiSheet({
  cfdiId,
  open,
  onOpenChange,
  folio,
  accountName,
  totalCents,
  preview,
  blockedCode,
}: OpsReleaseCfdiSheetProps) {
  const { toast } = useToast();
  const stacked = useMediaQuery("(max-width: 639px)");
  const [apiError, setApiError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // `isPending` llega un render tarde: el segundo clic no debe enviar otra vez.
  const submitting = useRef(false);
  // El día en que se hizo la búsqueda, no el de enviar: así el API nota que es de ayer.
  const searchDate = useRef("");
  const release = useReleasePlatformSaasCfdi();
  const form = useForm<ReleaseCfdiFormData>({
    resolver: zodResolver(releaseCfdiSchema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    if (!open) return;
    searchDate.current = todayMexicoCity();
    setApiError(null);
    form.reset(EMPTY);
    // El primer control queda a media hoja: sin esto se abriría pasados los avisos.
    const timer = setTimeout(() =>
      formRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus(),
    );
    return () => clearTimeout(timer);
  }, [open, form]);

  // El botón está al pie: el foco sube al error para que se vea y se anuncie.
  useEffect(() => {
    if (apiError) errorRef.current?.focus();
  }, [apiError]);

  const { errors } = form.formState;
  const with03 = form.watch("cancelReason") === "03";
  const reasonBlock = REASON_BLOCK[form.watch("cancelReason") ?? ""];
  const searchBlock = SEARCH_BLOCK[form.watch("searchResult") ?? ""];
  const blockedText = blockedCode ? ERROR_TEXT[blockedCode] : undefined;
  const blocked = Boolean(blockedText || reasonBlock || searchBlock);

  // Se registran en el orden en que se ven: el foco va al primer error.
  const fields = {
    cancelReason: form.register("cancelReason", {
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        if (value !== "03") {
          form.setValue("serviceProof", "");
          form.setValue("accountantNotified", false);
          form.clearErrors(["serviceProof", "accountantNotified"]);
        }
        if (REASON_BLOCK[value]) form.clearErrors();
      },
    }),
    cancelAckRef: form.register("cancelAckRef"),
    searchResult: form.register("searchResult", {
      onChange: (event: { target: { value: string } }) => {
        if (SEARCH_BLOCK[event.target.value]) form.clearErrors();
      },
    }),
    searchRef: form.register("searchRef"),
    serviceProof: form.register("serviceProof"),
    noOtherInProgress: form.register("noOtherInProgress"),
    serviceGiven: form.register("serviceGiven"),
    dataCorrect: form.register("dataCorrect"),
    accountantNotified: form.register("accountantNotified"),
  };

  /** Lo confirmado era de ayer: se repite. El motivo, su acuse y la prueba no cambian con el día. */
  const restartForToday = () => {
    searchDate.current = todayMexicoCity();
    form.setValue("searchResult", null);
    form.setValue("searchRef", "");
    form.setValue("noOtherInProgress", false);
    form.setValue("serviceGiven", false);
    form.setValue("dataCorrect", false);
    form.setValue("accountantNotified", false);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (blocked || submitting.current) return;
    submitting.current = true;
    setApiError(null);
    try {
      await release.mutateAsync({
        cfdiId,
        input: {
          cancelReason: values.cancelReason as SaasCfdiCancelReason,
          cancelAckRef: values.cancelAckRef,
          searchResult: values.searchResult as SaasCfdiSearchResult,
          searchRef: values.searchRef,
          searchDate: searchDate.current,
          ...(with03 ? { serviceProof: values.serviceProof } : {}),
          confirmations: {
            noOtherInProgress: true,
            serviceGiven: true,
            dataCorrect: true,
            ...(with03 ? { accountantNotified: true } : {}),
          },
        },
      });
      toast({ ...copy.success, variant: "success" });
      onOpenChange(false);
    } catch (error) {
      if (isApiError(error) && error.code === "SAAS_CFDI_RELEASE_DAY_CHANGED") restartForToday();
      setApiError(releaseErrorText(error));
    } finally {
      submitting.current = false;
    }
  });

  const cancelButton = (
    <OpsButton
      key="cancel"
      variant="ghost"
      onClick={() => onOpenChange(false)}
      disabled={release.isPending}
    >
      {copy.cancel}
    </OpsButton>
  );
  const submitButton = (
    <OpsButton
      key="submit"
      type="submit"
      form="ops-release-form"
      disabled={blocked}
      loading={release.isPending}
    >
      {release.isPending ? copy.submitting : copy.submit}
    </OpsButton>
  );
  const title = copy.title(folio);
  // El folio cierra el título y no se parte en dos renglones.
  const titleText = folio ? title.slice(0, -folio.length) : title;
  const summary = [
    accountName,
    totalCents === null ? null : formatCollectionsCents(totalCents),
  ].filter(Boolean);

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={(next) => {
        // Cerrarla a medio envío escondería el resultado.
        if (!next && release.isPending) return;
        onOpenChange(next);
      }}
      title={
        <>
          {titleText}
          {folio ? <span className="whitespace-nowrap">{folio}</span> : null}
        </>
      }
      titleClassName="ops-pay-title"
      description={
        <span className="flex flex-wrap items-center gap-2">
          <span>{summary.join(" · ")}</span>
          <OpsProductChip name={TLAMX.name} monogram={TLAMX.monogram} />
        </span>
      }
      contentClassName="ops-release-sheet"
      testId="ops-release-sheet"
      footer={
        // El tabulador sigue el orden que se ve, también en móvil.
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          {stacked ? [submitButton, cancelButton] : [cancelButton, submitButton]}
        </div>
      }
    >
      {apiError ? (
        <div ref={errorRef} tabIndex={-1} className="outline-none">
          <OpsAlert tone="danger">{apiError}</OpsAlert>
        </div>
      ) : null}
      {blockedText && blockedText !== apiError ? (
        <OpsAlert tone="danger">{blockedText}</OpsAlert>
      ) : null}

      <form
        ref={formRef}
        id="ops-release-form"
        onSubmit={onSubmit}
        className="space-y-4 [&_.ops-check-field]:min-h-11 sm:[&_.ops-check-field]:min-h-0"
        noValidate
      >
        <p className="text-[14px]">{copy.intro}</p>

        <div className="flex flex-col gap-1.5">
          <p className="ops-label m-0">{copy.changesLabel}</p>
          <ul className="m-0 list-none space-y-1.5 p-0">
            {copy.changes.map((line) => (
              <li key={line} className="flex gap-2 text-[14px]">
                <span className="shrink-0" aria-hidden>
                  →
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-1.5">
          <p className="ops-label m-0">{copy.keepsLabel}</p>
          <ul className="m-0 list-none space-y-1 p-0">
            {copy.keeps.map((line) => (
              <li key={line} className="flex gap-2 text-[13px] ops-text-muted">
                <span className="shrink-0" aria-hidden>
                  ·
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {preview ? (
          <div className="flex flex-col gap-1.5">
            <p className="ops-label m-0">{copy.previewLabel}</p>
            <PreviewLine preview={preview} />
          </div>
        ) : null}

        {preview?.fullRefund ? (
          <OpsAlert tone="warn">
            {copy.fullRefund[preview.fullRefund.creditNotes](
              formatDate(preview.fullRefund.registeredOn),
            )}
          </OpsAlert>
        ) : null}

        {preview?.yearCrossing ? (
          <OpsAlert tone="warn">
            {copy.yearCrossing(
              preview.yearCrossing.source,
              preview.yearCrossing.year,
              preview.yearCrossing.issueYear,
            )}
          </OpsAlert>
        ) : null}

        <OpsAlert tone="danger" title={copy.irreversibleTitle}>
          {copy.irreversibleText}
        </OpsAlert>

        <CancelReasonFields
          reason={{ field: fields.cancelReason, error: errors.cancelReason?.message }}
          ackRef={{ field: fields.cancelAckRef, error: errors.cancelAckRef?.message }}
          block={reasonBlock}
        />

        <ChoiceField
          id="ops-release-search"
          label={copy.search}
          help={copy.searchHelp}
          helpFirst
          options={copy.searchResults}
          error={errors.searchResult?.message}
          block={searchBlock}
          field={fields.searchResult}
        />

        <FileRefField
          id="ops-release-search-ref"
          label={copy.searchRef}
          help={copy.searchRefHelp}
          error={errors.searchRef?.message}
          field={fields.searchRef}
        />

        {with03 ? (
          <div className="flex flex-col gap-1.5">
            <OpsLabel htmlFor="ops-release-proof">{copy.proof}</OpsLabel>
            <OpsTextarea
              id="ops-release-proof"
              rows={2}
              {...fields.serviceProof}
              error={Boolean(errors.serviceProof)}
              aria-invalid={Boolean(errors.serviceProof)}
              aria-describedby={describedBy("ops-release-proof", errors.serviceProof?.message)}
            />
            <Help id="ops-release-proof">{copy.proofHelp}</Help>
            <OpsFieldError fieldId="ops-release-proof" message={errors.serviceProof?.message} />
          </div>
        ) : null}

        <div className="space-y-2.5">
          <ConfirmField
            id="ops-release-no-other"
            label={copy.noOtherInProgress}
            error={errors.noOtherInProgress?.message}
            field={fields.noOtherInProgress}
          />
          <ConfirmField
            id="ops-release-service"
            label={copy.serviceGiven}
            error={errors.serviceGiven?.message}
            field={fields.serviceGiven}
          />
          <ConfirmField
            id="ops-release-data"
            label={copy.dataCorrect}
            error={errors.dataCorrect?.message}
            field={fields.dataCorrect}
          />
          {with03 ? (
            <ConfirmField
              id="ops-release-accountant"
              label={copy.accountantNotified}
              error={errors.accountantNotified?.message}
              field={fields.accountantNotified}
            />
          ) : null}
        </div>
      </form>
    </OpsRiskSheetShell>
  );
}
