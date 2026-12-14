import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { formatTime24h } from "@shared/utils/dateUtils";
import { OpsSaasCfdiSheet } from "./OpsSaasCfdiSheet";
import "./opsTokens.css";

const ATTEMPT_A = "2026-12-14T16:10:00.000Z";
const ATTEMPT_B = "2026-12-14T22:45:33.000Z";

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      platformRole: "platform_owner",
      scope: "platform",
      email: "o@t.com",
      firstName: "O",
      lastName: "T",
    },
  }),
}));

vi.mock("../../application/hooks/usePlatformSaasCfdi", () => ({
  usePlatformInvoiceCfdis: () => ({
    data: {
      invoiceId: "inv-1",
      tenantId: "t-1",
      cfdis: [
        {
          id: "cfdi-1",
          kind: "I",
          status: "rejected",
          statusView: "in_review",
          series: "SAAS",
          folio: 42,
          uuid: null,
          paymentMethodSat: "PUE",
          paymentFormSat: "03",
          relatedCfdiId: null,
          relationType: null,
          stampedAt: null,
          hasXml: false,
          hasPdf: false,
          receiverSnapshot: null,
          lastError: {
            kind: "stamp",
            code: "401",
            message: "Stamp error [401]",
          },
          attempts: [
            {
              id: "att-1",
              attemptedAt: ATTEMPT_A,
              outcome: "rejected",
              errorKind: "stamp",
              satCode: null,
              pacCode: "401",
              message: "Stamp error [401]",
            },
            {
              id: "att-2",
              attemptedAt: ATTEMPT_B,
              outcome: "rejected",
              errorKind: "stamp",
              satCode: null,
              pacCode: "401",
              message: "Stamp error [401] nuevamente",
            },
          ],
          createdAt: ATTEMPT_A,
          updatedAt: ATTEMPT_B,
        },
      ],
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useRetryPlatformSaasCfdi: () => ({ mutate: vi.fn(), isPending: false }),
  useRequeuePlatformSaasCfdiAfterOps: () => ({ mutate: vi.fn(), isPending: false }),
  useResendPlatformSaasCfdi: () => ({ mutate: vi.fn(), isPending: false }),
  useRequestPlatformFiscalReceiver: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe("OpsSaasCfdiSheet · Historial", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("muestra fecha y hora CDMX (HH:mm:ss + zona) debajo en cada intento", () => {
    render(
      <div className="platform-ops">
        <OpsSaasCfdiSheet
          tenantId="t-1"
          invoiceId="inv-1"
          accountId={null}
          folio="SAAS-2612-0042"
          open
          onOpenChange={vi.fn()}
        />
      </div>,
    );

    expect(screen.getByText("Historial")).toBeInTheDocument();

    const first = screen.getByTestId("ops-saas-cfdi-attempt-at-att-1");
    expect(first).toHaveTextContent(formatCollectionsDate(ATTEMPT_A));
    expect(first).toHaveTextContent(formatTime24h(ATTEMPT_A, { withZone: true }));

    const second = screen.getByTestId("ops-saas-cfdi-attempt-at-att-2");
    expect(second).toHaveTextContent(formatCollectionsDate(ATTEMPT_B));
    expect(second).toHaveTextContent(formatTime24h(ATTEMPT_B, { withZone: true }));

    // Misma fecha civil; horas distintas para distinguir el intento en curso.
    expect(formatCollectionsDate(ATTEMPT_A)).toBe(formatCollectionsDate(ATTEMPT_B));
    expect(formatTime24h(ATTEMPT_A)).not.toBe(formatTime24h(ATTEMPT_B));
  });
});
