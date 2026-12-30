import type { CompensationTemplateEvent } from "../../domain/entities";
import type { CompensationTemplateEventAction } from "../../domain/enums";
import { formatTariffMoment } from "./tariffDates";

function actorName(event: CompensationTemplateEvent): string | null {
  const who = [event.actorFirstName, event.actorLastName].filter(Boolean).join(" ").trim();
  return who || event.actorEmail || null;
}

function payloadVersion(payload: Record<string, unknown>): number | null {
  const raw = payload.version;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Frase Operate-Tar-Ficha para un evento de plantilla (TB5-P3-2).
 * Si no hay actor o acción conocida, cae a etiqueta corta + fecha.
 */
export function formatTemplateActivityPhrase(event: CompensationTemplateEvent): {
  dateLabel: string;
  phrase: string;
} {
  const dateLabel = formatTariffMoment(event.createdAt);
  const who = actorName(event);
  const version = payloadVersion(event.payload);
  const action = event.action as CompensationTemplateEventAction | string;

  if (who) {
    if (action === "activated" && version != null) {
      const prev = version > 1 ? version - 1 : null;
      return {
        dateLabel,
        phrase: prev
          ? `${who} activó la v${version}; la v${prev} quedó reemplazada`
          : `${who} activó la v${version}`,
      };
    }
    if (action === "version_created" && version != null) {
      return {
        dateLabel,
        phrase: `${who} creó la v${version} (borrador)`,
      };
    }
    if (action === "created") {
      return {
        dateLabel,
        phrase: version != null ? `${who} creó la v${version}` : `${who} creó la tarifa`,
      };
    }
    if (action === "deactivated" && version != null) {
      const reason = event.payload.reason;
      if (reason === "sibling_activated") {
        return { dateLabel, phrase: `${who} reemplazó la v${version}` };
      }
      return { dateLabel, phrase: `${who} desactivó la v${version}` };
    }
    if (action === "config_updated") {
      return { dateLabel, phrase: `${who} actualizó la configuración` };
    }
    if (action === "metadata_updated") {
      return { dateLabel, phrase: `${who} actualizó los datos` };
    }
  }

  const fallback =
    action === "activated"
      ? "Tarifa activada"
      : action === "version_created"
        ? "Nueva versión creada"
        : action === "created"
          ? "Tarifa creada"
          : action === "deactivated"
            ? "Tarifa desactivada"
            : String(action);
  return {
    dateLabel,
    phrase: who ? `${who} · ${fallback}` : fallback,
  };
}
