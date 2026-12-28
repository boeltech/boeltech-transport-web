import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { formatDateTime } from "@shared/utils/dateUtils";
import {
  isTripDataStampError,
  resolveStampErrorOrigin,
  type Invoice,
  type InvoiceLastStampError,
  type InvoiceStampAttempt,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail.stampError;

export interface InvoiceStampErrorPanelProps {
  error: InvoiceLastStampError;
  invoice?: Invoice;
  /** Sin esta acción no se ofrece «Corregir y timbrar». */
  onCorrectDraft?: () => void;
  onCorrectReceptor?: () => void;
  /** Q-12 — no repetir el banner si «Qué sigue» ya cuenta el rechazo. */
  hideBanner?: boolean;
}

function attemptLabel(attempt: InvoiceStampAttempt): string {
  const withCode = (label: string) =>
    attempt.satCode ? `${label} · ${attempt.satCode}` : label;
  if (attempt.outcome === "stamped") return withCode(copy.attemptStamped);
  if (attempt.outcome === "no_response") {
    return withCode(copy.attemptNoResponse);
  }
  const origin = resolveStampErrorOrigin({
    code: attempt.satCode,
    pacCode: attempt.pacCode,
  });
  if (origin === "sat") return withCode(copy.attemptRejected);
  return origin === "app" || origin === "plan"
    ? copy.notSat.attemptNotSent
    : copy.notSat.attemptIncomplete;
}

function fieldRefActions(
  error: InvoiceLastStampError,
  invoice: Invoice | undefined,
  onCorrectDraft?: () => void,
  onCorrectReceptor?: () => void,
) {
  // El plan se resuelve en «Tu plan», no en la factura.
  if (resolveStampErrorOrigin(error) === "plan") return null;
  const fieldRef = error.fieldRef;
  const tripId = invoice?.trips?.[0]?.tripId;
  if (tripId && isTripDataStampError(error)) {
    return (
      <Button asChild size="sm" variant="outline">
        <Link to={`/trips/${tripId}`}>{copy.notSat.actionCorrectTrip}</Link>
      </Button>
    );
  }
  if (fieldRef?.kind === "stop" && tripId) {
    return (
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <Link to={`/trips/${tripId}`}>{copy.actionCorrectStop}</Link>
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link to={`/trips/${tripId}`}>{copy.actionViewStop}</Link>
        </Button>
      </div>
    );
  }
  if (fieldRef?.kind === "receptor") {
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onCorrectReceptor}
      >
        {copy.actionCorrectReceptor}
      </Button>
    );
  }
  if (!onCorrectDraft) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={onCorrectDraft}
    >
      {copy.actionCorrectGeneric}
    </Button>
  );
}

/**
 * FA7 / R4 — rechazo de timbrado (anatomía artboard ErrorTimbrar).
 * HS-45: si no lo rechazó el SAT, no se le atribuye ni se muestran sus datos.
 */
export function InvoiceStampErrorPanel({
  error,
  invoice,
  onCorrectDraft,
  onCorrectReceptor,
  hideBanner = false,
}: InvoiceStampErrorPanelProps) {
  // M2-0 O-2: no pintar rechazo SAT por fallo de transporte/conexión.
  const origin = resolveStampErrorOrigin(error);
  if (origin === "connection") {
    return null;
  }
  const isSat = origin === "sat";
  const wasNotSent = origin === "app" || origin === "plan";
  const bannerTitle = isSat ? copy.bannerTitle : copy.notSat.bannerTitle;
  const footer = isSat
    ? copy.noStampCost
    : wasNotSent
      ? copy.notSat.noStampCost
      : null;

  const code = error.code ?? error.pacCode;
  const attempts = invoice?.stampAttempts ?? [];
  const totalAttempts = Math.max(attempts.length, 1);
  const who =
    error.byName?.trim() ||
    attempts[0]?.attemptedByName?.trim() ||
    bannerTitle;
  const when = error.at ? formatDateTime(error.at) : null;

  const reviewRows: Array<{
    section: string;
    rejected: boolean;
  }> = [
    {
      section: copy.reviewSectionReceptor,
      rejected: error.fieldRef?.kind === "receptor",
    },
    {
      section: copy.reviewSectionIssuer,
      rejected: error.fieldRef?.kind === "issuer",
    },
    {
      section: copy.reviewSectionCargos,
      rejected: false,
    },
  ];
  if (error.fieldRef?.kind === "stop") {
    reviewRows.splice(1, 0, {
      section: copy.reviewSectionStop(1),
      rejected: true,
    });
  }

  return (
    <div className="space-y-4 break-words">
      {!hideBanner ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" aria-hidden />
          <AlertTitle>{bannerTitle}</AlertTitle>
          <AlertDescription>
            {[when, copy.attemptMeta(who, totalAttempts, totalAttempts)]
              .filter(Boolean)
              .join(" · ")}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="border-destructive/40">
        <CardHeader className="pb-3">
          <CardTitle className="text-base text-destructive">
            {isSat ? copy.panelTitle : copy.notSat.panelTitle}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {isSat ? copy.panelSubtitle : copy.notSat.subtitle[origin]}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 text-sm">
            {isSat && code ? (
              <p>
                <span className="font-medium">{copy.ruleLabel}: </span>
                {code}
              </p>
            ) : null}
            {error.hint || error.message ? (
              <p>
                <span className="font-medium">{copy.explanationLabel}: </span>
                {error.hint ?? error.message}
              </p>
            ) : null}
            {error.message && error.hint ? (
              <p>
                <span className="font-medium">{copy.dataLabel}: </span>
                {error.message}
              </p>
            ) : null}
          </div>

          {fieldRefActions(error, invoice, onCorrectDraft, onCorrectReceptor)}

          {!isSat && code ? (
            <details className="rounded-md border border-border p-3 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground">
                {copy.notSat.supportTitle}
              </summary>
              <p className="mt-2">
                {[error.code, error.pacCode].filter(Boolean).join(" · ")}
              </p>
            </details>
          ) : null}

          {isSat &&
          (error.pacCode || error.message || error.satMessageSafe) ? (
            <details className="rounded-md border border-border p-3 text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground">
                {copy.pacOriginalTitle}
              </summary>
              <p className="mt-2 whitespace-pre-wrap">
                {[
                  error.pacCode ? `PAC · ${error.pacCode}` : null,
                  // F1: MensajeIncidencia sanitizado cuando existe; si no, message client-safe (F0).
                  error.satMessageSafe?.trim() || error.message || null,
                ]
                  .filter(Boolean)
                  .join("\n")}
              </p>
            </details>
          ) : null}

          {isSat ? (
            <div>
              <h3 className="mb-2 text-sm font-medium">{copy.reviewTitle}</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-1.5 font-medium">{copy.reviewTitle}</th>
                    <th className="py-1.5 font-medium">{copy.reviewResult}</th>
                    <th className="py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {reviewRows.map((row) => (
                    <tr key={row.section} className="border-b border-border/60">
                      <td className="py-1.5">{row.section}</td>
                      <td
                        className={
                          row.rejected
                            ? "py-1.5 text-destructive"
                            : "py-1.5 text-muted-foreground"
                        }
                      >
                        {row.rejected ? copy.reviewRejected : copy.reviewOk}
                      </td>
                      <td className="py-1.5 text-right">
                        {row.rejected ? copy.reviewCorrect : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div>
            <h3 className="mb-2 text-sm font-medium">{copy.attemptsTitle}</h3>
            {attempts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {copy.emptyAttempts}
              </p>
            ) : (
              <ul className="space-y-2">
                {attempts.map((attempt) => (
                  <li
                    key={attempt.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
                  >
                    <span className="min-w-0">
                      {attemptLabel(attempt)}
                      {attempt.attemptedByName
                        ? ` · ${attempt.attemptedByName}`
                        : ""}
                    </span>
                    <time className="text-xs text-muted-foreground">
                      {formatDateTime(attempt.attemptedAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
            {footer ? (
              <p className="mt-3 text-sm text-muted-foreground">{footer}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
