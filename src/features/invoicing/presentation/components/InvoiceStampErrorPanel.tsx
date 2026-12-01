import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { formatDateTime } from "@shared/utils/dateUtils";
import type { InvoiceLastStampError } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail;

export interface InvoiceStampErrorPanelProps {
  error: InvoiceLastStampError;
}

/**
 * FA7 / X6 — detalle del rechazo de timbrado en el tab Resumen.
 */
export function InvoiceStampErrorPanel({ error }: InvoiceStampErrorPanelProps) {
  const code = error.code ?? error.pacCode;
  return (
    <Card className="border-destructive/40">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-destructive">
          <AlertCircle className="h-4 w-4" aria-hidden />
          Qué rechazó el SAT
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Alert variant="destructive">
          <AlertTitle>
            {code ? `${code}` : "Rechazo de timbrado"}
            {error.message ? ` · ${error.message}` : null}
          </AlertTitle>
          {error.hint ? (
            <AlertDescription>{error.hint}</AlertDescription>
          ) : null}
        </Alert>
        {error.pacCode || error.at ? (
          <p className="text-xs text-muted-foreground">
            {[
              error.pacCode ? `PAC · ${error.pacCode}` : null,
              error.at ? formatDateTime(error.at) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Un rechazo no gasta timbre. Corrige y vuelve a timbrar desde el
          borrador.
        </p>
        {/* Keep copy namespace reachable for future FA7 expansions. */}
        <span className="sr-only">{copy.whatNext.stampErrorTitle}</span>
      </CardContent>
    </Card>
  );
}
