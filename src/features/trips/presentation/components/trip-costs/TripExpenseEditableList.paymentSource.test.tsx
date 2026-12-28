import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  TripExpenseEditableList,
  type TripExpenseListItem,
} from "./TripExpenseEditableList";

vi.mock("@features/approvals", async () => ({
  ...(await import("@features/approvals/testing/selfApprovalTestModule")),
}));

function makeItem(overrides: Partial<TripExpenseListItem>): TripExpenseListItem {
  return {
    id: "exp-1",
    category: "tolls",
    description: "Casetas MTY–SLP",
    amount: 400,
    status: "approved",
    ...overrides,
  };
}

function renderList(items: TripExpenseListItem[]) {
  return render(
    <TripExpenseEditableList
      items={items}
      emptyTitle="Sin gastos"
      emptyDescription="—"
      showDetailMeta
    />,
  );
}

describe("TripExpenseEditableList — importe y fecha", () => {
  it.each(["driver", "company", "advance"] as const)(
    "%s: el importe va sin signo en la fila y en el total",
    (paymentSource) => {
      render(
        <TripExpenseEditableList
          items={[makeItem({ paymentSource, amount: 1500.25 })]}
          emptyTitle="Sin gastos"
          emptyDescription="—"
          footerLabel="Ruta y unidad"
          footerTotal={1500.25}
        />,
      );
      expect(screen.getAllByText("$1,500.25")).toHaveLength(2);
      expect(screen.queryByText(/[−-]\s*\$/)).not.toBeInTheDocument();
    },
  );

  const dated = makeItem({
    expenseDate: new Date("2026-12-28T19:11:00.000Z"),
    paymentSource: "driver",
  });

  it("desde 1440 px: fecha en dos renglones y quién fondeó, en su columna", () => {
    const narrow = window.matchMedia;
    window.matchMedia = (query) => ({ ...narrow(query), matches: true });
    try {
      renderList([dated]);
    } finally {
      window.matchMedia = narrow;
    }
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Concepto",
      "Fecha",
      "Quién fondeó",
      "Estado",
      "Importe",
      "",
    ]);
    expect(screen.getByText("28 dic 2026")).toBeInTheDocument();
    expect(screen.getByText("13:11")).toBeInTheDocument();
  });

  it("en menos de 1440 px: fecha y quién fondeó bajan al concepto", () => {
    renderList([dated]);
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Concepto, fecha y quién fondeó",
      "Estado",
      "Importe",
      "",
    ]);
    const concept = screen.getByText("Casetas MTY–SLP").closest("td");
    expect(concept).toHaveTextContent("28 dic 2026, 13:11");
    expect(concept).toHaveTextContent("Pagó el operador · Reembolso en su pago");
  });

  it("el alta conserva sus columnas y sus iconos a la vista", () => {
    render(
      <TripExpenseEditableList
        items={[dated]}
        emptyTitle="Sin gastos"
        emptyDescription="—"
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Fecha" })).toBeInTheDocument();
  });
});

describe("TripExpenseEditableList — badge «Quién pagó»", () => {
  it("company: muestra badge «Empresa»", () => {
    renderList([makeItem({ paymentSource: "company" })]);
    expect(screen.getByText("Empresa")).toBeInTheDocument();
    expect(screen.queryByText("Con anticipo")).not.toBeInTheDocument();
  });

  it("advance: muestra badge «Con anticipo»", () => {
    renderList([makeItem({ paymentSource: "advance" })]);
    expect(screen.getByText("Con anticipo")).toBeInTheDocument();
    expect(screen.queryByText("Empresa")).not.toBeInTheDocument();
  });

  it("driver: sin badge adicional", () => {
    renderList([makeItem({ paymentSource: "driver" })]);
    expect(screen.queryByText("Empresa")).not.toBeInTheDocument();
    expect(screen.queryByText("Con anticipo")).not.toBeInTheDocument();
  });

  it("muestra el badge Regreso vacío por la marca, no por la descripción", () => {
    render(
      <TripExpenseEditableList
        items={[
          makeItem({
            category: "fuel",
            description: "Carga de diésel",
            isEmptyReturn: true,
          }),
        ]}
        emptyTitle="Sin gastos"
        emptyDescription="—"
        onRemove={() => undefined}
      />,
    );
    expect(screen.getByText("Regreso vacío")).toBeInTheDocument();
    expect(
      screen.getByText(/elimine este concepto antes de aprobarlo/i),
    ).toBeInTheDocument();
  });

  it("no muestra el badge si la descripción menciona el regreso pero no hay marca", () => {
    renderList([
      makeItem({
        category: "fuel",
        description: "Diésel del regreso vacío",
        isEmptyReturn: false,
      }),
    ]);
    expect(screen.queryByText("Regreso vacío")).not.toBeInTheDocument();
  });

  it("sin paymentSource (legacy): sin badge adicional", () => {
    renderList([makeItem({})]);
    expect(screen.queryByText("Empresa")).not.toBeInTheDocument();
    expect(screen.queryByText("Con anticipo")).not.toBeInTheDocument();
  });
});
