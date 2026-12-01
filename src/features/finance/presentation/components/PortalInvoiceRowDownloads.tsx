import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { Button } from "@shared/ui/button";
import {
  useDownloadInvoiceXml,
  useOpenInvoicePdf,
} from "@features/invoicing/application";
import { financeCopy } from "../copy";

const portalCopy = financeCopy.page.portal;

export function PortalInvoiceRowDownloads({
  invoiceId,
  serieFolio,
}: {
  invoiceId: string;
  serieFolio: string;
}) {
  const { toast } = useToast();
  const { mutate: openPdf, isPending: pdfPending } = useOpenInvoicePdf({
    onError: (err) =>
      toast({
        title: getErrorMessage(err),
        variant: "destructive",
      }),
  });
  const { mutate: downloadXml, isPending: xmlPending } = useDownloadInvoiceXml({
    onError: (err) =>
      toast({
        title: getErrorMessage(err),
        variant: "destructive",
      }),
  });

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={pdfPending}
        onClick={() => openPdf({ id: invoiceId, serieFolio })}
      >
        {portalCopy.table.downloadPdf}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={xmlPending}
        onClick={() => downloadXml({ id: invoiceId, serieFolio })}
      >
        {portalCopy.table.downloadXml}
      </Button>
    </div>
  );
}
