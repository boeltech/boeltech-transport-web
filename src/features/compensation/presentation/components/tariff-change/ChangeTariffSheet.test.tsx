import { describe, expect, it, vi } from "vitest";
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

const { emptyTemplates } = vi.hoisted(() => ({
  emptyTemplates: { data: [], pagination: { total: 0 } },
}));

vi.mock("../../../application/hooks", () => ({
  useCompensationTemplates: () => ({
    data: emptyTemplates,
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
