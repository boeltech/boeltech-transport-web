/**
 * Avisos ámbar del receptor en Envíos. No bloquean el envío.
 *
 * - `DispatchReceiverFallbackNotice` (P3/P5/P12): el RFC receptor no está en el
 *   padrón y el correo va a los contactos del cliente del viaje. «Agregar como
 *   cliente» abre el alta precargada en otra pestaña (P10: solo el id de la
 *   factura viaja en la URL) y arma el refresco de Envíos al volver.
 * - `DispatchSplitLegReceiverNotice` (P8): pierna emitida a otro RFC; mismo
 *   marcado, sin enlace (darlo de alta no cambia los destinatarios).
 * - `DispatchReceiverNoticeFrame`: el marcado compartido (inline / alert), que
 *   también usa el aviso por fila del detalle de corrida (P9).
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { AlertWithIcon } from "@shared/ui/alert";
import { usePermissions } from "@shared/permissions";
import { armDispatchRefreshOnReturn } from "../../application/hooks/useRefreshDispatchOnReturn";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import type {
  DispatchReceiverFallback,
  DispatchSplitLegNotice,
} from "../utils/groupDispatchDocumentsForSend";

const copy = dispatchRunsCopy.workbench.receiverFallback;
const splitLegCopy = dispatchRunsCopy.workbench.splitLegReceiver;

export type DispatchReceiverNoticeVariant = "inline" | "alert";

function AddAsClientLink({
  rfc,
  sourceInvoiceId,
}: {
  rfc: string;
  sourceInvoiceId: string | null;
}) {
  return (
    <Link
      to={copy.addAsClientHref(sourceInvoiceId)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={copy.addAsClientAria(rfc)}
      className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
      onClick={(e) => {
        e.stopPropagation();
        armDispatchRefreshOnReturn();
      }}
    >
      {copy.addAsClient}
      <ExternalLink className="h-3 w-3" aria-hidden />
    </Link>
  );
}

/** Marcado del aviso: `inline` (fila / celda) · `alert` (panel Confirmar). */
export function DispatchReceiverNoticeFrame({
  variant,
  text,
  action,
  testId,
}: {
  variant: DispatchReceiverNoticeVariant;
  text: string;
  action?: ReactNode;
  testId: string;
}) {
  if (variant === "alert") {
    return (
      <AlertWithIcon variant="warning" data-testid={testId}>
        <p>{text}</p>
        {action ? <p className="mt-1">{action}</p> : null}
      </AlertWithIcon>
    );
  }

  return (
    <span
      data-testid={testId}
      className="inline-flex basis-full flex-wrap items-center gap-x-2 whitespace-normal border-l-2 border-warning bg-warning-soft px-2 py-0.5 text-xs font-normal text-warning-soft-foreground"
    >
      <span>{text}</span>
      {action ?? null}
    </span>
  );
}

export function DispatchReceiverFallbackNotice({
  fallback,
  variant,
}: {
  fallback: DispatchReceiverFallback;
  /** `inline`: fila de grupo en Por enviar · `alert`: panel Confirmar. */
  variant: DispatchReceiverNoticeVariant;
}) {
  const { hasPermission } = usePermissions();
  const canCreateClient = hasPermission("clients", "create");
  const notice = fallback.tripClientName
    ? copy.notice(fallback.tripClientName)
    : copy.noticeWithoutClient;

  return (
    <DispatchReceiverNoticeFrame
      variant={variant}
      text={notice}
      testId="dispatch-receiver-fallback-notice"
      action={
        canCreateClient ? (
          <AddAsClientLink
            rfc={fallback.receiverRfc}
            sourceInvoiceId={fallback.sourceInvoiceId}
          />
        ) : null
      }
    />
  );
}

export function DispatchSplitLegReceiverNotice({
  splitLegNotice,
  variant,
}: {
  splitLegNotice: DispatchSplitLegNotice;
  variant: DispatchReceiverNoticeVariant;
}) {
  const notice = splitLegNotice.legClientName
    ? splitLegCopy.notice(splitLegNotice.legClientName)
    : splitLegCopy.noticeWithoutClient;

  return (
    <DispatchReceiverNoticeFrame
      variant={variant}
      text={notice}
      testId="dispatch-split-leg-receiver-notice"
    />
  );
}
