import { describe, expect, it } from "vitest";

import { financeCopy } from "./financeCopy";

describe("financeCopy — orientación accountant", () => {
  it("Por facturar: search placeholder alineado a FA4 + aria espejo", () => {
    expect(financeCopy.invoiceable.searchPlaceholder).toBe("Cliente o RFC");
    expect(financeCopy.invoiceable.searchAriaLabel).toBe(
      "Buscar por cliente o RFC",
    );
  });

  it("Por facturar: primera factura del viaje y bloqueados = operación", () => {
    expect(financeCopy.invoiceable.descriptionAccountant).toMatch(
      /primera factura/i,
    );
    expect(financeCopy.invoiceable.descriptionAccountant).toMatch(/operación/i);
    expect(financeCopy.invoiceable.descriptionAccountant).toMatch(/Programado/i);
    expect(financeCopy.invoiceable.descriptionAccountant).not.toMatch(
      /solo al completar|solo completados/i,
    );
    expect(financeCopy.invoiceable.description).toMatch(/agrupados por cliente/i);
    expect(financeCopy.invoiceable.descriptionAccountant).not.toMatch(/patio/i);
    expect(financeCopy.invoiceable.descriptionAccountant).toMatch(
      /Requieren atención/i,
    );
    expect(financeCopy.invoiceable.empty.accountantDescription).toMatch(
      /Requieren atención/i,
    );
    expect(
      financeCopy.invoiceable.workbench.bucketDescriptions.blockedAccountant,
    ).toMatch(/pide a operación/i);
    expect(
      financeCopy.invoiceable.workbench.bucketDescriptions.blockedAccountant,
    ).not.toMatch(/completa ruta/i);
    expect(financeCopy.invoiceable.workbench.buckets.blocked).toBe(
      "Faltan datos",
    );
    expect(financeCopy.invoiceable.askOperations).toBe("Pide a operación");
  });

  it("Cartera accountant no enseña Aprobar ni liquidaciones como siguiente", () => {
    expect(financeCopy.page.hub.orientationAccountant).toMatch(/saldos/i);
    expect(financeCopy.page.hub.orientationAccountant).toMatch(/Por facturar/i);
    expect(financeCopy.page.hub.orientationAccountant).not.toMatch(/patio/i);
    expect(financeCopy.page.hub.orientationAccountant).not.toMatch(
      /Aprobar|Liquidaciones|nómina|SaaS/i,
    );
  });

  it("Cartera manager es saldos, sin Aprobar ni liquidaciones", () => {
    expect(financeCopy.page.hub.orientationManager).toMatch(/saldos/i);
    expect(financeCopy.page.hub.orientationManager).not.toMatch(
      /Aprobar|Liquidaciones|nómina|SaaS/i,
    );
    expect(financeCopy.page.hub.orientationManager).not.toBe(
      financeCopy.page.hub.orientationAccountant,
    );
  });
});
