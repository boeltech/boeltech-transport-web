/** Quita la pausa de la tarjeta de un cobro, después de revisar el banco. Solo cambia ese cobro. */
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { isUnconfirmedRequest } from "@shared/api/sendOnce";
import { useToast } from "@shared/hooks";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import { useReleaseCardPause } from "../../application/hooks/usePlatformCollections";
import { releaseCardPauseSchema, type ReleaseCardPauseFormData } from "../validation";
import { formatCollectionsCents, opsReleaseCardPauseCopy as copy } from "./opsCollectionsCopy";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import { OpsAlert, OpsButton, OpsCheckbox, OpsFieldError, OpsLabel, OpsTextarea } from "./ui";
import { OpsProductChip } from "./ui/OpsProductChip";

const EMPTY: ReleaseCardPauseFormData = { reason: "", confirmed: false };
const FORM = "ops-release-pause-form";
const REASON = "ops-release-pause-reason";
const CONFIRM = "ops-release-pause-confirm";

export interface OpsReleaseCardPauseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  invoiceId: string;
  folio: string;
  accountName: string | null;
  totalCents: number;
  productCode: string;
}

export function OpsReleaseCardPauseSheet({
  open,
  onOpenChange,
  tenantId,
  invoiceId,
  folio,
  accountName,
  totalCents,
  productCode,
}: OpsReleaseCardPauseSheetProps) {
  const { toast } = useToast();
  const stacked = useMediaQuery("(max-width: 639px)");
  const products = useOpsProductScope()?.products ?? OPS_PRODUCT_FALLBACK;
  const product = products.find((p) => p.code === productCode);
  const [apiError, setApiError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  // `isPending` llega un render tarde: el segundo clic no debe enviar otra vez.
  const submitting = useRef(false);
  const release = useReleaseCardPause();
  const form = useForm<ReleaseCardPauseFormData>({
    resolver: zodResolver(releaseCardPauseSchema),
    defaultValues: EMPTY,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    form.reset(EMPTY);
  }, [open, form]);

  // El botón está al pie: el foco sube al error para que se vea y se anuncie.
  useEffect(() => {
    if (apiError) errorRef.current?.focus();
  }, [apiError]);

  const onSubmit = form.handleSubmit(async ({ reason }) => {
    if (submitting.current) return;
    submitting.current = true;
    setApiError(null);
    try {
      const pause = await release.mutateAsync({ tenantId, invoiceId, reason });
      if (pause?.origin === "transfer_notice") toast({ title: copy.stillPaused, variant: "default" });
      else toast({ ...copy.success(folio), variant: "success" });
      onOpenChange(false);
    } catch (error) {
      setApiError(isUnconfirmedRequest(error) ? copy.networkError : getErrorMessage(error));
    } finally {
      submitting.current = false;
    }
  });

  const back = (
    <OpsButton key="back" variant="ghost" onClick={() => onOpenChange(false)} disabled={release.isPending}>
      {copy.back}
    </OpsButton>
  );
  const submit = (
    <OpsButton key="submit" type="submit" form={FORM} loading={release.isPending} disabled={release.isPending}>
      {copy.submit}
    </OpsButton>
  );

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={(next) => {
        // Cerrarla a medio envío escondería el resultado.
        if (!next && release.isPending) return;
        onOpenChange(next);
      }}
      title={copy.title}
      titleClassName="ops-pay-title"
      description={
        <span className="flex flex-wrap items-center gap-2">
          <span>
            {accountName ? `${accountName} · ` : null}
            <span className="whitespace-nowrap">{folio}</span> · {formatCollectionsCents(totalCents)}
          </span>
          {product ? <OpsProductChip name={product.name} monogram={product.monogram} /> : null}
        </span>
      }
      contentClassName="ops-pay-sheet"
      testId="ops-release-pause-sheet"
      footer={
        // El tabulador sigue el orden que se ve, también en móvil.
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          {stacked ? [submit, back] : [back, submit]}
        </div>
      }
    >
      {apiError ? (
        <div ref={errorRef} tabIndex={-1} className="outline-none">
          <OpsAlert tone="danger">{apiError}</OpsAlert>
        </div>
      ) : null}
      <form id={FORM} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <OpsAlert tone="notice" title={copy.consequence.title}>
          {copy.consequence.body}
        </OpsAlert>
        <OpsAlert tone="warn" title={copy.risk.title}>
          {copy.risk.body}
        </OpsAlert>
        <div className="ops-pay-field">
          <OpsLabel htmlFor={REASON}>{copy.reason.label}</OpsLabel>
          <OpsTextarea
            id={REASON}
            rows={2}
            maxLength={500}
            {...form.register("reason")}
            error={Boolean(errors.reason)}
            aria-invalid={Boolean(errors.reason)}
            aria-describedby={errors.reason ? `${REASON}-hint ${REASON}-error` : `${REASON}-hint`}
          />
          <p id={`${REASON}-hint`} className="ops-pay-hint">
            {copy.reason.hint}
          </p>
          <OpsFieldError fieldId={REASON} message={errors.reason?.message} />
        </div>
        <div className="flex flex-col gap-1 [&_.ops-check-field]:min-h-11 sm:[&_.ops-check-field]:min-h-0">
          <OpsCheckbox
            id={CONFIRM}
            label={copy.confirm.label}
            {...form.register("confirmed")}
            aria-invalid={errors.confirmed ? true : undefined}
            aria-describedby={errors.confirmed ? `${CONFIRM}-error` : undefined}
          />
          <OpsFieldError fieldId={CONFIRM} message={errors.confirmed?.message} />
        </div>
      </form>
    </OpsRiskSheetShell>
  );
}
