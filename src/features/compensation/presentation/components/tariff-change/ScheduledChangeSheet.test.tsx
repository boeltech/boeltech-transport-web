import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { ScheduledChangeSheet } from "./ScheduledChangeSheet";

const mutateReschedule = vi.fn();
const mutateCancel = vi.fn();

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

vi.mock("../../../application/hooks", () => ({
  useRescheduleAssignment: () => ({
    mutateAsync: mutateReschedule,
    isPending: false,
  }),
  useCancelScheduledAssignment: () => ({
    mutateAsync: mutateCancel,
    isPending: false,
  }),
}));

const baseProps = {
  open: true,
  employeeName: "Laura Ortiz",
  scheduled: {
    assignmentId: "asg-1",
    templateName: "Foráneo estándar",
    templateVersion: 2,
    effectiveFrom: "2026-12-16",
  },
  current: {
    templateName: "Local estándar",
    templateVersion: 3,
    effectiveFrom: "2026-08-16",
  },
  payRhythm: "biweekly" as const,
};

describe("ScheduledChangeSheet", () => {
  beforeEach(() => {
    mutateReschedule.mockReset().mockResolvedValue({});
    mutateCancel.mockReset().mockResolvedValue({});
  });

  it("mueve la fecha con C2 solo a inicio de periodo", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    const onOpenChange = vi.fn();

    renderWithTheme(
      <ScheduledChangeSheet
        {...baseProps}
        onOpenChange={onOpenChange}
        onDone={onDone}
      />,
    );

    expect(screen.getByTestId("scheduled-change-sheet")).toBeInTheDocument();
    await user.click(screen.getByTestId("scheduled-choice-next"));
    await user.click(screen.getByTestId("scheduled-save"));

    await waitFor(() => {
      expect(mutateReschedule).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "asg-1",
          effectiveFrom: "2027-01-01",
        }),
      );
    });
    expect(onDone).toHaveBeenCalled();
  });

  it("cancela con C3 (nunca DELETE)", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();

    renderWithTheme(
      <ScheduledChangeSheet
        {...baseProps}
        onOpenChange={vi.fn()}
        onDone={onDone}
      />,
    );

    await user.click(screen.getByTestId("scheduled-cancel"));
    await waitFor(() => {
      expect(mutateCancel).toHaveBeenCalledWith({ id: "asg-1" });
    });
    expect(mutateReschedule).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalled();
  });
});

function OperatorsScheduledStack() {
  const [fichaOpen, setFichaOpen] = useState(false);
  const [scheduledOpen, setScheduledOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-testid="operators-row-action-emp-l"
        onClick={() => {
          setFichaOpen(true);
          setScheduledOpen(true);
        }}
      >
        Ver cambio
      </button>
      <Sheet open={fichaOpen} onOpenChange={setFichaOpen}>
        <SheetContent
          side="right"
          data-testid="operators-ficha-sheet"
          onFocusOutside={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Ficha del operador</SheetTitle>
            <SheetDescription>Stack ficha + cambio programado</SheetDescription>
          </SheetHeader>
          <input aria-label="Campo de la ficha" />
        </SheetContent>
      </Sheet>
      <ScheduledChangeSheet
        open={scheduledOpen}
        onOpenChange={setScheduledOpen}
        employeeName="Laura Ortiz"
        scheduled={{
          assignmentId: "asg-1",
          templateName: "Foráneo estándar",
          templateVersion: 2,
          effectiveFrom: "2026-12-16",
        }}
        current={{
          templateName: "Foráneo estándar",
          templateVersion: 1,
          effectiveFrom: "2026-09-01",
        }}
        payRhythm="weekly"
      />
    </>
  );
}

describe("ScheduledChangeSheet — stack ficha+cambio programado", () => {
  it("clic en «Ver cambio» deja scheduled-change-sheet montado junto a la ficha", async () => {
    const user = userEvent.setup();
    render(<OperatorsScheduledStack />);

    await user.click(screen.getByTestId("operators-row-action-emp-l"));

    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(await screen.findByTestId("scheduled-change-sheet")).toBeInTheDocument();

    // El clic en la ficha es pointer-outside (debe poder cerrar). El bug es
    // onFocusOutside al apilar: mover el foco sin pointer.
    screen.getByLabelText("Campo de la ficha").focus();

    await waitFor(() => {
      expect(screen.getByTestId("scheduled-change-sheet")).toBeInTheDocument();
    });
    expect(screen.getByTestId("operators-ficha-sheet")).toBeInTheDocument();
  });
});
