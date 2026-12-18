import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { ComponentProps } from "react";
import type { DispatchDocumentItem } from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { FinanceDispatchSentTable } from "./FinanceDispatchSentTable";

const copy = dispatchRunsCopy.workbench.sent;

function buildDocument(
  overrides: Partial<DispatchDocumentItem> = {},
): DispatchDocumentItem {
  return {
    documentKind: "invoice",
    id: "inv-1",
    clientId: "client-a",
    clientName: "Receptor Demo",
    receiverRfc: "AAA010101AAA",
    folioLabel: "A-10",
    amount: 1160,
    currency: "MXN",
    stampedAt: "2026-08-01T12:00:00.000Z",
    dispatchSentAt: "2026-08-02T09:15:00.000Z",
    groupKey: "client-a",
    relatedInvoices: [],
    howItSends: "confirm",
    billingSchemeId: null,
    billingSchemeName: null,
    nextCutAt: null,
    lastDispatchError: null,
    lastDispatch: {
      recipients: ["cxp@demo.mx", "tesoreria@demo.mx"],
      failedRecipients: [],
      origin: "period_run",
      actorName: null,
      result: "sent",
      errorMessage: null,
    },
    ...overrides,
  };
}

function renderTable(
  props: Partial<ComponentProps<typeof FinanceDispatchSentTable>> = {},
) {
  const documents = props.documents ?? [buildDocument()];
  return render(
    <MemoryRouter>
      <FinanceDispatchSentTable
        documents={documents}
        selected={props.selected ?? {}}
        selectable={props.selectable ?? true}
        onToggle={props.onToggle ?? vi.fn()}
        onTogglePage={props.onTogglePage ?? vi.fn()}
        onResend={props.onResend ?? vi.fn()}
        isLoading={props.isLoading}
      />
    </MemoryRouter>,
  );
}

describe("FinanceDispatchSentTable", () => {
  it("shows A quién · Cómo salió · Resultado (A1-17)", () => {
    renderTable();

    expect(screen.getAllByRole("link", { name: "A-10" })[0]).toHaveAttribute(
      "href",
      "/invoices/inv-1",
    );
    expect(screen.getByText(copy.recipientsMore("cxp@demo.mx", 1))).toBeInTheDocument();
    expect(screen.getByText(copy.howPeriodAuto)).toBeInTheDocument();
    expect(
      screen.getAllByText(copy.resultSent).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: copy.actions.resend }),
    ).toBeInTheDocument();

    const documentCell = screen
      .getByRole("link", { name: "A-10" })
      .closest("td");
    expect(documentCell?.className).toContain("py-2");
  });

  it("R-1: el folio baja de renglón y trae el texto completo en el título (sin recortes silenciosos)", () => {
    renderTable({
      documents: [
        buildDocument({
          id: "pay-1",
          documentKind: "rep",
          folioLabel: "REP-12",
          repSerieFolio: "REP-12",
          relatedInvoices: [
            { id: "inv-13", folioLabel: "A-13" },
            { id: "inv-11", folioLabel: "A-11" },
            { id: "inv-9", folioLabel: "A-9" },
          ],
        }),
      ],
    });

    const label = screen.getByText("REP-12", { exact: false }).closest("[title]");
    expect(label).not.toBeNull();
    expect(label).toHaveAttribute("title", expect.stringContaining("A-13, A-11"));
    expect(label).toHaveClass("whitespace-normal");
    expect(screen.getByRole("link", { name: "A-13" })).toBeInTheDocument();
  });

  it("shows partial bounce result", () => {
    renderTable({
      documents: [
        buildDocument({
          lastDispatch: {
            recipients: ["a@x.com", "b@x.com"],
            failedRecipients: ["b@x.com"],
            origin: "pending_tab",
            actorName: "Rosa",
            result: "partial",
            errorMessage: null,
          },
        }),
      ],
    });

    expect(screen.getByText(copy.resultPartial("b@x.com"))).toBeInTheDocument();
    expect(screen.getByText(copy.howFromPending("Rosa"))).toBeInTheDocument();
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
          clientName: "Otro",
          receiverRfc: "XEXX010101000",
          groupKey: "client-b",
        }),
      ],
      onToggle,
    });

    await user.click(
      screen.getAllByRole("checkbox", { name: "Seleccionar A-10" })[0]!,
    );
    await user.click(
      screen.getAllByRole("checkbox", { name: "Seleccionar A-11" })[0]!,
    );

    expect(onToggle).toHaveBeenCalledTimes(2);
  });
});
