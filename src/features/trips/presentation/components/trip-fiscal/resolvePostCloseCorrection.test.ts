import { describe, expect, it } from "vitest";
import { resolvePostCloseCorrection } from "./resolvePostCloseCorrection";

const base = {
  type: "cargo_fiscal" as const,
  tripStatus: "completed" as const,
  operationalOutcome: "standard" as const,
  cfdiEmissionIntent: "con_cfdi" as const,
  hasActiveSplit: false,
  canExecuteFiscalEdit: true,
  canAdminManagerFiscal: true,
  invoicesLoading: false,
  linkedInvoices: [] as const,
};

describe("resolvePostCloseCorrection", () => {
  it("oculta sin permiso", () => {
    expect(
      resolvePostCloseCorrection({
        ...base,
        canExecuteFiscalEdit: false,
      }).kind,
    ).toBe("hidden");
  });

  it("loading mientras cargan facturas", () => {
    expect(
      resolvePostCloseCorrection({
        ...base,
        invoicesLoading: true,
      }).kind,
    ).toBe("loading");
  });

  it("apply_now sin facturas relevantes", () => {
    expect(resolvePostCloseCorrection(base).kind).toBe("apply_now");
  });

  it("apply_now con borrador (ignora accessory stamped más nuevo)", () => {
    const ui = resolvePostCloseCorrection({
      ...base,
      linkedInvoices: [
        {
          id: "inv-1",
          status: "draft",
          billingScope: "primary_transport",
          serie: "F",
          folio: 10,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "inv-2",
          status: "stamped",
          billingScope: "accessory",
          serie: "F",
          folio: 99,
          createdAt: "2026-06-01T00:00:00.000Z",
        },
      ],
    });
    expect(ui.kind).toBe("apply_now");
  });

  it("defer con stamped + Sustituir para admin", () => {
    const ui = resolvePostCloseCorrection({
      ...base,
      linkedInvoices: [
        {
          id: "inv-stamped",
          status: "stamped",
          billingScope: "primary_transport",
          serie: "F",
          folio: 1218,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
    expect(ui).toMatchObject({
      kind: "defer",
      folio: "F-1218",
      invoiceId: "inv-stamped",
      canSubstitute: true,
      askAdminHint: false,
    });
  });

  it("defer: contador ve aviso sin Sustituir (askAdminHint)", () => {
    const ui = resolvePostCloseCorrection({
      ...base,
      canAdminManagerFiscal: false,
      linkedInvoices: [
        {
          id: "inv-stamped",
          status: "stamped",
          billingScope: "primary_transport",
          serie: "F",
          folio: 1,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
    expect(ui).toMatchObject({
      kind: "defer",
      askAdminHint: true,
      canSubstitute: true,
    });
  });

  it("defer: canSubstituteInvoice=false (Q-5)", () => {
    const ui = resolvePostCloseCorrection({
      ...base,
      canSubstituteInvoice: false,
      linkedInvoices: [
        {
          id: "inv-stamped",
          status: "stamped",
          billingScope: "primary_transport",
          serie: "F",
          folio: 1,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
    expect(ui).toMatchObject({ kind: "defer", canSubstitute: false });
  });

  it("blocked INVOICE_STAMPING", () => {
    const ui = resolvePostCloseCorrection({
      ...base,
      linkedInvoices: [
        {
          id: "inv-s",
          status: "stamping",
          billingScope: "primary_transport",
          serie: "F",
          folio: 2,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
    expect(ui).toMatchObject({
      kind: "blocked",
      reason: "INVOICE_STAMPING",
      folio: "F-2",
    });
  });

  it("amount_fiscal blocked con split activo", () => {
    const ui = resolvePostCloseCorrection({
      ...base,
      type: "amount_fiscal",
      hasActiveSplit: true,
    });
    expect(ui).toMatchObject({
      kind: "blocked",
      reason: "TRIP_HAS_ACTIVE_SPLIT",
    });
  });

  it("hidden en viaje en falso / Sin factura / abierto", () => {
    expect(
      resolvePostCloseCorrection({
        ...base,
        operationalOutcome: "false_trip",
      }).kind,
    ).toBe("hidden");
    expect(
      resolvePostCloseCorrection({
        ...base,
        cfdiEmissionIntent: "sin_cfdi_efectivo",
      }).kind,
    ).toBe("hidden");
    expect(
      resolvePostCloseCorrection({
        ...base,
        tripStatus: "scheduled",
      }).kind,
    ).toBe("hidden");
  });
});
