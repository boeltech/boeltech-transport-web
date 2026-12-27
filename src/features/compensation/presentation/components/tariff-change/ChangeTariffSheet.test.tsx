import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { ChangeTariffSheet } from "./ChangeTariffSheet";

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQueries: () => [],
  };
});

vi.mock("../../../infrastructure/compensationApi", () => ({
  compensationApi: {
    previewBatchAssignments: vi.fn(),
  },
}));

vi.mock("./TariffTimelineBar", () => ({
  TariffTimelineBar: () => null,
}));

const { emptyTemplates, templatesQueryMock } = vi.hoisted(() => {
  const emptyTemplates = { data: [] as unknown[], pagination: { total: 0 } };
  return {
    emptyTemplates,
    templatesQueryMock: vi.fn((_params?: Record<string, unknown>) => emptyTemplates),
  };
});

vi.mock("../../../application/hooks", () => ({
  useCompensationTemplates: (params?: Record<string, unknown>) => ({
    data: templatesQueryMock(params),
    isLoading: false,
    isError: false,
  }),
  useBatchAssignmentPreview: () => ({
    data: undefined,
    isFetching: false,
    isSuccess: false,
  }),
  useBatchCreateTemplateAssignments: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useCancelScheduledAssignment: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

/**
 * El test de OperatorPaymentsOperatorsPage mockea ChangeTariffSheet y no puede
 * montar el Sheet real (el barrel de compensation agota el heap de jsdom).
 * Este harness replica el stack de handleRowAction: CTA de fila → ficha + tarifa.
 */
function OperatorsTariffStack() {
  const [fichaOpen, setFichaOpen] = useState(false);
  const [tariffOpen, setTariffOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-testid="operators-row-action-emp-j"
        onClick={() => {
          setFichaOpen(true);
          setTariffOpen(true);
        }}
      >
        Cambiar tarifa
      </button>
      <Sheet open={fichaOpen} onOpenChange={setFichaOpen}>
        <SheetContent
          side="right"
          data-testid="operators-ficha-sheet"
          onFocusOutside={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Ficha del operador</SheetTitle>
            <SheetDescription>Stack ficha + Cambiar tarifa</SheetDescription>
          </SheetHeader>
          <input aria-label="Campo de la ficha" />
        </SheetContent>
      </Sheet>
      <ChangeTariffSheet
        open={tariffOpen}
        onOpenChange={setTariffOpen}
        operators={[{ employeeId: "emp-j", fullName: "Juan Pérez Ramírez" }]}
        mode="change"
      />
    </>
  );
}

function renderStack() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <OperatorsTariffStack />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ChangeTariffSheet — stack ficha+tarifa", () => {
  it("clic en «Cambiar tarifa» deja change-tariff-sheet montado junto a la ficha", async () => {
    const user = userEvent.setup();
    renderStack();

    await user.click(screen.getByTestId("operators-row-action-emp-j"));

    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(await screen.findByTestId("change-tariff-sheet")).toBeInTheDocument();

    // El clic en la ficha es pointer-outside (debe poder cerrar). El bug es
    // onFocusOutside al apilar: mover el foco sin pointer.
    screen.getByLabelText("Campo de la ficha").focus();

    await waitFor(() => {
      expect(screen.getByTestId("change-tariff-sheet")).toBeInTheDocument();
    });
    expect(screen.getByTestId("operators-ficha-sheet")).toBeInTheDocument();
  });

  it("Cancelar sigue cerrando el sheet de tarifa", async () => {
    const user = userEvent.setup();
    renderStack();

    await user.click(screen.getByTestId("operators-row-action-emp-j"));
    expect(await screen.findByTestId("change-tariff-sheet")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => {
      expect(screen.queryByTestId("change-tariff-sheet")).not.toBeInTheDocument();
    });
  });
});

describe("ChangeTariffSheet — tarifas que se pueden elegir", () => {
  const template = (id: string, name: string, activeAssignmentsCount: number) => ({
    id,
    name,
    version: 1,
    status: "active",
    inactiveReason: null,
    activeAssignmentsCount,
  });
  const inUse = template("t-mecapa", "Foráneo-mecapa", 5);
  const unused = template("t-estandar", "Foráneo estandar", 0);
  const unusedToo = template("t-torres", "Tarifa Transportes Torres", 0);
  const inUseList = { data: [inUse], pagination: { total: 1 } };
  const activeList = { data: [unused, inUse, unusedToo], pagination: { total: 3 } };

  // Igual que el API: «En uso» (`scope=current`) solo trae las que tienen operadores.
  beforeEach(() => {
    templatesQueryMock.mockImplementation((params) => {
      if (params?.scope === "current") return inUseList;
      if (params?.status === "active") return activeList;
      return emptyTemplates;
    });
  });

  function renderSheet(
    operators: { employeeId: string; fullName: string; currentTemplateId?: string | null }[],
    props: { mode?: "assign" | "change"; initialTemplateId?: string } = {},
  ) {
    return render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter>
          <ChangeTariffSheet open onOpenChange={() => {}} operators={operators} {...props} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  const optionIds = () =>
    screen
      .getAllByTestId("change-tariff-template-option")
      .map((option) => option.getAttribute("data-template-id"));

  it("ofrece las activas sin operadores y marca la actual desde que se abre", () => {
    renderSheet([{ employeeId: "e1", fullName: "Fernando", currentTemplateId: "t-mecapa" }]);

    expect(optionIds()).toEqual(["t-estandar", "t-torres"]);
    expect(screen.getByTestId("change-tariff-template-current")).toHaveTextContent(
      "Es la que ya tiene.",
    );
  });

  it("preselecciona una tarifa recién creada al asignarla desde su ficha", () => {
    renderSheet([{ employeeId: "e1", fullName: "Fernando" }], {
      mode: "assign",
      initialTemplateId: "t-estandar",
    });

    expect(screen.getByRole("option", { selected: true })).toHaveAttribute(
      "data-template-id",
      "t-estandar",
    );
  });

  it("a varios: quita la tarifa actual solo si todos la comparten", () => {
    const values = () =>
      Array.from(screen.getByTestId<HTMLSelectElement>("change-tariff-template").options)
        .map((option) => option.value)
        .filter(Boolean);

    const shared = renderSheet([
      { employeeId: "e1", fullName: "A", currentTemplateId: "t-mecapa" },
      { employeeId: "e2", fullName: "B", currentTemplateId: "t-mecapa" },
    ]);
    expect(values()).toEqual(["t-estandar", "t-torres"]);
    shared.unmount();

    renderSheet([
      { employeeId: "e1", fullName: "A", currentTemplateId: "t-mecapa" },
      { employeeId: "e2", fullName: "B", currentTemplateId: "t-torres" },
    ]);
    expect(values()).toEqual(["t-estandar", "t-mecapa", "t-torres"]);
  });
});
