/** Motivo SAT, sustituta y solicitudes de cancelación (lámina «Cancelación no aceptada»). */
import {
  formatSaasCfdiSeriesFolio,
  isSaasCfdiStampedStatusView,
  saasCfdiStatusLabel,
} from "@shared/saas-cfdi";
import type { PlatformSaasCfdiCancellation } from "../../domain/saasCfdi";
import { formatCollectionsNoticeAt, formatCollectionsNoticeDay } from "./opsCollectionsCopy";

const REASON_LABEL: Record<string, string> = {
  "01": "Con errores, sustituida",
  "02": "Con errores, sin sustituir",
  "03": "No se llevó a cabo la operación",
  "04": "Operación nominativa en factura global",
};

type CancellationRequest = PlatformSaasCfdiCancellation["requests"][number];
type Substitute = NonNullable<PlatformSaasCfdiCancellation["substitute"]>;

function resultText(
  { result, resolvedAt }: CancellationRequest,
  sendFailed: boolean,
): string | null {
  const on = resolvedAt ? ` el ${formatCollectionsNoticeDay(resolvedAt)}` : "";
  switch (result) {
    case "pending":
      return sendFailed ? "el envío falló; se reintenta solo" : "en espera de respuesta";
    case "rejected":
      return `rechazada${on}`;
    case "timeout":
      return "sin respuesta del cliente";
    case "failed":
      return "no se completó";
    case "cancelled":
      return `cancelada${on}`;
    default:
      return null;
  }
}

function requestText(
  request: CancellationRequest,
  sendFailed: boolean,
  unsent: boolean,
): string {
  return [
    request.requestedAt ? formatCollectionsNoticeAt(request.requestedAt) : null,
    unsent && request.result === "pending"
      ? "sin enviar al SAT"
      : resultText(request, sendFailed),
  ]
    .filter(Boolean)
    .join(" · ");
}

function substituteText(sub: Substitute): string {
  const vigente =
    isSaasCfdiStampedStatusView(sub.statusView) &&
    sub.statusView !== "cancelled" &&
    sub.statusView !== "cancelling";
  return [
    formatSaasCfdiSeriesFolio(sub.series, sub.folio) ?? "Sin folio",
    vigente ? "vigente" : saasCfdiStatusLabel(sub.statusView).toLowerCase(),
    sub.chargeFolio ? `cobro ${sub.chargeFolio}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function OpsSaasCfdiCancellation({
  cancellation,
  sendFailed,
  unsent,
}: {
  cancellation: PlatformSaasCfdiCancellation;
  /** El último envío falló; la solicitud sigue pendiente. */
  sendFailed: boolean;
  /** La última solicitud espera una sustituta vigente y no se ha mandado al SAT. */
  unsent: boolean;
}) {
  const { reasonSat, substitute, requests } = cancellation;
  const textAt = (request: CancellationRequest, i: number) =>
    requestText(request, sendFailed, unsent && i === requests.length - 1);
  return (
    <div data-testid="ops-saas-cfdi-cancellation">
      <p className="ops-label m-0 mb-1">Cancelación</p>
      <dl className="m-0 grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
        {reasonSat ? (
          <>
            <dt className="font-medium">Motivo SAT</dt>
            <dd className="m-0">
              {REASON_LABEL[reasonSat] ? `${REASON_LABEL[reasonSat]} ` : ""}
              <span className="ops-font-mono ops-text-muted">{reasonSat}</span>
            </dd>
          </>
        ) : null}
        {substitute ? (
          <>
            <dt className="font-medium">La sustituye</dt>
            <dd className="m-0">{substituteText(substitute)}</dd>
          </>
        ) : null}
        {requests.length > 0 ? (
          <>
            <dt className="font-medium">Solicitudes</dt>
            <dd className="m-0">
              {requests.length === 1 ? (
                [requests.length, textAt(requests[0]!, 0)].filter(Boolean).join(" · ")
              ) : (
                <>
                  {requests.length}
                  <ul className="m-0 list-none p-0">
                    {requests.map((request, i) => (
                      <li key={`${request.requestedAt ?? ""}-${i}`}>{textAt(request, i)}</li>
                    ))}
                  </ul>
                </>
              )}
            </dd>
          </>
        ) : null}
      </dl>
    </div>
  );
}
