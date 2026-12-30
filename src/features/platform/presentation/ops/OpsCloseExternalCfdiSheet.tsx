/** Cierra sin timbrar una sustituta detenida: el cobro ya se facturó a mano fuera del sistema. */
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { isUnconfirmedRequest, UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { useToast } from "@shared/hooks";
import { getRegisterFieldErrorProps } from "@shared/ui/form";
import { useClosePlatformSaasCfdiExternally } from "../../application/hooks/usePlatformSaasCfdi";
import { platformCopy } from "../copy/platformCopy";
import { closeExternalCfdiSchema, type CloseExternalCfdiFormData } from "../validation";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import {
  OpsAlert,
  OpsButton,
  OpsCheckbox,
  OpsFieldError,
  OpsInput,
  OpsLabel,
  OpsTextarea,
} from "./ui";

const EMPTY: CloseExternalCfdiFormData = { externalUuid: "", reason: "", confirmed: false };

export interface OpsCloseExternalCfdiSheetProps {
  cfdiId: string;
  /** Folio de cobro. */
  folio: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OpsCloseExternalCfdiSheet({
  cfdiId,
  folio,
  open,
  onOpenChange,
}: OpsCloseExternalCfdiSheetProps) {
  const copy = platformCopy.ar.closeExternal;
  const { toast } = useToast();
  const [apiError, setApiError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  // `isPending` llega un render tarde: el segundo clic no debe enviar otra vez.
  const submitting = useRef(false);
  const close = useClosePlatformSaasCfdiExternally();
  const form = useForm<CloseExternalCfdiFormData>({
    resolver: zodResolver(closeExternalCfdiSchema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    form.reset(EMPTY);
  }, [open, form]);

  // El botón está al pie: el foco sube al error para que se vea y se anuncie.
  useEffect(() => {
    if (apiError) errorRef.current?.focus();
  }, [apiError]);

  const onSubmit = form.handleSubmit(async ({ externalUuid, reason }) => {
    if (submitting.current) return;
    submitting.current = true;
    setApiError(null);
    try {
      const result = await close.mutateAsync({ cfdiId, input: { externalUuid, reason } });
      toast({
        title: copy.success,
        variant: "success",
        ...(result.creditNotesDiscarded > 0
          ? { description: copy.creditNotesDiscarded(result.creditNotesDiscarded), duration: 12_000 }
          : {}),
      });
      onOpenChange(false);
    } catch (error) {
      setApiError(
        isUnconfirmedRequest(error)
          ? UNCONFIRMED_REQUEST_COPY.description
          : getErrorMessage(error),
      );
    } finally {
      submitting.current = false;
    }
  });

  const { errors } = form.formState;
  const confirmedError = errors.confirmed?.message;

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={(next) => {
        // Cerrarla a medio envío escondería el resultado.
        if (!next && close.isPending) return;
        onOpenChange(next);
      }}
      tone="danger"
      title={copy.title(folio)}
      contentClassName="sm:max-w-lg overflow-y-auto"
      testId="ops-close-external-sheet"
      footer={
        <>
          <OpsButton variant="ghost" onClick={() => onOpenChange(false)} disabled={close.isPending}>
            {copy.cancel}
          </OpsButton>
          <OpsButton
            type="submit"
            form="ops-close-external-form"
            variant="danger"
            loading={close.isPending}
          >
            {close.isPending ? copy.submitting : copy.submit}
          </OpsButton>
        </>
      }
    >
      {apiError ? (
        <div ref={errorRef} tabIndex={-1} className="outline-none">
          <OpsAlert tone="danger">{apiError}</OpsAlert>
        </div>
      ) : null}

      <form id="ops-close-external-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <p className="ops-label m-0">{copy.changesLabel}</p>
          <ul className="m-0 list-none space-y-1.5 p-0">
            {copy.changes.map((line) => (
              <li key={line} className="flex gap-2 ops-type-body">
                <span className="ops-text-danger shrink-0" aria-hidden>
                  →
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1">
          <p className="ops-label m-0">{copy.keepsLabel}</p>
          <ul className="m-0 list-none space-y-1 p-0">
            {copy.keeps.map((line) => (
              <li key={line} className="flex gap-2 ops-type-caption ops-text-muted">
                <span className="shrink-0" aria-hidden>
                  ·
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <OpsAlert tone="danger" title={copy.irreversibleTitle}>
          {copy.irreversibleText}
        </OpsAlert>

        <div className="space-y-1.5">
          <OpsLabel htmlFor="ops-external-uuid">{copy.uuid}</OpsLabel>
          <OpsInput
            id="ops-external-uuid"
            className="ops-font-mono"
            autoComplete="off"
            spellCheck={false}
            {...form.register("externalUuid")}
            {...getRegisterFieldErrorProps("ops-external-uuid", errors.externalUuid?.message)}
          />
          <OpsFieldError fieldId="ops-external-uuid" message={errors.externalUuid?.message} />
        </div>

        <div className="space-y-1.5">
          <OpsLabel htmlFor="ops-external-reason">
            {copy.reason}{" "}
            <span className="font-normal ops-text-muted">· {copy.reasonAuditHint}</span>
          </OpsLabel>
          <OpsTextarea
            id="ops-external-reason"
            rows={2}
            {...form.register("reason")}
            {...getRegisterFieldErrorProps("ops-external-reason", errors.reason?.message)}
          />
          <OpsFieldError fieldId="ops-external-reason" message={errors.reason?.message} />
        </div>

        <div className="space-y-1">
          <Controller
            control={form.control}
            name="confirmed"
            render={({ field }) => (
              <OpsCheckbox
                ref={field.ref}
                id="ops-external-confirmed"
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                label={copy.confirmCheck}
                aria-invalid={confirmedError ? true : undefined}
                aria-describedby={confirmedError ? "ops-external-confirmed-error" : undefined}
              />
            )}
          />
          <OpsFieldError fieldId="ops-external-confirmed" message={confirmedError} />
        </div>
      </form>
    </OpsRiskSheetShell>
  );
}
