import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import type { Trip, TripSettlementException } from "@features/trips/domain";
import { cfdiEmissionIntentCopy } from "../copy/cfdiEmissionIntentCopy";
import {
  TripLiquidacionChip,
  type TripLiquidacionGovernance,
} from "./TripLiquidacionChip";

const regularizeGovernance = (): TripLiquidacionGovernance => ({
  canOpenSinCfdi: false,
  changeKind: "apply",
  canRegularize: true,
  regularizeCashLocked: false,
  openRequest: null,
  canApprove: false,
  canCancel: false,
  approvalsHref: null,
});

function makeOpenRequest(
  overrides: Partial<TripSettlementException> = {},
): TripSettlementException {
  return {
    id: "ex-1",
    tripId: "trip-1",
    status: "in_progress",
    reason: "Motivo de solicitud largo",
    requestedBy: "user-1",
    requestedByName: "Ana López",
    approvalInstanceId: null,
    createdAt: new Date("2026-11-01T12:00:00.000Z"),
    updatedAt: new Date("2026-11-01T12:00:00.000Z"),
    closedAt: null,
    approval: null,
    ...overrides,
  };
}

vi.mock("@features/trips/application", () => ({
  useUpdateTrip: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    tripCode: "TRP-1",
    cfdiEmissionIntent: "sin_cfdi_efectivo",
    client: { cfdiReceptorProfile: "receptor_cfdi" },
    ...overrides,
  } as Trip;
}

function renderChip(
  trip: Trip,
  governance: TripLiquidacionGovernance | null = null,
) {
  return render(
    <MemoryRouter>
      <TripLiquidacionChip trip={trip} governance={governance} />
    </MemoryRouter>,
  );
}

describe("TripLiquidacionChip — header meta (ADR-0096)", () => {
  it("sin gobierno: badge, sin Select", () => {
    renderChip(makeTrip({ cfdiEmissionIntent: "sin_cfdi_efectivo" }));

    expect(
      screen.getByText(cfdiEmissionIntentCopy.chip.sinCfdi),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("solo lectura sin_cfdi: badge, sin Select", () => {
    renderChip(makeTrip({ cfdiEmissionIntent: "sin_cfdi_efectivo" }));

    expect(
      screen.getByText(cfdiEmissionIntentCopy.chip.sinCfdi),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("solo lectura emitir_cfdi: badge Con factura, sin Select", () => {
    renderChip(makeTrip({ cfdiEmissionIntent: "emitir_cfdi" }));

    expect(
      screen.getByText(cfdiEmissionIntentCopy.chip.conCfdi),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("completed + facturado: sin gobierno → sin Select", () => {
    renderChip(
      makeTrip({
        status: "completed" as never,
        cfdiEmissionIntent: "emitir_cfdi",
      }),
    );
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("con paso abre el diálogo Solicitar Sin factura", async () => {
    const user = userEvent.setup();
    renderChip(makeTrip({ cfdiEmissionIntent: "emitir_cfdi" }), {
      canOpenSinCfdi: true,
      changeKind: "request",
      canRegularize: false,
      regularizeCashLocked: false,
      openRequest: null,
      canApprove: false,
      canCancel: false,
      approvalsHref: null,
    });
    await user.click(
      screen.getByRole("button", {
        name: cfdiEmissionIntentCopy.governance.changeCta,
      }),
    );
    expect(
      screen.getByRole("button", {
        name: cfdiEmissionIntentCopy.governance.requestSinCfdi,
      }),
    ).toBeInTheDocument();
  });

  it("sin paso abre el diálogo Usar Sin factura", async () => {
    const user = userEvent.setup();
    renderChip(makeTrip({ cfdiEmissionIntent: "emitir_cfdi" }), {
      canOpenSinCfdi: true,
      changeKind: "apply",
      canRegularize: false,
      regularizeCashLocked: false,
      openRequest: null,
      canApprove: false,
      canCancel: false,
      approvalsHref: null,
    });
    await user.click(
      screen.getByRole("button", {
        name: cfdiEmissionIntentCopy.governance.changeCta,
      }),
    );
    expect(
      screen.getByRole("button", {
        name: cfdiEmissionIntentCopy.governance.useSinCfdi,
      }),
    ).toBeInTheDocument();
  });

  it("con regularizeCashLocked no muestra cashFreeze inline (freeze va a alerts)", () => {
    renderChip(makeTrip({ cfdiEmissionIntent: "sin_cfdi_efectivo" }), {
      canOpenSinCfdi: false,
      changeKind: "apply",
      canRegularize: false,
      regularizeCashLocked: true,
      openRequest: null,
      canApprove: false,
      canCancel: false,
      approvalsHref: null,
    });
    expect(
      screen.queryByText(cfdiEmissionIntentCopy.governance.cashFreeze),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/congelado/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: cfdiEmissionIntentCopy.governance.history,
      }),
    ).toBeInTheDocument();
  });

  it("regularize: description Con factura; no reusa body Sin", async () => {
    const user = userEvent.setup();
    const g = cfdiEmissionIntentCopy.governance;
    renderChip(makeTrip({ cfdiEmissionIntent: "sin_cfdi_efectivo" }), {
      canOpenSinCfdi: false,
      changeKind: "apply",
      canRegularize: true,
      regularizeCashLocked: false,
      openRequest: null,
      canApprove: false,
      canCancel: false,
      approvalsHref: null,
    });
    await user.click(
      screen.getByRole("button", { name: g.regularizeCta }),
    );
    expect(screen.getByRole("heading", { name: g.dialogTitleRegularize })).toBeInTheDocument();
    expect(screen.getByText(g.dialogBodyRegularize)).toBeInTheDocument();
    expect(screen.queryByText(g.dialogBodySin)).not.toBeInTheDocument();
    expect(screen.queryByText(/no aparecerá en Por facturar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/no llevará Carta Porte/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(cfdiEmissionIntentCopy.complianceNotice),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText(g.reasonLabel)).toBeInTheDocument();
  });

  it("sin apply: body Sin + complianceNotice + título Pasar", async () => {
    const user = userEvent.setup();
    const g = cfdiEmissionIntentCopy.governance;
    renderChip(makeTrip({ cfdiEmissionIntent: "emitir_cfdi" }), {
      canOpenSinCfdi: true,
      changeKind: "apply",
      canRegularize: false,
      regularizeCashLocked: false,
      openRequest: null,
      canApprove: false,
      canCancel: false,
      approvalsHref: null,
    });
    await user.click(
      screen.getByRole("button", { name: g.changeCta }),
    );
    expect(screen.getByRole("heading", { name: g.dialogTitleSin })).toBeInTheDocument();
    expect(screen.getByText(g.dialogBodySin)).toBeInTheDocument();
    expect(
      screen.getByText(cfdiEmissionIntentCopy.complianceNotice),
    ).toBeInTheDocument();
  });

  it("reject: body Con factura; sin complianceNotice", async () => {
    const user = userEvent.setup();
    const g = cfdiEmissionIntentCopy.governance;
    renderChip(makeTrip({ cfdiEmissionIntent: "emitir_cfdi" }), {
      canOpenSinCfdi: false,
      changeKind: "request",
      canRegularize: false,
      regularizeCashLocked: false,
      openRequest: makeOpenRequest(),
      canApprove: true,
      canCancel: false,
      approvalsHref: null,
    });
    await user.click(screen.getByRole("button", { name: g.reject }));
    expect(screen.getByRole("heading", { name: g.dialogTitleReject })).toBeInTheDocument();
    expect(screen.getByText(g.dialogBodyReject)).toBeInTheDocument();
    expect(screen.queryByText(g.dialogBodySin)).not.toBeInTheDocument();
    expect(
      screen.queryByText(cfdiEmissionIntentCopy.complianceNotice),
    ).not.toBeInTheDocument();
  });
});

describe("TripLiquidacionChip — panel Factura del viaje (F12)", () => {
  it("layout panel: card con título y CTAs; Historial en el panel", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TripLiquidacionChip
          trip={makeTrip({ cfdiEmissionIntent: "emitir_cfdi" })}
          governance={{
            canOpenSinCfdi: true,
            changeKind: "apply",
            canRegularize: false,
            regularizeCashLocked: false,
            openRequest: null,
            canApprove: false,
            canCancel: false,
            approvalsHref: null,
          }}
          layout="panel"
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("trip-factura-viaje-panel")).toBeInTheDocument();
    expect(
      screen.getByText(cfdiEmissionIntentCopy.field.label),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: cfdiEmissionIntentCopy.governance.changeCta,
      }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: cfdiEmissionIntentCopy.governance.history,
      }),
    );
    expect(
      screen.getByRole("heading", {
        name: cfdiEmissionIntentCopy.governance.historyTitle,
      }),
    ).toBeInTheDocument();
  });

  it("layout panel + showCashFreeze: aviso de cobros activos", () => {
    render(
      <MemoryRouter>
        <TripLiquidacionChip
          trip={makeTrip({ cfdiEmissionIntent: "sin_cfdi_efectivo" })}
          layout="panel"
          showCashFreeze
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByText(cfdiEmissionIntentCopy.governance.cashFreeze),
    ).toBeInTheDocument();
  });
});

describe("TripLiquidacionChip — Sheet Historial (F1 Conform)", () => {
  const g = cfdiEmissionIntentCopy.governance;

  it("título sentence-case; description ≠ empty; empty Con factura una sola vez", async () => {
    const user = userEvent.setup();
    renderChip(makeTrip({ cfdiEmissionIntent: "emitir_cfdi" }));
    await user.click(screen.getByRole("button", { name: g.history }));

    expect(
      screen.getByRole("heading", { name: g.historyTitle }),
    ).toBeInTheDocument();
    expect(g.historyTitle).toBe("Historial de factura del viaje");
    expect(screen.getByText(g.historyDescription)).toBeInTheDocument();
    expect(screen.getByText(g.historyEmpty)).toBeInTheDocument();
    expect(screen.queryByText(g.historyEmptyByProfile)).not.toBeInTheDocument();
    expect(screen.getAllByText(g.historyEmpty)).toHaveLength(1);
    expect(screen.queryByText(g.historyEmpty)).not.toBe(
      screen.getByText(g.historyDescription),
    );
  });

  it("empty por perfil Sin factura sin excepción", async () => {
    const user = userEvent.setup();
    renderChip(
      makeTrip({
        cfdiEmissionIntent: "sin_cfdi_efectivo",
        client: { cfdiReceptorProfile: "comercial_only" } as Trip["client"],
        settlementException: null,
      }),
    );
    await user.click(screen.getByRole("button", { name: g.history }));
    expect(screen.getByText(g.historyEmptyByProfile)).toBeInTheDocument();
    expect(screen.queryByText(g.historyEmpty)).not.toBeInTheDocument();
    expect(screen.getByText(g.historyDescription)).toBeInTheDocument();
  });

  it("con solicitud: estado · motivo · registrada · solicitante · link Aprobaciones", async () => {
    const user = userEvent.setup();
    const exception = makeOpenRequest();
    renderChip(
      makeTrip({
        cfdiEmissionIntent: "emitir_cfdi",
        settlementException: exception,
      }),
      {
        canOpenSinCfdi: false,
        changeKind: "request",
        canRegularize: false,
        regularizeCashLocked: false,
        openRequest: exception,
        canApprove: false,
        canCancel: false,
        approvalsHref: "/finance/approvals?tab=sin_cfdi",
      },
    );
    await user.click(screen.getByRole("button", { name: g.history }));

    const sheet = screen.getByRole("dialog");
    expect(sheet).toHaveTextContent(g.status.in_progress);
    expect(sheet).toHaveTextContent(exception.reason);
    expect(sheet).toHaveTextContent(g.requesterLabel);
    expect(sheet).toHaveTextContent("Ana López");
    expect(
      within(sheet).getByRole("link", { name: g.approvalsLink }),
    ).toHaveAttribute("href", "/finance/approvals?tab=sin_cfdi");
    expect(within(sheet).queryByText(g.historyEmpty)).not.toBeInTheDocument();
  });

  it("solicitante cae a fallback si requestedByName es null", async () => {
    const user = userEvent.setup();
    const exception = makeOpenRequest({
      requestedByName: null,
      status: "approved",
    });
    renderChip(
      makeTrip({
        cfdiEmissionIntent: "sin_cfdi_efectivo",
        settlementException: exception,
      }),
    );
    await user.click(screen.getByRole("button", { name: g.history }));
    expect(screen.getByText(g.requesterUnknown)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: g.approvalsLink }),
    ).not.toBeInTheDocument();
  });

  describe("W1 — openRegularizeSignal / tripId reset", () => {
    it("openRegularizeSignal>0 + canRegularize → abre dialog", () => {
      const g = cfdiEmissionIntentCopy.governance;
      render(
        <MemoryRouter>
          <TripLiquidacionChip
            trip={makeTrip({ cfdiEmissionIntent: "sin_cfdi_efectivo" })}
            governance={regularizeGovernance()}
            openRegularizeSignal={1}
          />
        </MemoryRouter>,
      );
      expect(
        screen.getByRole("heading", { name: g.dialogTitleRegularize }),
      ).toBeInTheDocument();
    });

    it("signal>0 + cambio trip.id → dialog cerrado", () => {
      const g = cfdiEmissionIntentCopy.governance;
      const { rerender } = render(
        <MemoryRouter>
          <TripLiquidacionChip
            trip={makeTrip({
              id: "trip-origen",
              cfdiEmissionIntent: "sin_cfdi_efectivo",
            })}
            governance={regularizeGovernance()}
            openRegularizeSignal={1}
          />
        </MemoryRouter>,
      );
      expect(
        screen.getByRole("heading", { name: g.dialogTitleRegularize }),
      ).toBeInTheDocument();

      rerender(
        <MemoryRouter>
          <TripLiquidacionChip
            trip={makeTrip({
              id: "trip-clon",
              cfdiEmissionIntent: "sin_cfdi_efectivo",
            })}
            governance={regularizeGovernance()}
            openRegularizeSignal={0}
          />
        </MemoryRouter>,
      );
      expect(
        screen.queryByRole("heading", { name: g.dialogTitleRegularize }),
      ).not.toBeInTheDocument();
    });

    it("signal>0 + !canRegularize → no abre", () => {
      const g = cfdiEmissionIntentCopy.governance;
      render(
        <MemoryRouter>
          <TripLiquidacionChip
            trip={makeTrip({ cfdiEmissionIntent: "sin_cfdi_efectivo" })}
            governance={{
              ...regularizeGovernance(),
              canRegularize: false,
            }}
            openRegularizeSignal={1}
          />
        </MemoryRouter>,
      );
      expect(
        screen.queryByRole("heading", { name: g.dialogTitleRegularize }),
      ).not.toBeInTheDocument();
    });
  });
});
