import { describe, expect, it } from "vitest";
import { dispatchRunsCopy } from "./dispatchRunsCopy";

const forbidden =
  /corrida|digest|despachar|encolar|esquema de facturación|timbrar|timbrad|cadence|ancla|exclusive|actual_arrival|billing_scheme|force_resend|\bscheduled\b/i;

function collectStrings(value: unknown, acc: string[] = []): string[] {
  if (typeof value === "string") {
    acc.push(value);
    return acc;
  }
  if (typeof value === "function") {
    return acc;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, acc);
    return acc;
  }
  if (value && typeof value === "object") {
    for (const nested of Object.values(value)) collectStrings(nested, acc);
  }
  return acc;
}

describe("dispatchRunsCopy glossary", () => {
  it("workbench y periodo no usan jerga de corrida/esquema/timbrar", () => {
    const blob = collectStrings({
      workbench: dispatchRunsCopy.workbench,
      tab: dispatchRunsCopy.tab,
      status: dispatchRunsCopy.status,
      detail: dispatchRunsCopy.detail,
      toast: dispatchRunsCopy.toast,
    }).join("\n");
    // «timbrados» en copy REP del periodo (D1) es lenguaje de producto, no jerga de corrida.
    const withoutRepStampCopy = blob.replace(/\btimbrados?\b/gi, "");
    expect(withoutRepStampCopy).not.toMatch(forbidden);
    expect(blob).not.toMatch(/Historial/);
    expect(blob).not.toMatch(/PDF\/XML adjuntos/i);
  });

  it("Correo del periodo: Armar lista + empty sin frecuencias + checklist", () => {
    expect(dispatchRunsCopy.tab.title).toBe("Correo del periodo");
    expect(dispatchRunsCopy.tab.executeCta).toBe("Armar lista del periodo");
    expect(dispatchRunsCopy.tab.createDialog.title).toBe(
      "Armar lista del periodo",
    );
    expect(dispatchRunsCopy.tab.empty.noSchemesCta).toBe(
      "Crear frecuencia de envío",
    );
    expect(dispatchRunsCopy.tab.createDialog.settingsHref).toBe(
      "/settings/billing-schemes",
    );
    expect(dispatchRunsCopy.tab.createDialog.settingsLink).toBe(
      "Crear frecuencia de envío",
    );
    expect(dispatchRunsCopy.tab.relatedConfig.href).toBe(
      "/settings/billing-schemes",
    );
    expect(dispatchRunsCopy.tab.checklist.steps).toHaveLength(3);
    expect(dispatchRunsCopy.tab.checklist.steps[0]).toMatch(/Frecuencia/i);
    expect(dispatchRunsCopy.tab.checklist.steps[1]).toMatch(/cliente/i);
    expect(dispatchRunsCopy.tab.checklist.steps[2]).toMatch(/Armar/i);
    expect(dispatchRunsCopy.tab.empty.autoEmptyTitle).toMatch(
      /envío automático no mandó nada/i,
    );
    expect(dispatchRunsCopy.workbench.armPeriodCta).toBe(
      "Armar lista del periodo",
    );
  });

  it("toolbar del periodo usa Filtros y empty virgen distinto del recorte", () => {
    const filters = dispatchRunsCopy.tab.filters;
    expect(filters.showFilters).toBe("Filtros");
    expect(filters.statusLabel).toBe("Estado");
    expect(filters.statusAll).toBe("Todos");
    expect(filters.schemeLabel).toBe("Frecuencia de envío");
    expect(filters.schemeAll).toBe("Todas");
    expect(JSON.stringify(filters)).not.toMatch(/Más filtros/);
    expect(dispatchRunsCopy.tab.empty.recorteTitle).toMatch(/estos filtros/);
    expect(dispatchRunsCopy.tab.empty.title).not.toMatch(/estos filtros/);
  });

  it("estados de lote usan Por revisar y Automático", () => {
    expect(dispatchRunsCopy.status.previewed).toBe("Por revisar");
    expect(dispatchRunsCopy.status.completed).toBe("Enviada");
    expect(dispatchRunsCopy.status.cancelled).toBe("Cancelada");
    expect(dispatchRunsCopy.status.sending).toBe("Enviando");
    expect(dispatchRunsCopy.tab.origin.scheduled).toBe("Automático");
    expect(dispatchRunsCopy.tab.origin.manual).toBe("Manual");
    expect(dispatchRunsCopy.emptyScheduled.label).toBe("Sin documentos");
    expect(dispatchRunsCopy.tab.filters.hideEmptyScheduledOn).toMatch(
      /Ocultar automáticos sin envío/,
    );
    expect(dispatchRunsCopy.workbench.title).toBe("Envíos");
    expect(dispatchRunsCopy.workbench.typeFilter.showFilters).toBe("Filtros");
    expect(dispatchRunsCopy.workbench.typeFilter.all).toBe("Todos");
    expect(dispatchRunsCopy.workbench.typeFilter.invoice).toBe("Facturas");
    expect(dispatchRunsCopy.workbench.typeFilter.rep).toBe("REPs");
    expect(
      [
        dispatchRunsCopy.workbench.typeFilter.all,
        dispatchRunsCopy.workbench.typeFilter.invoice,
        dispatchRunsCopy.workbench.typeFilter.rep,
      ].every((label) => !label.startsWith("Tipo:")),
    ).toBe(true);
    expect(dispatchRunsCopy.workbench.typeFilter.chip("Facturas")).toBe(
      "Tipo: Facturas",
    );
    expect(dispatchRunsCopy.workbench.documentLabels.rep("REP-aa")).toBe(
      "REP-aa",
    );
    expect(dispatchRunsCopy.workbench.documentLabels.typeRep).toBe("REP");
    expect(dispatchRunsCopy.workbench.documentLabels.typeRepLong).toBe(
      "Comprobante de pago (REP)",
    );
    expect(dispatchRunsCopy.workbench.bucketDescriptions.period).toMatch(
      /Listas por revisar o con errores/,
    );
    expect(dispatchRunsCopy.detail.emptyScheduledAlert.cta).toBe(
      "Armar lista del periodo",
    );
    expect(dispatchRunsCopy.detail.sendCta).toBe(
      "Mandar el correo del periodo",
    );
    expect(dispatchRunsCopy.detail.i1Banner).toMatch(/No factura ni cobra/);
    expect(dispatchRunsCopy.detail.sections.invoicesAnchor).toMatch(
      /Viajes que ya cerraron/,
    );
    expect(dispatchRunsCopy.detail.sections.repsAnchor).toMatch(
      /Comprobantes timbrados/,
    );
  });

  it("copy del corte cerrado y del lote habla de enlace ZIP, no adjuntos", () => {
    expect(dispatchRunsCopy.tab.createDialog.title).toBe(
      "Armar lista del periodo",
    );
    expect(dispatchRunsCopy.tab.createDialog.description).toMatch(
      /último corte ya cerrado/i,
    );
    expect(
      dispatchRunsCopy.detail.periodCalendar("18", "24", "25"),
    ).toBe(
      "Viajes que cerraron del 18 al 24. El 25 es el día del corte y no entra.",
    );
    expect(dispatchRunsCopy.detail.periodEvent(48)).toBe(
      "Viajes que cerraron en las últimas 48 horas, hasta ahora.",
    );
    expect(dispatchRunsCopy.detail.confirm.emailNote).toMatch(/enlace/);
    expect(dispatchRunsCopy.detail.confirm.emailNote).not.toMatch(/adjunto/i);
    expect(dispatchRunsCopy.detail.resendConfirm.emailNote).toMatch(/enlace/);
    expect(dispatchRunsCopy.detail.resendConfirm.emailNote).not.toMatch(
      /adjunto/i,
    );
    // D1′ — reenvío del mismo paquete invalida el enlace anterior; otros docs no.
    expect(dispatchRunsCopy.detail.resendConfirm.emailNote).toMatch(
      /enlace anterior de este mismo paquete deja de funcionar/i,
    );
    expect(dispatchRunsCopy.detail.resendConfirm.emailNote).toMatch(
      /otros documentos no afecta/i,
    );
    expect(dispatchRunsCopy.detail.resendConfirm.emailNote).not.toMatch(
      /cualquier (nuevo )?correo/i,
    );
    expect(dispatchRunsCopy.workbench.confirmSheet.combinedNotice.resend[0]).toMatch(
      /enlace anterior de este mismo paquete deja de funcionar/i,
    );
    expect(dispatchRunsCopy.workbench.confirmSheet.combinedNotice.resend[0]).not.toMatch(
      /cualquier (nuevo )?correo/i,
    );
    expect(dispatchRunsCopy.workbench.confirmSheet.resendWarning).toMatch(
      /enlace anterior de este mismo paquete deja de funcionar/i,
    );
    expect(dispatchRunsCopy.tab.createDialog.alreadyOpen.title).toBe(
      "Ya hay una lista de este corte",
    );
    expect(dispatchRunsCopy.tab.createDialog.alreadyOpen.bodyOnList).toMatch(
      /Ábrela en esta pantalla/i,
    );
    expect(
      dispatchRunsCopy.tab.createDialog.alreadyOpen.bodyFromWorkbench,
    ).toMatch(/Correo del periodo/i);
  });

  it("Envíos pending/sent: placeholder corto + aria espejo", () => {
    expect(dispatchRunsCopy.workbench.pending.searchPlaceholder).toBe(
      "Cliente o folio",
    );
    expect(dispatchRunsCopy.workbench.sent.searchPlaceholder).toBe(
      "Cliente o folio",
    );
    expect(dispatchRunsCopy.workbench.pending.searchAriaLabel).toBe(
      "Buscar por cliente o folio",
    );
    expect(dispatchRunsCopy.workbench.sent.searchAriaLabel).toBe(
      "Buscar por cliente o folio",
    );
  });

  it("Envíos pending/sent: hint multi-cliente (EN4)", () => {
    expect(dispatchRunsCopy.workbench.pending.selectedHint).toMatch(
      /correo por cliente/i,
    );
    expect(dispatchRunsCopy.workbench.sent.selectedHint).toMatch(
      /correo por cliente/i,
    );
  });
});
