import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { formatDateTime } from "@shared/utils/dateUtils";
import {
  isStampTransportOrConnectionError,
  type Invoice,
  type InvoiceLastStampError,
  type InvoiceStampAttempt,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail.stampError;

export interface InvoiceStampErrorPanelProps {
  error: InvoiceLastStampError;
  invoice?: Invoice;
  onCorrectDraft?: () => void;
  onCorrectReceptor?: () => void;
  /** Q-12 — no repetir el banner si «Qué sigue» ya cuenta el rechazo. */
  hideBanner?: boolean;
}

function attemptLabel(outcome: InvoiceStampAttempt["outcome"]): string {
  if (outcome === "stamped") return copy.attemptStamped;
  if (outcome === "no_response") return copy.attemptNoResponse;
  return copy.attemptRejected;
}

function fieldRefActions(
  error: InvoiceLastStampError,
  invoice: Invoice | undefined,
  onCorrectDraft?: () => void,
  onCorrectReceptor?: () => void,
) {
  const fieldRef = error.fieldRef;
  const tripId = invoice?.trips?.[0]?.tripId;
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
 */
export function InvoiceStampErrorPanel({
  error,
  invoice,
  onCorrectDraft,
  onCorrectReceptor,
  hideBanner = false,
}: InvoiceStampErrorPanelProps) {
  // M2-0 O-2: no pintar rechazo SAT por fallo de transporte/conexión.
  if (isStampTransportOrConnectionError(error)) {
    return null;
  }

  const code = error.code ?? error.pacCode;
  const attempts = invoice?.stampAttempts ?? [];
  const totalAttempts = Math.max(attempts.length, 1);
  const who =
    error.byName?.trim() ||
    attempts[0]?.attemptedByName?.trim() ||
    copy.bannerTitle;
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
    <div className="space-y-4">
      {!hideBanner ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" aria-hidden />
          <AlertTitle>{copy.bannerTitle}</AlertTitle>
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
            {copy.panelTitle}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{copy.panelSubtitle}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 text-sm">
            {code ? (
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

          {error.pacCode || error.message || error.satMessageSafe ? (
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
                    <span>
                      {attemptLabel(attempt.outcome)}
                      {attempt.satCode ? ` · ${attempt.satCode}` : ""}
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
            <p className="mt-3 text-sm text-muted-foreground">
              {copy.noStampCost}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
