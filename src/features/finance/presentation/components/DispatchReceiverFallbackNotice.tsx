/**
 * Aviso R2 (P3/P5): el RFC receptor no está en el padrón y el correo va a los
 * contactos del cliente del viaje. No bloquea el envío.
 *
 * «Agregar como cliente» abre el alta en otra pestaña (sin precarga: el alta de
 * cliente no admite datos iniciales por URL ni estado de navegación).
 */

import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { AlertWithIcon } from "@shared/ui/alert";
import { usePermissions } from "@shared/permissions";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import type { DispatchReceiverFallback } from "../utils/groupDispatchDocumentsForSend";

const copy = dispatchRunsCopy.workbench.receiverFallback;

function AddAsClientLink({ rfc }: { rfc: string }) {
  return (
    <Link
      to={copy.addAsClientHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={copy.addAsClientAria(rfc)}
      className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
      onClick={(e) => e.stopPropagation()}
    >
      {copy.addAsClient}
      <ExternalLink className="h-3 w-3" aria-hidden />
    </Link>
  );
}

export function DispatchReceiverFallbackNotice({
  fallback,
  variant,
}: {
  fallback: DispatchReceiverFallback;
  /** `inline`: fila de grupo en Por enviar · `alert`: panel Confirmar. */
  variant: "inline" | "alert";
}) {
  const { hasPermission } = usePermissions();
  const canCreateClient = hasPermission("clients", "create");
  const notice = copy.notice(
    fallback.tripClientName ?? copy.tripClientFallback,
  );

  if (variant === "alert") {
    return (
      <AlertWithIcon
        variant="warning"
        data-testid="dispatch-receiver-fallback-notice"
      >
        <p>{notice}</p>
        {canCreateClient ? (
          <p className="mt-1">
            <AddAsClientLink rfc={fallback.receiverRfc} />
          </p>
        ) : null}
      </AlertWithIcon>
    );
  }

  return (
    <span
      data-testid="dispatch-receiver-fallback-notice"
      className="inline-flex basis-full flex-wrap items-center gap-x-2 border-l-2 border-warning bg-warning-soft px-2 py-0.5 text-xs font-normal text-warning-soft-foreground"
    >
      <span>{notice}</span>
      {canCreateClient ? <AddAsClientLink rfc={fallback.receiverRfc} /> : null}
    </span>
  );
}
