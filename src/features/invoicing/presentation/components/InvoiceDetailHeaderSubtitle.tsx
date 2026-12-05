import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail;

interface Props {
  receiverName: string;
  receiverRfc: string;
  /** Nombre corto del emisor (Situación — D2). */
  issuerName?: string | null;
  /** CP4 (`Operate-Portal-Factura`): el portal muestra el RFC del emisor, no del cliente. */
  issuerRfc?: string | null;
  /** Portal client: «De <emisor> · <RFC emisor>». */
  isClientPortal?: boolean;
}

/** Cliente facturado above-the-fold; folio fiscal vive en el expediente. */
export function InvoiceDetailHeaderSubtitle({
  receiverName,
  receiverRfc,
  issuerName,
  issuerRfc,
  isClientPortal = false,
}: Props) {
  const issuer = issuerName?.trim();

  return (
    <div className="space-y-0.5">
      {isClientPortal ? (
        <p className="truncate text-sm text-muted-foreground">
          {issuer
            ? copy.header.portalIssuerSubtitle(issuer, issuerRfc?.trim() ?? "")
            : receiverName}
        </p>
      ) : (
        <>
          <p className="truncate text-sm text-muted-foreground">
            {copy.header.receiverSubtitle(receiverName, receiverRfc)}
          </p>
          {issuer ? (
            <p className="truncate text-xs text-muted-foreground">
              {copy.header.issuerLine(issuer)}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
