import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { ComponentProps } from "react";
import type { DispatchDocumentItem } from "@features/invoicing";
import { FinanceDispatchPendingTable } from "./FinanceDispatchPendingTable";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const fallbackCopy = dispatchRunsCopy.workbench.receiverFallback;
const mockHasPermission = vi.fn((_module: string, _action: string) => true);

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (module: string, action: string) =>
      mockHasPermission(module, action),
  }),
}));

vi.mock("@features/invoicing/application", () => ({
  useInvoiceSendRecipients: () => ({
    data: { recipients: [{ email: "facturas@cliente.mx" }] },
    isLoading: false,
    isError: false,
  }),
  usePaymentSendRecipients: () => ({
    data: { recipients: [] },
    isLoading: false,
    isError: false,
  }),
}));

function buildDocument(
  overrides: Partial<DispatchDocumentItem> = {},
): DispatchDocumentItem {
  return {
    id: "inv-1",
    documentKind: "invoice",
    clientId: "client-a",
    clientName: "Receptor Demo",
    receiverRfc: "XAXX010101000",
    folioLabel: "A-10",
    amount: 1160,
    currency: "MXN",
    stampedAt: "2026-08-01T12:00:00.000Z",
    dispatchSentAt: null,
    groupKey: "client-a",
    relatedInvoices: [],
    howItSends: "confirm",
    billingSchemeId: null,
    billingSchemeName: null,
    nextCutAt: null,
    lastDispatchError: null,
              lastDispatch: null,
    ...overrides,
  };
}

function renderTable(
  props: Partial<ComponentProps<typeof FinanceDispatchPendingTable>> = {},
) {
  const documents = props.documents ?? [buildDocument()];
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <FinanceDispatchPendingTable
          documents={documents}
          selected={props.selected ?? {}}
          selectable={props.selectable}
          onToggle={props.onToggle ?? vi.fn()}
          onTogglePage={props.onTogglePage ?? vi.fn()}
          isLoading={props.isLoading}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FinanceDispatchPendingTable", () => {
  it("links folio and shows receptor + RFC", () => {
    renderTable();

    const folioLinks = screen.getAllByRole("link", { name: "A-10" });
    expect(folioLinks[0]).toHaveAttribute("href", "/invoices/inv-1");
    expect(screen.getAllByText("Receptor Demo").length).toBeGreaterThan(0);
    expect(screen.getAllByText("XAXX010101000").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Lo confirmas tú").length).toBeGreaterThan(0);
  });

  it("preserves the envíos queue in location.state.from", async () => {
    const user = userEvent.setup();
    function InvoiceProbe() {
      const location = useLocation();
      return <div>{JSON.stringify(location.state)}</div>;
    }

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/finance/dispatch?tab=pending"]}>
          <Routes>
            <Route
              path="/finance/dispatch"
              element={
                <FinanceDispatchPendingTable
                  documents={[buildDocument()]}
                  selected={{}}
                  onToggle={vi.fn()}
                  onTogglePage={vi.fn()}
                />
              }
            />
            <Route path="/invoices/:id" element={<InvoiceProbe />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(screen.getAllByRole("link", { name: "A-10" })[0]);
    expect(
      screen.getByText(
        JSON.stringify({ from: "/finance/dispatch?tab=pending" }),
      ),
    ).toBeInTheDocument();
  });

  it("allows selecting documents from different clients", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    renderTable({
      documents: [
        buildDocument(),
        buildDocument({
          id: "inv-2",
          folioLabel: "A-11",
          clientId: "client-b",
          clientName: "Cliente B",
          receiverRfc: "XEXX010101000",
          groupKey: "client-b",
        }),
      ],
      selected: { "invoice:inv-1": true },
      onToggle,
    });

    const second = screen.getAllByRole("checkbox", {
      name: "Seleccionar A-11",
    })[0]!;
    expect(second).toBeEnabled();
    await user.click(second);
    expect(onToggle).toHaveBeenCalledWith(
      expect.objectContaining({ id: "inv-2", clientId: "client-b" }),
      true,
    );
  });

  it("shows short seudofolio for REP rows without related", () => {
    renderTable({
      documents: [
        buildDocument({
          id: "pay-1",
          documentKind: "rep",
          folioLabel: "REP-abcdef12",
        }),
      ],
    });

    expect(screen.getAllByText("REP-abcdef12").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "A-71" })).not.toBeInTheDocument();
  });

  it("links related income folios for REP (cap 2 +N)", () => {
    renderTable({
      documents: [
        buildDocument({
          id: "pay-1",
          documentKind: "rep",
          folioLabel: "REP-abcdef12",
          relatedInvoices: [
            { id: "inv-a", folioLabel: "A-71" },
            { id: "inv-b", folioLabel: "B-2" },
            { id: "inv-c", folioLabel: "C-3" },
          ],
        }),
      ],
    });

    expect(screen.getAllByText(/REP-abcdef12/).length).toBeGreaterThan(0);
    const linkA = screen.getAllByRole("link", { name: "A-71" })[0];
    const linkB = screen.getAllByRole("link", { name: "B-2" })[0];
    expect(linkA).toHaveAttribute("href", "/invoices/inv-a");
    expect(linkB).toHaveAttribute("href", "/invoices/inv-b");
    expect(screen.queryByRole("link", { name: "C-3" })).not.toBeInTheDocument();
    expect(screen.getAllByText(/\+1/).length).toBeGreaterThan(0);
  });

  it("hides checkboxes when selectable is false", () => {
    renderTable({ selectable: false });

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  describe("cliente de envío (R1 = A)", () => {
    const cvaNotice = fallbackCopy.notice("INMOBILIARIA CVA");

    it("split_leg: cliente de la pierna + su RFC, sin aviso", () => {
      renderTable({
        documents: [
          buildDocument({
            clientName: "Pierna SA",
            receiverRfc: "PIE010101AAA",
            shippingClientSource: "split_leg",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(screen.getAllByText("Pierna SA").length).toBeGreaterThan(0);
      expect(screen.getAllByText("PIE010101AAA").length).toBeGreaterThan(0);
      expect(screen.queryByText(cvaNotice)).not.toBeInTheDocument();
    });

    it("receiver (CA1/CA4): LUCES & OBRAS con su RFC, sin el cliente del viaje", () => {
      renderTable({
        documents: [
          buildDocument({
            clientId: "client-lyo",
            groupKey: "client-lyo",
            clientName: "LUCES & OBRAS",
            receiverRfc: "L&O950913MSA",
            shippingClientSource: "receiver",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(screen.getAllByText("LUCES & OBRAS").length).toBeGreaterThan(0);
      expect(screen.getAllByText("L&O950913MSA").length).toBeGreaterThan(0);
      expect(screen.queryByText("INMOBILIARIA CVA")).not.toBeInTheDocument();
      expect(screen.queryByText(cvaNotice)).not.toBeInTheDocument();
    });

    it("trip_fallback (CA2): título del receptor, aviso ámbar y Agregar como cliente", () => {
      renderTable({
        documents: [
          buildDocument({
            clientId: "client-cva",
            groupKey: "fallback:client-cva:NOP010101AAA",
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "NOP010101AAA",
            receiverName: "NO PADRON SA",
            shippingClientSource: "trip_fallback",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(screen.getAllByText("NO PADRON SA").length).toBeGreaterThan(0);
      expect(screen.getAllByText("NOP010101AAA").length).toBeGreaterThan(0);
      const notices = screen.getAllByTestId("dispatch-receiver-fallback-notice");
      expect(notices).toHaveLength(1);
      expect(notices[0]).toHaveTextContent(cvaNotice);
      const add = screen.getByRole("link", {
        name: fallbackCopy.addAsClientAria("NOP010101AAA"),
      });
      // P10: solo el id de la factura viaja en la URL (nunca RFC ni razón social).
      expect(add).toHaveAttribute("href", "/clients/new?fromInvoice=inv-1");
      expect(add.getAttribute("href")).not.toContain("NOP010101AAA");
      expect(add.getAttribute("href")).not.toContain("PADRON");
      expect(add).toHaveAttribute("target", "_blank");
      // H-4 (WCAG 2.5.3): el nombre accesible empieza con el texto visible.
      expect(add).toHaveTextContent(fallbackCopy.addAsClient);
      expect(add).toHaveAccessibleName(
        expect.stringMatching(new RegExp(`^${fallbackCopy.addAsClient}`)),
      );
    });

    it("trip_fallback sin permiso de alta: aviso sin acción", () => {
      mockHasPermission.mockImplementation(
        (module: string, action: string) =>
          !(module === "clients" && action === "create"),
      );
      renderTable({
        documents: [
          buildDocument({
            groupKey: "fallback:client-cva:NOP010101AAA",
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "NOP010101AAA",
            shippingClientSource: "trip_fallback",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(
        screen.getByTestId("dispatch-receiver-fallback-notice"),
      ).toHaveTextContent(cvaNotice);
      expect(
        screen.queryByRole("link", { name: /Agregar como cliente/ }),
      ).not.toBeInTheDocument();
      mockHasPermission.mockImplementation(() => true);
    });

    it("RFC genérico (CA3): grupo del cliente del viaje sin aviso", () => {
      renderTable({
        documents: [
          buildDocument({
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "XAXX010101000",
            shippingClientSource: "trip_fallback",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(screen.getAllByText("INMOBILIARIA CVA").length).toBeGreaterThan(0);
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
    });

    it("H-1: mismo cliente con RFC propio y XAXX en grupo fallback: → dos grupos, ninguno con aviso", () => {
      renderTable({
        documents: [
          buildDocument({
            id: "inv-own",
            folioLabel: "A-30",
            clientId: "client-cva",
            groupKey: "client-cva",
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "ICV010101AAA",
            shippingClientSource: "receiver",
            tripClientName: "INMOBILIARIA CVA",
          }),
          buildDocument({
            id: "inv-generic",
            folioLabel: "A-31",
            clientId: "client-cva",
            groupKey: "fallback:client-cva:XAXX010101000",
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "XAXX010101000",
            receiverName: "PUBLICO EN GENERAL",
            shippingClientSource: "trip_fallback",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(
        screen.getAllByRole("checkbox", {
          name: "Seleccionar documentos de INMOBILIARIA CVA",
        }),
      ).toHaveLength(2);
      expect(screen.getAllByText("ICV010101AAA").length).toBeGreaterThan(0);
      // P7: el grupo fallback: genérico lleva la etiqueta, no el RFC suelto.
      expect(
        screen.getByText("Público en general (XAXX010101000)"),
      ).toBeInTheDocument();
      expect(screen.queryByText("XAXX010101000")).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /Agregar como cliente/ }),
      ).not.toBeInTheDocument();
    });

    it("respuesta previa sin shippingClientSource: como hasta hoy, sin aviso", () => {
      renderTable({
        documents: [
          buildDocument({
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "L&O950913MSA",
          }),
        ],
      });
      expect(screen.getAllByText("INMOBILIARIA CVA").length).toBeGreaterThan(0);
      expect(screen.getAllByText("L&O950913MSA").length).toBeGreaterThan(0);
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
    });
  });

  describe("títulos y avisos del receptor (P7, P8, P10, P12)", () => {
    const splitCopy = dispatchRunsCopy.workbench.splitLegReceiver;

    it("P7: grupo XAXX fallback: «CVA · Público en general (…)», sin aviso ni enlace", () => {
      renderTable({
        documents: [
          buildDocument({
            clientId: "client-cva",
            groupKey: "fallback:client-cva:XAXX010101000",
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "XAXX010101000",
            shippingClientSource: "trip_fallback",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(screen.getAllByText("INMOBILIARIA CVA").length).toBeGreaterThan(0);
      expect(
        screen.getByText("Público en general (XAXX010101000)"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("dispatch-split-leg-receiver-notice"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /Agregar como cliente/ }),
      ).not.toBeInTheDocument();
    });

    it("P8: pierna con otro RFC → título del receptor, aviso de la pierna, sin enlace", () => {
      renderTable({
        documents: [
          buildDocument({
            clientId: "client-leg",
            groupKey: "fallback:client-leg:ABC010101AB2",
            clientName: "PIERNA SA",
            receiverRfc: "ABC010101AB2",
            receiverName: "ABC SERVICIOS SA",
            shippingClientSource: "split_leg",
            tripClientName: "INMOBILIARIA CVA",
          }),
        ],
      });
      expect(screen.getAllByText("ABC SERVICIOS SA").length).toBeGreaterThan(0);
      expect(screen.getAllByText("ABC010101AB2").length).toBeGreaterThan(0);
      expect(
        screen.getByTestId("dispatch-split-leg-receiver-notice"),
      ).toHaveTextContent(
        "Esta factura está a nombre de otro RFC. El correo irá a los contactos de PIERNA SA, el cliente de esta parte del viaje.",
      );
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /Agregar como cliente/ }),
      ).not.toBeInTheDocument();
    });

    it("P8 sin nombre de pierna → noticeWithoutClient", () => {
      renderTable({
        documents: [
          buildDocument({
            groupKey: "fallback:client-leg:ABC010101AB2",
            clientName: null,
            receiverRfc: "ABC010101AB2",
            shippingClientSource: "split_leg",
          }),
        ],
      });
      expect(
        screen.getByTestId("dispatch-split-leg-receiver-notice"),
      ).toHaveTextContent(splitCopy.noticeWithoutClient);
    });

    it("P12: sin nombre del cliente del viaje → «…del cliente del viaje.» (sin «de el»)", () => {
      renderTable({
        documents: [
          buildDocument({
            groupKey: "fallback:client-cva:NOP010101AAA",
            clientName: null,
            receiverRfc: "NOP010101AAA",
            shippingClientSource: "trip_fallback",
            tripClientName: null,
          }),
        ],
      });
      const notice = screen.getByTestId("dispatch-receiver-fallback-notice");
      expect(notice).toHaveTextContent(fallbackCopy.noticeWithoutClient);
      expect(notice).not.toHaveTextContent("de el");
    });

    it("P10: grupo solo REP → enlace con la factura ligada del REP", () => {
      renderTable({
        documents: [
          buildDocument({
            id: "pay-1",
            documentKind: "rep",
            folioLabel: "REP-1",
            groupKey: "fallback:client-cva:NOP010101AAA",
            clientName: "INMOBILIARIA CVA",
            receiverRfc: "NOP010101AAA",
            shippingClientSource: "trip_fallback",
            tripClientName: "INMOBILIARIA CVA",
            relatedInvoices: [{ id: "inv-rel", folioLabel: "A-7" }],
          }),
        ],
      });
      expect(
        screen.getByRole("link", {
          name: fallbackCopy.addAsClientAria("NOP010101AAA"),
        }),
      ).toHaveAttribute("href", "/clients/new?fromInvoice=inv-rel");
    });
  });
});
