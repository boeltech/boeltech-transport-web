import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as baseRender, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatDate } from "@shared/utils/dateUtils";
import type { TransferNoticeView } from "../utils/transferNotice";
import { TransferNoticeStatus } from "./TransferNoticeStatus";

const mockDownload = vi.fn();
const mockToastError = vi.fn();

vi.mock("../../infrastructure/billingApi", () => ({
  billingApi: {
    downloadTransferReceipt: (id: string) => mockDownload(id),
  },
}));

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ error: mockToastError }),
}));

const render = (ui: React.ReactElement) =>
  baseRender(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    ),
  });

function view(
  notice: Partial<TransferNoticeView["notice"]> = {},
): TransferNoticeView {
  return {
    title: "Transferencia en revisión",
    paragraphs: [{ before: "No transfieras de nuevo." }],
    notice: {
      id: "n-1",
      status: "in_review",
      totalCents: 518056,
      paidOn: "2026-12-09",
      trackingKey: "2026120940014BMOV000041234567",
      fileName: "comprobante.pdf",
      version: 1,
      items: [],
      fileSize: 188416,
      responseMessage: null,
      receivedAmountCents: null,
      cardWillResume: false,
      reportedByName: "Rosa Alcántara",
      reportedAt: "2026-12-10T16:00:00.000Z",
      ...notice,
    },
  };
}

describe("TransferNoticeStatus", () => {
  it("dice qué se avisó y quién", () => {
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
    expect(
      screen.queryByRole("button", { name: "Corregir aviso" }),
    ).not.toBeInTheDocument();
    rerender(<TransferNoticeStatus views={[view()]} onCorrect={onCorrect} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Corregir aviso" }),
    );
    expect(onCorrect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "n-1", version: 1 }),
    );
  });

  it("el nombre del archivo lo descarga; si falla, lo dice", async () => {
    mockDownload.mockResolvedValueOnce(undefined).mockRejectedValueOnce(
      new Error("x"),
    );
    render(<TransferNoticeStatus views={[view()]} />);
    const file = screen.getByRole("button", { name: "comprobante.pdf" });
    await userEvent.click(file);
    expect(mockDownload).toHaveBeenCalledWith("n-1");
    expect(mockToastError).not.toHaveBeenCalled();
    await userEvent.click(file);
    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith(
        "No se pudo descargar el comprobante",
      ),
    );
  });

  it("otro monto: escribir a Boeltech, y el monto es el avisado", () => {
    render(
      <TransferNoticeStatus
        views={[view({ status: "other_amount" })]}
        onCorrect={vi.fn()}
      />,
    );
    expect(screen.getByText("Monto avisado")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Escribir a Boeltech" }),
    ).toHaveAttribute("href", expect.stringMatching(/^mailto:/));
    expect(
      screen.getByRole("button", { name: "Corregir aviso" }),
    ).toBeInTheDocument();
  });
});
