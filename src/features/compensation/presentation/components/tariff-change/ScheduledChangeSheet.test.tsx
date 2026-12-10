import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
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
