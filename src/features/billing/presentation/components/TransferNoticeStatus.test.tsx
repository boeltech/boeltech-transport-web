import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatDate } from "@shared/utils/dateUtils";
import type { TransferNoticeView } from "../utils/transferNotice";
import { TransferNoticeStatus } from "./TransferNoticeStatus";

function view(
  notice: Partial<TransferNoticeView["notice"]> = {},
): TransferNoticeView {
  return {
    title: "Transferencia en revisión",
    paragraphs: ["No transfieras de nuevo."],
    notice: {
      id: "n-1",
      status: "in_review",
      totalCents: 518056,
      paidOn: "2026-12-09",
      trackingKey: "2026120940014BMOV000041234567",
      fileName: "comprobante.pdf",
      reportedByName: "Rosa Alcántara",
      reportedAt: "2026-12-10T16:00:00.000Z",
      ...notice,
    },
  };
}

describe("TransferNoticeStatus", () => {
  it("dice qué se avisó y quién; el archivo es solo texto", () => {
    render(<TransferNoticeStatus views={[view()]} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Transferencia en revisión",
    );
    expect(screen.getByText("$5,180.56")).toBeInTheDocument();
    expect(screen.getByText(formatDate("2026-12-09"))).toBeInTheDocument();
    expect(
      screen.getByText("2026120940014BMOV000041234567"),
    ).toBeInTheDocument();
    expect(screen.getByText("comprobante.pdf")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/^Rosa Alcántara, /)).toBeInTheDocument();
  });

  it("omite la clave y el archivo que no llegaron", () => {
    render(
      <TransferNoticeStatus
        views={[view({ trackingKey: null, fileName: null })]}
      />,
    );
    expect(screen.queryByText("Clave")).not.toBeInTheDocument();
    expect(screen.queryByText("Archivo")).not.toBeInTheDocument();
    expect(screen.getByText("Monto")).toBeInTheDocument();
  });

  it("«Corregir aviso» solo aparece si alguien lo atiende", async () => {
    const onCorrect = vi.fn();
    const { rerender } = render(<TransferNoticeStatus views={[view()]} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    rerender(<TransferNoticeStatus views={[view()]} onCorrect={onCorrect} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Corregir aviso" }),
    );
    expect(onCorrect).toHaveBeenCalledWith("n-1");
  });
});
