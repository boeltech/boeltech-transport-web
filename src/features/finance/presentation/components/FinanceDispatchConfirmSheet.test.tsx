import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { DispatchDocumentItem } from "@features/invoicing";
import { FinanceDispatchConfirmSheet } from "./FinanceDispatchConfirmSheet";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.workbench.confirmSheet;
const fallbackCopy = dispatchRunsCopy.workbench.receiverFallback;

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));

const mockArmRefresh = vi.fn();
vi.mock("../../application/hooks/useRefreshDispatchOnReturn", () => ({
  armDispatchRefreshOnReturn: () => mockArmRefresh(),
}));

const mockSendBatch = vi.fn();
const mockToast = vi.fn();
const mockUseInvoiceSendRecipients = vi.fn();
const mockUsePaymentSendRecipients = vi.fn();

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  };
});

vi.mock("@features/invoicing/application", () => ({
  useInvoiceSendRecipients: (...args: unknown[]) =>
    mockUseInvoiceSendRecipients(...args),
  usePaymentSendRecipients: (...args: unknown[]) =>
    mockUsePaymentSendRecipients(...args),
  useSendInvoicesBatch: () => ({
    sendBatch: mockSendBatch,
    isPending: false,
    progress: null,
  }),
}));

function buildDocument(
  overrides: Partial<DispatchDocumentItem> = {},
): DispatchDocumentItem {
  return {
    id: "inv-1",
    documentKind: "invoice",
    clientId: "client-a",
    clientName: "Receptor A",
    receiverRfc: "AAA010101AAA",
    folioLabel: "A-10",
    amount: 1160,
    currency: "MXN",
    stampedAt: "2026-08-01T12:00:00.000Z",
    dispatchSentAt: null,
    groupKey: "client-a",
    relatedInvoices: [],
    howItSends: "confirm",
    billingSchemeId: null,
    billingSchemeName: null,
    nextCutAt: null,
    lastDispatchError: null,
              lastDispatch: null,
    ...overrides,
  };
}

const recipientsA = {
  clientId: "client-a",
  clientName: "Cliente A",
  recipients: [
    {
      key: "billing_email",
      kind: "billing_email" as const,
      label: "Facturación",
      email: "a@example.com",
    },
    {
      key: "contact:c1",
      kind: "contact" as const,
      contactId: "c1",
      label: "Contacto",
      email: "contacto-a@example.com",
    },
  ],
};

const recipientsB = {
  clientId: "client-b",
  clientName: "Cliente B",
  recipients: [
    {
      key: "billing_email",
      kind: "billing_email" as const,
      label: "Facturación",
      email: "b@example.com",
    },
  ],
};

function renderSheet(
  documents: DispatchDocumentItem[],
  props: Partial<ComponentProps<typeof FinanceDispatchConfirmSheet>> = {},
) {
  return render(
    <MemoryRouter>
      <FinanceDispatchConfirmSheet
        open
        onOpenChange={vi.fn()}
        documents={documents}
        {...props}
      />
    </MemoryRouter>,
  );
}

describe("FinanceDispatchConfirmSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendBatch.mockResolvedValue([]);
    mockUsePaymentSendRecipients.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    mockUseInvoiceSendRecipients.mockImplementation((invoiceId: string) => {
      if (invoiceId === "inv-1" || invoiceId === "inv-1b") {
        return {
          data: recipientsA,
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        };
      }
      if (invoiceId === "inv-2") {
        return {
          data: recipientsB,
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        };
      }
      if (invoiceId === "inv-empty") {
        return {
          data: {
            clientId: "client-empty",
            clientName: "Sin correo",
            recipients: [],
          },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        };
      }
      return {
        data: undefined,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      };
    });
  });

  it("groups selected documents by API groupKey and shows receptor label", async () => {
    const documents = [
      buildDocument({ id: "inv-1", folioLabel: "A-10", groupKey: "client-a" }),
      buildDocument({
        id: "inv-1b",
        folioLabel: "A-11",
        groupKey: "client-a",
        amount: 2000,
      }),
      buildDocument({
        id: "inv-2",
        folioLabel: "A-20",
        clientId: "client-b",
        clientName: "Receptor B",
        receiverRfc: "BBB010101BBB",
        groupKey: "client-b",
      }),
    ];

    renderSheet(documents);

    expect(screen.getByRole("heading", { name: copy.title })).toBeInTheDocument();
    expect(screen.getByText(copy.description)).toBeInTheDocument();
    expect(screen.getByText(copy.summary(3, 2))).toBeInTheDocument();
    expect(screen.getByText("Receptor A")).toBeInTheDocument();
    expect(screen.getByText("Receptor B")).toBeInTheDocument();
    expect(screen.getByText("A-10")).toBeInTheDocument();
    expect(screen.getByText("A-11")).toBeInTheDocument();
    expect(screen.getByText("A-20")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("a@example.com")).toBeInTheDocument();
      expect(screen.getByText("b@example.com")).toBeInTheDocument();
    });
  });

  it("loads payment recipients for REP-only groups", async () => {
    mockUsePaymentSendRecipients.mockReturnValue({
      data: recipientsA,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderSheet([
      buildDocument({
        id: "pay-1",
        documentKind: "rep",
        folioLabel: "REP-abcdef12",
        groupKey: "client-a",
      }),
    ]);

    expect(screen.getByText("REP-abcdef12")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockUsePaymentSendRecipients).toHaveBeenCalledWith(
        "pay-1",
        true,
      );
      expect(screen.getByText("a@example.com")).toBeInTheDocument();
    });
  });

  it("does not show ZIP threshold hint; shows link download hint (P12)", () => {
    const documents = [1, 2, 3, 4, 5].map((n) =>
      buildDocument({
        id: `inv-zip-${n}`,
        folioLabel: `A-${n}`,
        groupKey: "client-a",
      }),
    );

    mockUseInvoiceSendRecipients.mockReturnValue({
      data: recipientsA,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderSheet(documents);

    expect(screen.getByText(copy.combinedNotice.title)).toBeInTheDocument();
    expect(
      screen.getByText(copy.combinedNotice.send[0]!),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/más de 4 facturas/i),
    ).not.toBeInTheDocument();
  });

  it("shows alert+link for client without recipients and still allows confirm for others", async () => {
    const user = userEvent.setup();
    const documents = [
      buildDocument({ id: "inv-1", groupKey: "client-a" }),
      buildDocument({
        id: "inv-empty",
        folioLabel: "A-99",
        clientId: "client-empty",
        clientName: "Sin correo",
        receiverRfc: "EEE010101EEE",
        groupKey: "client-empty",
      }),
    ];

    renderSheet(documents);

    await waitFor(() => {
      expect(screen.getByText(copy.noRecipientsTitle)).toBeInTheDocument();
    });

    const link = screen.getByRole("link", { name: copy.clientLink });
    expect(link).toHaveAttribute("href", "/clients/client-empty");

    const confirm = screen.getByRole("button", { name: copy.confirm });
    await waitFor(() => expect(confirm).not.toBeDisabled());

    mockSendBatch.mockResolvedValue([
      {
        groupKey: "client-a",
        clientLabel: "Receptor A",
        invoiceIds: ["inv-1"],
        paymentIds: [],
        folioLabels: ["A-10"],
        ok: true,
        status: "queued",
      },
    ]);

    await user.click(confirm);

    await waitFor(() => {
      expect(mockSendBatch).toHaveBeenCalledTimes(1);
    });

    const [groups] = mockSendBatch.mock.calls[0]!;
    expect(groups).toHaveLength(1);
    expect(groups[0].groupKey).toBe("client-a");
    expect(groups[0].invoiceIds).toEqual(["inv-1"]);
    expect(groups[0].paymentIds).toEqual([]);
    expect(groups[0].recipientKeys).toBeUndefined();
  });

  it("confirm sends mixed invoice_ids and payment_ids per client group", async () => {
    const user = userEvent.setup();
    const documents = [
      buildDocument({ id: "inv-1", folioLabel: "A-10", groupKey: "client-a" }),
      buildDocument({
        id: "pay-1",
        documentKind: "rep",
        folioLabel: "REP-abcdef12",
        groupKey: "client-a",
        amount: 500,
      }),
      buildDocument({
        id: "inv-2",
        folioLabel: "A-20",
        clientId: "client-b",
        clientName: "Receptor B",
        receiverRfc: "BBB010101BBB",
        groupKey: "client-b",
      }),
    ];

    renderSheet(documents);

    await waitFor(() => {
      expect(screen.getByText("a@example.com")).toBeInTheDocument();
    });

    const groupA = screen.getByTestId("dispatch-confirm-group-client-a");
    const contactCheckbox = within(groupA).getByLabelText(/Contacto/i);
    await user.click(contactCheckbox);

    mockSendBatch.mockResolvedValue([
      {
        groupKey: "client-a",
        clientLabel: "Receptor A",
        invoiceIds: ["inv-1"],
        paymentIds: ["pay-1"],
        folioLabels: ["A-10", "REP-abcdef12"],
        ok: true,
        status: "queued",
      },
      {
        groupKey: "client-b",
        clientLabel: "Receptor B",
        invoiceIds: ["inv-2"],
        paymentIds: [],
        folioLabels: ["A-20"],
        ok: true,
        status: "queued",
      },
    ]);

    await user.click(screen.getByRole("button", { name: copy.confirm }));

    await waitFor(() => expect(mockSendBatch).toHaveBeenCalledTimes(1));

    const [groups] = mockSendBatch.mock.calls[0]!;
    expect(groups).toEqual([
      {
        groupKey: "client-a",
        clientLabel: "Receptor A",
        invoiceIds: ["inv-1"],
        paymentIds: ["pay-1"],
        folioLabels: ["A-10", "REP-abcdef12"],
        recipientKeys: ["billing_email"],
      },
      {
        groupKey: "client-b",
        clientLabel: "Receptor B",
        invoiceIds: ["inv-2"],
        paymentIds: [],
        folioLabels: ["A-20"],
        recipientKeys: undefined,
      },
    ]);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "success",
          title: copy.toastQueued(3, 2),
        }),
      );
    });
  });

  it("keeps sheet open with per-client results on partial failure", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onBatchComplete = vi.fn();

    mockSendBatch.mockResolvedValue([
      {
        groupKey: "client-a",
        clientLabel: "Receptor A",
        invoiceIds: ["inv-1"],
        paymentIds: [],
        folioLabels: ["A-10"],
        ok: true,
        status: "queued",
      },
      {
        groupKey: "client-b",
        clientLabel: "Receptor B",
        invoiceIds: ["inv-2"],
        paymentIds: [],
        folioLabels: ["A-20"],
        ok: false,
        status: "failed",
        errorMessage: "SMTP down",
      },
    ]);

    renderSheet(
      [
        buildDocument({ id: "inv-1" }),
        buildDocument({
          id: "inv-2",
          folioLabel: "A-20",
          clientId: "client-b",
          clientName: "Receptor B",
          receiverRfc: "BBB010101BBB",
          groupKey: "client-b",
        }),
      ],
      { onOpenChange, onBatchComplete },
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: copy.confirm }),
      ).not.toBeDisabled();
    });

    await user.click(screen.getByRole("button", { name: copy.confirm }));

    await waitFor(() => {
      expect(screen.getByText(copy.resultTitle)).toBeInTheDocument();
      expect(screen.getByText(/SMTP down/)).toBeInTheDocument();
      expect(
        screen.getByTestId("dispatch-result-group-client-b"),
      ).toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: copy.close }).length,
      ).toBeGreaterThanOrEqual(1);
    });

    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(onBatchComplete).toHaveBeenCalledWith(["inv-1"]);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "warning",
        title: copy.toastPartial(1, 1),
      }),
    );
  });

  it("shows resend warning when mode=resend", () => {
    renderSheet([buildDocument()], { mode: "resend" });
    expect(
      screen.getByRole("heading", { name: copy.titleResend }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.combinedNotice.title)).toBeInTheDocument();
    expect(
      screen.getByText(copy.combinedNotice.resend[0]!),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.confirmResend }),
    ).toBeInTheDocument();
  });

  describe("cliente de envío (R1 = A)", () => {
    const cvaNotice = fallbackCopy.notice("INMOBILIARIA CVA");

    it("split_leg y receiver: cliente de envío + su RFC, sin aviso", async () => {
      renderSheet([
        buildDocument({
          id: "inv-1",
          clientName: "LUCES & OBRAS",
          receiverRfc: "L&O950913MSA",
          shippingClientSource: "receiver",
          tripClientName: "INMOBILIARIA CVA",
        }),
        buildDocument({
          id: "inv-2",
          clientId: "client-b",
          groupKey: "client-b",
          clientName: "Pierna SA",
          receiverRfc: "PIE010101AAA",
          shippingClientSource: "split_leg",
          tripClientName: "INMOBILIARIA CVA",
        }),
      ]);
      expect(screen.getByText("LUCES & OBRAS")).toBeInTheDocument();
      expect(screen.getByText("L&O950913MSA")).toBeInTheDocument();
      expect(screen.getByText("Pierna SA")).toBeInTheDocument();
      expect(screen.getByText("PIE010101AAA")).toBeInTheDocument();
      expect(screen.queryByText("INMOBILIARIA CVA")).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByText("a@example.com")).toBeInTheDocument();
      });
    });

    it("trip_fallback (P5): aviso una vez por grupo, arriba de destinatarios", async () => {
      renderSheet([
        buildDocument({
          id: "inv-1",
          folioLabel: "A-19",
          clientId: "client-cva",
          groupKey: "fallback:client-cva:NOP010101AAA",
          clientName: "INMOBILIARIA CVA",
          receiverRfc: "NOP010101AAA",
          receiverName: "NO PADRON SA",
          shippingClientSource: "trip_fallback",
          tripClientName: "INMOBILIARIA CVA",
        }),
        buildDocument({
          id: "inv-1b",
          folioLabel: "A-20",
          clientId: "client-cva",
          groupKey: "fallback:client-cva:NOP010101AAA",
          clientName: "INMOBILIARIA CVA",
          receiverRfc: "NOP010101AAA",
          receiverName: "NO PADRON SA",
          shippingClientSource: "trip_fallback",
          tripClientName: "INMOBILIARIA CVA",
        }),
      ]);

      const section = screen.getByTestId(
        "dispatch-confirm-group-fallback:client-cva:NOP010101AAA",
      );
      expect(within(section).getByText("NO PADRON SA")).toBeInTheDocument();
      expect(within(section).getByText("NOP010101AAA")).toBeInTheDocument();
      const notices = within(section).getAllByTestId(
        "dispatch-receiver-fallback-notice",
      );
      expect(notices).toHaveLength(1);
      expect(notices[0]).toHaveTextContent(cvaNotice);
      const add = within(notices[0]!).getByRole("link", {
        name: fallbackCopy.addAsClientAria("NOP010101AAA"),
      });
      expect(add).toHaveAttribute("href", "/clients/new?fromInvoice=inv-1");
      await userEvent.click(add);
      expect(mockArmRefresh).toHaveBeenCalledTimes(1);
      // H-4 (WCAG 2.5.3): el nombre accesible empieza con el texto visible.
      expect(add).toHaveTextContent(fallbackCopy.addAsClient);
      expect(add).toHaveAccessibleName(
        expect.stringMatching(new RegExp(`^${fallbackCopy.addAsClient}`)),
      );

      const heading = within(section).getByText(copy.recipientsHeading);
      expect(
        notices[0]!.compareDocumentPosition(heading) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Destinatarios = contactos del cliente del viaje (los resuelve el API).
      await waitFor(() => {
        expect(within(section).getByText("a@example.com")).toBeInTheDocument();
      });
    });

    it("H-1: mismo cliente con RFC propio y XAXX en fallback: → dos secciones, ninguna con aviso", () => {
      renderSheet([
        buildDocument({
          id: "inv-own",
          clientId: "client-cva",
          groupKey: "client-cva",
          clientName: "INMOBILIARIA CVA",
          receiverRfc: "ICV010101AAA",
          shippingClientSource: "receiver",
          tripClientName: "INMOBILIARIA CVA",
        }),
        buildDocument({
          id: "inv-generic",
          clientId: "client-cva",
          groupKey: "fallback:client-cva:XAXX010101000",
          clientName: "INMOBILIARIA CVA",
          receiverRfc: "XAXX010101000",
          shippingClientSource: "trip_fallback",
          tripClientName: "INMOBILIARIA CVA",
        }),
      ]);
      expect(
        screen.getByTestId("dispatch-confirm-group-client-cva"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId(
          "dispatch-confirm-group-fallback:client-cva:XAXX010101000",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /Agregar como cliente/ }),
      ).not.toBeInTheDocument();
    });

    it("trip_fallback sin razón social: título = RFC sin repetirlo", () => {
      renderSheet([
        buildDocument({
          id: "inv-1",
          groupKey: "fallback:client-cva:NOP010101AAA",
          clientName: "INMOBILIARIA CVA",
          receiverRfc: "NOP010101AAA",
          shippingClientSource: "trip_fallback",
          tripClientName: "INMOBILIARIA CVA",
        }),
      ]);
      expect(screen.getAllByText("NOP010101AAA")).toHaveLength(1);
      expect(
        screen.getByTestId("dispatch-receiver-fallback-notice"),
      ).toHaveTextContent(cvaNotice);
    });

    it("RFC genérico (CA3) y respuesta previa: sin aviso", () => {
      renderSheet([
        buildDocument({
          id: "inv-1",
          clientName: "INMOBILIARIA CVA",
          receiverRfc: "XAXX010101000",
          shippingClientSource: "trip_fallback",
          tripClientName: "INMOBILIARIA CVA",
        }),
        buildDocument({
          id: "inv-2",
          clientId: "client-b",
          groupKey: "client-b",
          clientName: "Receptor B",
          receiverRfc: "BBB010101BBB",
        }),
      ]);
      expect(screen.getByText("INMOBILIARIA CVA")).toBeInTheDocument();
      expect(screen.getByText("Receptor B")).toBeInTheDocument();
      expect(screen.getByText("BBB010101BBB")).toBeInTheDocument();
      expect(
        screen.queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
    });
  });

  describe("títulos y avisos del receptor (P7, P8, P12)", () => {
    it("P7: mismo título que Por enviar, sin aviso ni enlace", () => {
      renderSheet([
        buildDocument({
          id: "inv-1",
          clientId: "client-cva",
          groupKey: "fallback:client-cva:XEXX010101000",
          clientName: "INMOBILIARIA CVA",
          receiverRfc: "XEXX010101000",
          shippingClientSource: "trip_fallback",
          tripClientName: "INMOBILIARIA CVA",
        }),
      ]);
      const section = screen.getByTestId(
        "dispatch-confirm-group-fallback:client-cva:XEXX010101000",
      );
      expect(within(section).getByText("INMOBILIARIA CVA")).toBeInTheDocument();
      expect(
        within(section).getByText("Extranjero (XEXX010101000)"),
      ).toBeInTheDocument();
      expect(
        within(section).queryByTestId("dispatch-receiver-fallback-notice"),
      ).not.toBeInTheDocument();
      expect(
        within(section).queryByTestId("dispatch-split-leg-receiver-notice"),
      ).not.toBeInTheDocument();
    });

    it("P8: aviso de pierna una vez, arriba de destinatarios, sin enlace", () => {
      renderSheet([
        buildDocument({
          id: "inv-1",
          clientId: "client-leg",
          groupKey: "fallback:client-leg:ABC010101AB2",
          clientName: "PIERNA SA",
          receiverRfc: "ABC010101AB2",
          shippingClientSource: "split_leg",
          tripClientName: "INMOBILIARIA CVA",
        }),
      ]);
      const section = screen.getByTestId(
        "dispatch-confirm-group-fallback:client-leg:ABC010101AB2",
      );
      // Sin razón social: el título es el RFC (sin repetirlo).
      expect(within(section).getAllByText("ABC010101AB2")).toHaveLength(1);
      expect(within(section).queryByText("PIERNA SA")).not.toBeInTheDocument();
      const notices = within(section).getAllByTestId(
        "dispatch-split-leg-receiver-notice",
      );
      expect(notices).toHaveLength(1);
      expect(notices[0]).toHaveTextContent(
        "Esta factura está a nombre de otro RFC. El correo irá a los contactos de PIERNA SA, el cliente de esta parte del viaje.",
      );
      expect(
        within(section).queryByRole("link", { name: /Agregar como cliente/ }),
      ).not.toBeInTheDocument();
      const heading = within(section).getByText(copy.recipientsHeading);
      expect(
        notices[0]!.compareDocumentPosition(heading) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("P12: sin nombre del cliente del viaje → noticeWithoutClient", () => {
      renderSheet([
        buildDocument({
          id: "inv-1",
          groupKey: "fallback:client-cva:NOP010101AAA",
          clientName: null,
          receiverRfc: "NOP010101AAA",
          shippingClientSource: "trip_fallback",
          tripClientName: null,
        }),
      ]);
      expect(
        screen.getByTestId("dispatch-receiver-fallback-notice"),
      ).toHaveTextContent(fallbackCopy.noticeWithoutClient);
    });
  });
});
