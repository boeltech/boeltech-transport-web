/**
 * CP4 (`Operate-Portal-Factura`): encabezado del detalle en el portal con
 * «Descargar PDF» y «Descargar XML» como acciones secundarias.
 */

import { Loader2 } from "lucide-react";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { Button } from "@shared/ui/button";
import {
  useDownloadInvoiceXml,
  useOpenInvoicePdf,
} from "@features/invoicing/application";
import { invoicingCopy } from "../copy/invoicingCopy";

const headerCopy = invoicingCopy.detail.header;
const actionsCopy = invoicingCopy.detail.actions;

export function InvoicePortalHeaderDownloads({
  invoiceId,
  serieFolio,
  hasXml,
}: {
  invoiceId: string;
  serieFolio: string;
  hasXml: boolean;
}) {
  const { toast } = useToast();
  const { mutate: openPdf, isPending: pdfPending } = useOpenInvoicePdf({
    onError: (err) =>
      toast({
        variant: "destructive",
        title: actionsCopy.pdfError,
        description: getErrorMessage(err),
      }),
  });
  const { mutate: downloadXml, isPending: xmlPending } = useDownloadInvoiceXml({
    onError: (err) =>
      toast({
        variant: "destructive",
        title: actionsCopy.xmlError,
        description: getErrorMessage(err),
      }),
  });

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pdfPending}
        onClick={() => openPdf({ id: invoiceId, serieFolio })}
      >
        {pdfPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        {headerCopy.pdf}
      </Button>
      {hasXml ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={xmlPending}
          onClick={() => downloadXml({ id: invoiceId, serieFolio })}
        >
          {xmlPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {headerCopy.xml}
        </Button>
      ) : null}
    </div>
  );
}
