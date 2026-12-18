import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Trip } from "@features/trips/domain";
import type { TripChangeConfirmDialogState } from "@features/trips/application/hooks/trip/useTripChange";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { TripChangeConfirmDialog } from "./TripChangeConfirmDialog";

const copy = tripChangeCopy.dialog;

function trip(): Trip {
  return {
    id: "t1",
    status: "in_progress",
    costs: { baseRate: 12_500 },
    invoicing: {
      invoiceFolio: "A-79",
      invoiceStatus: "stamped",
    },
    changePolicy: {
      invoice: {
        id: "inv-1",
        folio: "A-79",
        state: "stamped",
        stampingState: null,
      },
      types: {},
    },
    stops: [{ id: "s1" }, { id: "s2" }],
    totalDistRec: 120,
  } as Trip;
}

function dialogState(
  overrides: Partial<TripChangeConfirmDialogState> = {},
): TripChangeConfirmDialogState {
  return {
    open: true,
    kind: "rate",
    diffs: [{ label: "Tarifa", before: "$12,500.00", after: "$13,000.00" }],
    preview: null,
    previewFailed: false,
    requiresReason: false,
    reason: "",
    confirming: false,
    reasonError: null,
    ...overrides,
  };
}

function renderDialog(state: TripChangeConfirmDialogState) {
  return render(
    <TripChangeConfirmDialog
      trip={trip()}
      state={state}
      onReasonChange={vi.fn()}
      onCancel={vi.fn()}
      onConfirm={vi.fn()}
    />,
  );
}

describe("TripChangeConfirmDialog · foco inicial (M2-2 menor 11)", () => {
  it("con motivo, el foco va al campo de motivo y no a Confirmar", async () => {
    renderDialog(dialogState({ requiresReason: true }));

    const reason = await screen.findByLabelText(copy.reasonLabel);
    const confirm = screen.getByRole("button", { name: copy.confirm });

    await waitFor(() => {
      expect(reason).toHaveFocus();
    });
    expect(confirm).not.toHaveFocus();
  });

  it("sin motivo, el foco queda en Confirmar", async () => {
    renderDialog(dialogState({ requiresReason: false }));

    const confirm = await screen.findByRole("button", { name: copy.confirm });

    await waitFor(() => {
      expect(confirm).toHaveFocus();
    });
    expect(screen.queryByLabelText(copy.reasonLabel)).not.toBeInTheDocument();
  });
});
