/**
 * Hoja «Factura del cobro» (F5–F7 · artboard FacturaCobro).
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@shared/hooks";
import { mapBackendError } from "@shared/utils/errorMapper";
import { formatTime24h } from "@shared/utils/dateUtils";
import {
  formatSaasCfdiSeriesFolio,
  isPacFechaOutOfRangeMessage,
  saasCfdiDocumentLabel,
  saasCfdiInReviewNextStep,
  saasCfdiStatusLabel,
  saasCfdiStatusTone,
  type SaasCfdiDocumentKind,
} from "@shared/saas-cfdi";
import { isPlatformOwner } from "../../domain/entities";
import {
  usePlatformInvoiceCfdis,
  useRequestPlatformFiscalReceiver,
  useRequeuePlatformSaasCfdiAfterOps,
  useResendPlatformSaasCfdi,
  useRetryPlatformSaasCfdi,
} from "../../application/hooks/usePlatformSaasCfdi";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { OpsFiscalReceiverSheet } from "./OpsFiscalReceiverSheet";
import { OpsSaasCfdiDocumentDownloads } from "./OpsSaasCfdiDocumentDownloads";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import {
  OpsAlert,
  OpsButton,
  OpsSheet,
  OpsSheetContent,
  OpsSheetDescription,
  OpsSheetFooter,
  OpsSheetHeader,
  OpsSheetTitle,
} from "./ui";

const TONE_COLOR = {
  muted: "var(--ops-fg)",
  warn: "var(--ops-warn)",
  danger: "var(--ops-danger)",
  ok: "var(--ops-ok)",
} as const;

export interface OpsSaasCfdiSheetProps {
  tenantId: string | null;
  invoiceId: string | null;
  accountId: string | null;
  folio: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function receiverLine(snapshot: Record<string, unknown> | null): string {
  if (!snapshot) return "Aún no se congela el receptor.";
  const name = String(snapshot.legal_name ?? snapshot.Nombre ?? "—");
  const rfc = String(snapshot.rfc ?? snapshot.Rfc ?? "");
  const cp = String(snapshot.postal_code ?? snapshot.DomicilioFiscalReceptor ?? "");
  const regime = String(snapshot.tax_regime ?? snapshot.RegimenFiscalReceptor ?? "");
  return [name, rfc, cp ? `CP ${cp}` : null, regime].filter(Boolean).join(" · ");
}

export function OpsSaasCfdiSheet({
  tenantId,
  invoiceId,
  accountId,
  folio,
  open,
  onOpenChange,
}: OpsSaasCfdiSheetProps) {
  const { toast } = useToast();
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);
  const query = usePlatformInvoiceCfdis(tenantId, invoiceId, open);
  const [fiscalOpen, setFiscalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const primary = useMemo(() => {
    const list = query.data?.cfdis ?? [];
    return list.find((c) => c.kind === "I") ?? list[0] ?? null;
  }, [query.data]);

  const related = useMemo(() => {
    if (!primary) return [];
    return (query.data?.cfdis ?? []).filter((c) => c.id !== primary.id);
  }, [primary, query.data]);

  const retry = useRetryPlatformSaasCfdi({
    onSuccess: () => {
      toast({ title: "Reintento encolado", variant: "success" });
      void query.refetch();
    },
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({
        title: "No se pudo reintentar",
        description: mapped.message,
        variant: "error",
      });
    },
  });
  const requeueOps = useRequeuePlatformSaasCfdiAfterOps({
    onSuccess: () => {
      toast({ title: "Timbrado reencolado", variant: "success" });
      void query.refetch();
    },
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({
        title: "No se pudo reencolar",
        description: mapped.message,
        variant: "error",
      });
    },
  });
  const resend = useResendPlatformSaasCfdi({
    onSuccess: () => toast({ title: "Correo reenviado", variant: "success" }),
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({ title: "No se pudo reenviar", description: mapped.message, variant: "error" });
    },
  });
  const request = useRequestPlatformFiscalReceiver({
    onSuccess: () => toast({ title: "Solicitud enviada al administrador", variant: "success" }),
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({
        title: "No se pudo pedir el dato",
        description: mapped.message,
        variant: "error",
      });
    },
  });

  const tone = primary ? saasCfdiStatusTone(primary.statusView) : "muted";
  const inReviewStep =
    primary?.statusView === "in_review"
      ? saasCfdiInReviewNextStep(
          primary.lastError?.kind,
          primary.lastError?.code,
          primary.lastError?.message,
        )
      : null;
  const canRetry =
    canMutate &&
    (inReviewStep === "retry" ||
      inReviewStep === "fix_emitter" ||
      inReviewStep === "fix_receiver");
  const canRequeueOps = canMutate && inReviewStep === "requeue_ops";
  const showFixEmitter = canMutate && inReviewStep === "fix_emitter";
  const showFixReceiver = canMutate && inReviewStep === "fix_receiver";
  const isFechaRangeRetry =
    inReviewStep === "retry" &&
    ((primary?.lastError?.code ?? "").trim() === "401" ||
      isPacFechaOutOfRangeMessage(primary?.lastError?.message));
  const canDownload = Boolean(primary && (primary.hasPdf || primary.hasXml));
  const waiting = primary?.statusView === "waiting_receiver";

  const download = async () => {
    if (!primary) return;
    setBusy(true);
    try {
      if (primary.hasPdf) await platformSaasCfdiApi.downloadPdf(primary.id);
      if (primary.hasXml) await platformSaasCfdiApi.downloadXml(primary.id);
    } catch (error) {
      const mapped = mapBackendError(error);
      toast({ title: "No se pudo descargar", description: mapped.message, variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <OpsSheet open={open} onOpenChange={onOpenChange}>
        <OpsSheetContent className="ops-sheet-wide" data-testid="ops-saas-cfdi-sheet">
          <OpsSheetHeader>
            <OpsSheetTitle>
              Factura del cobro{folio ? ` · Folio de cobro ${folio}` : ""}
            </OpsSheetTitle>
            <OpsSheetDescription>
              Estado, comprobante, receptor y acciones de la factura SaaS.
            </OpsSheetDescription>
          </OpsSheetHeader>

          {query.isLoading ? (
            <OpsEmptyState variant="loading" title="Cargando factura…" panel={false} />
          ) : query.isError ? (
            <OpsEmptyState
              variant="error"
              title="No se pudo cargar la factura"
              panel={false}
              action={
                <OpsButton variant="outline" size="sm" onClick={() => void query.refetch()}>
                  Reintentar
                </OpsButton>
              }
            />
          ) : !primary ? (
            <OpsEmptyState
              title="Sin factura todavía"
              description="Este cobro aún no tiene comprobante CFDI."
              panel={false}
            />
          ) : (
            <div className="space-y-4 px-1">
              <div
                className="flex gap-2.5 rounded-[3px] border p-3"
                style={{
                  borderColor: tone === "warn" || tone === "danger" ? TONE_COLOR[tone] : "var(--ops-border)",
                  background: "var(--ops-surface)",
                }}
              >
                <span
                  className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: TONE_COLOR[tone] }}
                  aria-hidden
                />
                <div>
                  <p className="m-0 font-semibold ops-type-caption">
                    {saasCfdiStatusLabel(primary.statusView)}
                  </p>
                  <p className="m-0 ops-type-caption ops-text-muted">
                    {primary.statusView === "credit_open"
                      ? "Al registrarse el pago sale el complemento de pago."
                      : primary.statusView === "waiting_receiver"
                        ? "Se timbra sola en cuanto se completen los datos fiscales de la cuenta."
                        : primary.statusView === "in_review"
                          ? inReviewStep === "requeue_ops"
                            ? "El PAC rechazó por configuración o credenciales. Remedia en Emisor/Finkok (runbook) y luego reencola el timbrado."
                            : inReviewStep === "fix_emitter"
                              ? "El PAC rechazó datos del emisor Boeltech (p. ej. régimen fiscal). Corrige Emisor fiscal y luego reintenta el timbrado."
                              : inReviewStep === "fix_receiver"
                                ? "El PAC rechazó datos del receptor. Corrige «A quién facturamos» o pide el dato al cliente; luego reintenta."
                                : inReviewStep === "retry"
                                  ? isFechaRangeRetry
                                    ? "El PAC rechazó la Fecha de generación (ventana/reloj). Reintenta; si se repite, revisa reloj del host y ambiente PAC — no es el receptor."
                                    : "Fallo de red o respuesta ambigua del PAC. Puedes reintentar ahora."
                                  : "El PAC no pudo timbrar. Revisa el código y el runbook; Reintentar no aplica a este error."
                          : primary.statusView === "emitting"
                            ? "En cola de timbrado."
                            : "Comprobante del cobro SaaS."}
                  </p>
                </div>
              </div>

              {primary.lastError ? (
                <div className="space-y-1">
                  <p className="ops-label m-0">Qué respondió el PAC</p>
                  <div className="ops-font-mono rounded-[3px] border border-[var(--ops-border)] bg-[var(--ops-surface)] p-2.5 text-[12.5px]">
                    {[primary.lastError.code, primary.lastError.message].filter(Boolean).join(" · ")}
                  </div>
                </div>
              ) : null}

              {canRequeueOps ? (
                <OpsAlert tone="warn" title="Remedio fuera de la app">
                  Alta del RFC emisor en Finkok y alineación RFC↔CSD se hacen por runbook (portal o
                  reseller). Cuando esté listo, usa «Reencolar timbrado».{" "}
                  <Link to="/platform/billing/emitter" className="ops-text-accent">
                    Ir a Emisor fiscal
                  </Link>
                </OpsAlert>
              ) : null}

              {showFixEmitter ? (
                <OpsAlert tone="warn" title="Corrige el emisor">
                  El rechazo apunta al régimen u otros datos del emisor Boeltech, no al cliente.
                  Guarda el Emisor fiscal (eso anula el XML firmado en cola) y usa «Reintentar ahora».{" "}
                  <Link to="/platform/billing/emitter" className="ops-text-accent">
                    Ir a Emisor fiscal
                  </Link>
                </OpsAlert>
              ) : null}

              {showFixReceiver && accountId ? (
                <OpsAlert tone="notice" title="Corrige el receptor">
                  Actualiza «A quién facturamos» en la ficha; al guardar se refresca la copia y se
                  anula el XML firmado. Luego «Reintentar ahora».
                </OpsAlert>
              ) : null}

              {isFechaRangeRetry ? (
                <OpsAlert tone="notice" title="Fecha fuera de rango">
                  No es el receptor. «Reintentar ahora» re-firma con Fecha fresca. Si el PAC vuelve a
                  rechazar, revisa reloj del host (America/Mexico_City) y el ambiente PAC demo — no
                  corrijas «A quién facturamos» por este código.
                </OpsAlert>
              ) : null}

              <div>
                <p className="ops-label m-0 mb-1">Comprobante</p>
                <dl className="m-0 grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 text-[13px]">
                  {folio ? (
                    <>
                      <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">
                        Folio de cobro
                      </dt>
                      <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                        {folio}
                      </dd>
                    </>
                  ) : null}
                  <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Serie y folio</dt>
                  <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5">
                    {formatSaasCfdiSeriesFolio(primary.series, primary.folio) ?? "—"}
                  </dd>
                  <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">UUID</dt>
                  <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                    {primary.uuid ?? "—"}
                  </dd>
                  <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Emitida</dt>
                  <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5">
                    {formatCollectionsDate(primary.stampedAt)}
                  </dd>
                  <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Método</dt>
                  <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                    {primary.paymentMethodSat ?? "—"}
                  </dd>
                  <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Forma</dt>
                  <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                    {primary.paymentFormSat ?? "—"}
                  </dd>
                </dl>
              </div>

              <div>
                <p className="ops-label m-0 mb-1">
                  Receptor{" "}
                  <span className="font-normal ops-text-muted">
                    · {primary.receiverSnapshot ? "copia al emitir" : "aún no se congela"}
                  </span>
                </p>
                <p className="m-0 text-[13px]">{receiverLine(primary.receiverSnapshot)}</p>
              </div>

              {related.length > 0 ? (
                <div>
                  <p className="ops-label m-0 mb-1">Complementos de pago y notas</p>
                  <ul className="m-0 list-none space-y-2 p-0">
                    {related.map((r) => {
                      const kind =
                        r.kind === "P" || r.kind === "E" || r.kind === "I"
                          ? (r.kind as SaasCfdiDocumentKind)
                          : null;
                      const kindLabel = kind
                        ? saasCfdiDocumentLabel(kind)
                        : r.kind;
                      const seriesFolio = formatSaasCfdiSeriesFolio(r.series, r.folio);
                      const stamped = Boolean(r.hasPdf || r.hasXml);
                      return (
                        <li
                          key={r.id}
                          className="flex flex-wrap items-start justify-between gap-2"
                        >
                          <p className="m-0 min-w-0 flex-1 text-[13px] ops-text-muted">
                            {kindLabel}
                            {": "}
                            {saasCfdiStatusLabel(r.statusView)}
                            {seriesFolio ? ` · ${seriesFolio}` : ""}
                          </p>
                          {stamped && kind ? (
                            <OpsSaasCfdiDocumentDownloads
                              documents={[
                                {
                                  id: r.id,
                                  kind,
                                  hasPdf: r.hasPdf,
                                  hasXml: r.hasXml,
                                },
                              ]}
                              showKindLabel={false}
                              align="end"
                            />
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : primary.statusView === "credit_open" ? (
                <div>
                  <p className="ops-label m-0 mb-1">Complementos de pago y notas</p>
                  <p className="m-0 text-[13px] ops-text-muted">
                    Complemento de pago: se emite al registrar el pago.
                  </p>
                </div>
              ) : null}

              {primary.attempts.length > 0 ? (
                <div>
                  <p className="ops-label m-0 mb-1">Historial</p>
                  {primary.attempts.map((a) => (
                    <div key={a.id} className="flex gap-2.5 py-0.5 text-[12.5px]">
                      <span
                        className="ops-font-mono shrink-0 ops-text-muted flex w-[7.25rem] flex-col leading-tight"
                        data-testid={`ops-saas-cfdi-attempt-at-${a.id}`}
                      >
                        <span>{formatCollectionsDate(a.attemptedAt)}</span>
                        <span className="text-[11px]">
                          {formatTime24h(a.attemptedAt, { withZone: true })}
                        </span>
                      </span>
                      <span>
                        {a.outcome}
                        {a.message ? ` · ${a.message}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {!canMutate ? (
                <OpsAlert tone="notice" title="Solo lectura">
                  Descargar y ver el detalle está disponible; reintentar o pedir datos lo hace un owner.
                </OpsAlert>
              ) : null}
            </div>
          )}

          <OpsSheetFooter className="flex-wrap gap-2">
            {canMutate && waiting && accountId ? (
              <OpsButton
                variant="ghost"
                size="sm"
                disabled={request.isPending}
                onClick={() => request.mutate(accountId)}
              >
                Pedir el dato al cliente
              </OpsButton>
            ) : null}
            {canMutate && primary?.status === "stamped" ? (
              <OpsButton
                variant="ghost"
                size="sm"
                disabled={resend.isPending}
                onClick={() => resend.mutate(primary.id)}
              >
                Reenviar por correo
              </OpsButton>
            ) : null}
            <span className="flex-1" />
            {waiting && accountId && canMutate ? (
              <OpsButton onClick={() => setFiscalOpen(true)}>Completar datos fiscales</OpsButton>
            ) : canRequeueOps && primary ? (
              <OpsButton
                disabled={requeueOps.isPending}
                onClick={() => requeueOps.mutate(primary.id)}
              >
                Reencolar timbrado
              </OpsButton>
            ) : showFixReceiver && accountId ? (
              <>
                <OpsButton variant="ghost" size="sm" onClick={() => setFiscalOpen(true)}>
                  Corregir receptor
                </OpsButton>
                {primary ? (
                  <OpsButton disabled={retry.isPending} onClick={() => retry.mutate(primary.id)}>
                    Reintentar ahora
                  </OpsButton>
                ) : null}
              </>
            ) : canRetry && primary ? (
              <OpsButton disabled={retry.isPending} onClick={() => retry.mutate(primary.id)}>
                Reintentar ahora
              </OpsButton>
            ) : canDownload ? (
              <OpsButton variant="outline" disabled={busy} onClick={() => void download()}>
                Descargar PDF y XML
              </OpsButton>
            ) : (
              <OpsButton variant="ghost" onClick={() => onOpenChange(false)}>
                Cerrar
              </OpsButton>
            )}
          </OpsSheetFooter>
        </OpsSheetContent>
      </OpsSheet>

      {accountId ? (
        <OpsFiscalReceiverSheet
          accountId={accountId}
          open={fiscalOpen}
          onOpenChange={setFiscalOpen}
        />
      ) : null}
    </>
  );
}
