import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  CartaPorteReadiness,
  StampingReadiness,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { InvoiceCreateReadinessChecklist } from "./InvoiceCreateReadinessChecklist";
import {
  buildCartaPorteChecklistItem,
  buildStampingChecklistItems,
} from "./invoiceCreateReadinessChecklistBuilders";

const copy = invoicingCopy.checklist;

function readiness(overrides: Partial<StampingReadiness> = {}): StampingReadiness {
  return {
    preparation: {
      identity: "ready",
      certificate: "ready",
      certificateDaysRemaining: 400,
      numbering: "ready",
      finkokEmitter: "n/a",
      pacPing: "ok",
    },
    stamps: {
      included: 420,
      used: 382,
      overage: 0,
      prepaidRemaining: 38,
      periodEnd: "2026-12-31",
      blocksStamping: false,
    },
    canStamp: true,
    blockReasons: [],
    ...overrides,
  };
}

describe("buildStampingChecklistItems (W6)", () => {
  it("sin datos no inventa filas", () => {
    expect(buildStampingChecklistItems(undefined)).toEqual([]);
  });

  it("Sello vigente y Timbres con bolsa", () => {
    const [cert, stamps] = buildStampingChecklistItems(readiness());
    expect(cert).toMatchObject({ key: "certificate", ok: true, warn: false });
    expect(stamps?.hint).toContain(copy.stampsRemaining(38, 420));
  });

  it("Sello por vencer avisa; vencido bloquea", () => {
    const base = readiness();
    const [expiring] = buildStampingChecklistItems({
      ...base,
      preparation: { ...base.preparation, certificate: "expiring", certificateDaysRemaining: 5 },
    });
    expect(expiring).toMatchObject({ ok: true, warn: true });
    const [expired] = buildStampingChecklistItems({
      ...base,
      preparation: { ...base.preparation, certificate: "expired" },
    });
    expect(expired).toMatchObject({ ok: false, hint: copy.certificateExpired });
  });

  it("5b: sello sin verificar avisa en ámbar sin bloquear", () => {
    const base = readiness();
    const [unverified] = buildStampingChecklistItems({
      ...base,
      preparation: {
        ...base.preparation,
        certificate: "unverified",
        certificateDaysRemaining: null,
      },
    });
    expect(unverified).toMatchObject({
      ok: true,
      warn: true,
      hint: copy.certificateUnverified,
    });
  });

  it("W18 (E13): «Quedan» = bolsa − usados (no el prepago); 0 usados → sin aviso", () => {
    const [, stamps] = buildStampingChecklistItems(
      readiness({
        stamps: {
          included: 210,
          used: 0,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
      }),
    );
    expect(stamps?.hint).toContain(copy.stampsRemaining(210, 210));
    expect(stamps).toMatchObject({ ok: true, warn: false });
  });

  it("W18: bolsa agotada (excedente) → «!» ámbar, no bloquea", () => {
    const [, stamps] = buildStampingChecklistItems(
      readiness({
        stamps: {
          included: 210,
          used: 212,
          overage: 2,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
      }),
    );
    expect(stamps?.hint).toContain(copy.stampsRemaining(0, 210));
    expect(stamps).toMatchObject({ ok: true, warn: true });
  });

  it("HS-47: sin permiso de billing, el bloqueo por plan se marca en rojo", () => {
    const [, stamps] = buildStampingChecklistItems({
      ...readiness({ stamps: null }),
      blockReasons: ["STAMP_QUOTA_BLOCKED"],
    });
    expect(stamps).toMatchObject({
      ok: false,
      warn: false,
      hint: copy.stampsBlocked,
    });
  });

  it("Timbres sin permiso de billing → pide a un administrador", () => {
    const [, stamps] = buildStampingChecklistItems(readiness({ stamps: null }));
    expect(stamps?.hint).toBe(copy.stampsNoAccess);
  });
});

function cartaPorte(
  overrides: Partial<CartaPorteReadiness> = {},
): CartaPorteReadiness {
  return {
    applies: true,
    ready: true,
    summary: {
      stopsTotal: 2,
      stopsReady: 2,
      cargosTotal: 3,
      cargosReady: 3,
    },
    issues: [],
    ...overrides,
  };
}

describe("buildCartaPorteChecklistItem (A1-F1)", () => {
  it("sin datos o applies:false no inventa fila", () => {
    expect(buildCartaPorteChecklistItem(undefined)).toBeNull();
    expect(
      buildCartaPorteChecklistItem(cartaPorte({ applies: false })),
    ).toBeNull();
  });

  it("lista ✓ con resumen de paradas y cargas", () => {
    const item = buildCartaPorteChecklistItem(cartaPorte());
    expect(item).toMatchObject({
      key: "cartaPorte",
      ok: true,
      warn: false,
      doneHint: copy.cartaPorteSummary(2, 3),
    });
  });

  it("sin action (F1): enlace Corregir en el viaje", () => {
    const item = buildCartaPorteChecklistItem(
      cartaPorte({
        ready: false,
        summary: {
          stopsTotal: 2,
          stopsReady: 1,
          cargosTotal: 3,
          cargosReady: 3,
        },
        issues: [
          {
            code: "STOP_POSTAL_CODE_INVALID",
            message: "El CP del destino no está en el catálogo del SAT",
            target: {
              kind: "stop",
              id: "s-2",
              label: "Parada 2 · Bodega Saltillo Norte",
            },
          },
        ],
      }),
    );
    expect(item).toMatchObject({
      ok: false,
      warn: true,
      action: "open_trip_tab",
      actionLabel: copy.cartaPorteFixInTrip,
    });
    expect(item?.pendingHint).toContain("Parada 2 · Bodega Saltillo Norte");
  });

  it("A1-F1b: fix_stop_fiscal → Corregir RFC de la parada", () => {
    const item = buildCartaPorteChecklistItem(
      cartaPorte({
        ready: false,
        issues: [
          {
            code: "CP31_STOP_RFC_REQUIRED",
            message: "Falta RFC",
            target: {
              kind: "stop",
              id: "s-4",
              label: "Parada 4",
            },
            action: "fix_stop_fiscal",
          },
        ],
      }),
    );
    expect(item).toMatchObject({
      action: "fix_stop_fiscal",
      actionLabel: copy.cartaPorteFixStopFiscal,
    });
  });

  it("A1-F2 H-3: fix_stop_fiscal + domicilio → Corregir domicilio de la parada", () => {
    const item = buildCartaPorteChecklistItem(
      cartaPorte({
        ready: false,
        issues: [
          {
            code: "CP31_POSTAL_CODE_NOT_IN_CATALOG",
            message: "CP inválido",
            target: {
              kind: "stop",
              id: "s-5",
              label: "Parada 5",
            },
            action: "fix_stop_fiscal",
          },
        ],
      }),
    );
    expect(item).toMatchObject({
      action: "fix_stop_fiscal",
      actionLabel: copy.cartaPorteFixStopDomicilio,
    });
  });

  it("A1-F1b: action null → sin CTA", () => {
    const item = buildCartaPorteChecklistItem(
      cartaPorte({
        ready: false,
        issues: [
          {
            code: "CP31_CARGO_MISSING",
            message: "Falta clave SAT",
            target: { kind: "cargo", id: "c-1", label: "Carga 1" },
            action: null,
          },
        ],
      }),
    );
    expect(item).toMatchObject({
      action: null,
      actionLabel: null,
    });
  });

  it("C2: form_cargo_fiscal sin id → Agregar carga", () => {
    const item = buildCartaPorteChecklistItem(
      cartaPorte({
        ready: false,
        issues: [
          {
            code: "CP31_CARGO_REQUIRED",
            message: "Falta carga",
            target: { kind: "cargo", id: null, label: null },
            action: "form_cargo_fiscal",
          },
        ],
      }),
    );
    expect(item).toMatchObject({
      action: "form_cargo_fiscal",
      actionLabel: copy.cartaPorteFixCargoFiscalAdd,
    });
  });

  it("C2: form_cargo_fiscal con id → Corregir carga", () => {
    const item = buildCartaPorteChecklistItem(
      cartaPorte({
        ready: false,
        issues: [
          {
            code: "CP31_CARGO_WEIGHT_INVALID",
            message: "Peso inválido",
            target: { kind: "cargo", id: "c-2", label: "Carga 2" },
            action: "form_cargo_fiscal",
          },
        ],
      }),
    );
    expect(item).toMatchObject({
      action: "form_cargo_fiscal",
      actionLabel: copy.cartaPorteFixCargoFiscalEdit,
    });
  });

  it("C2: form_amount_fiscal / form_fleet_fiscal", () => {
    expect(
      buildCartaPorteChecklistItem(
        cartaPorte({
          ready: false,
          issues: [
            {
              code: "X",
              message: "flete",
              target: { kind: "route", id: null, label: null },
              action: "form_amount_fiscal",
            },
          ],
        }),
      ),
    ).toMatchObject({
      action: "form_amount_fiscal",
      actionLabel: copy.cartaPorteFixAmountFiscal,
    });
    expect(
      buildCartaPorteChecklistItem(
        cartaPorte({
          ready: false,
          issues: [
            {
              code: "X",
              message: "flota",
              target: { kind: "vehicle", id: "v-1", label: "TR-1" },
              action: "form_fleet_fiscal",
            },
          ],
        }),
      ),
    ).toMatchObject({
      action: "form_fleet_fiscal",
      actionLabel: copy.cartaPorteFixFleetFiscal,
    });
  });
});

describe("InvoiceCreateReadinessChecklist Carta Porte (A1-F1)", () => {
  const baseReadiness = {
    receiverOk: true,
    conceptsOk: true,
    totalOk: true,
    allOk: true,
  };

  it("servicios adicionales: no muestra fila Carta Porte", () => {
    render(
      <InvoiceCreateReadinessChecklist
        readiness={baseReadiness}
        cartaPorteReadiness={cartaPorte({ applies: false, ready: true })}
      />,
    );
    expect(screen.queryByText(copy.cartaPorte)).not.toBeInTheDocument();
    expect(screen.getByText(copy.allReady)).toBeInTheDocument();
  });

  it("no listo: avisa, oculta Listo para timbrar y dispara Corregir", async () => {
    const user = userEvent.setup();
    const onFix = vi.fn();
    render(
      <InvoiceCreateReadinessChecklist
        readiness={baseReadiness}
        cartaPorteReadiness={cartaPorte({
          ready: false,
          issues: [
            {
              code: "STOP_POSTAL_CODE_INVALID",
              message: "El CP del destino no está en el catálogo del SAT",
              target: {
                kind: "stop",
                id: "s-2",
                label: "Parada 2 · Bodega Saltillo Norte",
              },
            },
          ],
        })}
        onFixCartaPorte={onFix}
      />,
    );
    expect(screen.getByText(copy.cartaPorte)).toBeInTheDocument();
    expect(screen.queryByText(copy.allReady)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: copy.cartaPorteFixInTrip }),
    );
    expect(onFix).toHaveBeenCalledOnce();
  });

  it("A1-F1b: CTA Corregir RFC de la parada; action null sin botón", async () => {
    const user = userEvent.setup();
    const onFix = vi.fn();
    const { rerender } = render(
      <InvoiceCreateReadinessChecklist
        readiness={baseReadiness}
        cartaPorteReadiness={cartaPorte({
          ready: false,
          issues: [
            {
              code: "CP31_STOP_RFC_REQUIRED",
              message: "Falta RFC",
              target: { kind: "stop", id: "s-1", label: "Parada 1" },
              action: "fix_stop_fiscal",
            },
          ],
        })}
        onFixCartaPorte={onFix}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: copy.cartaPorteFixStopFiscal }),
    );
    expect(onFix).toHaveBeenCalledOnce();

    rerender(
      <InvoiceCreateReadinessChecklist
        readiness={baseReadiness}
        cartaPorteReadiness={cartaPorte({
          ready: false,
          issues: [
            {
              code: "CP31_CARGO_MISSING",
              message: "Falta clave SAT",
              target: { kind: "cargo", id: "c-1", label: "Carga 1" },
              action: null,
            },
          ],
        })}
        onFixCartaPorte={onFix}
      />,
    );
    expect(
      screen.queryByRole("button", { name: copy.cartaPorteFixInTrip }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.cartaPorteFixStopFiscal }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Falta clave SAT/)).toBeInTheDocument();
  });
});
