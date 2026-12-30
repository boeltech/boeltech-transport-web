import type { ComponentProps } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Invoice } from "@features/invoicing/domain";
import { tripQueryKeys, type Trip, type TripStop } from "@features/trips/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { TooltipProvider } from "@shared/ui/tooltip";
import { invoicingCopy } from "../copy/invoicingCopy";
import { SubstituteInvoiceSheet } from "./SubstituteInvoiceSheet";

/** Esperas puntuales bajo carga CI (no subir timeout global). */
const UI_TIMEOUT_MS = 5_000;

const { mutateMock, TRIP_ID, STOP_ID } = vi.hoisted(() => ({
  mutateMock: vi.fn(),
  TRIP_ID: "b2c3d4e5-f6a7-8901-bcde-f12345678901",
  STOP_ID: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
}));

type SubstituteOpts = {
  onError?: (err: unknown) => void;
};

let substituteOpts: SubstituteOpts | undefined;
let receiverClientType: { clientType: string | null; isResolving: boolean } = {
  clientType: null,
  isResolving: false,
};

/** El Select de Radix consulta catálogos; aquí basta uno nativo. */
vi.mock("@features/catalogs/presentation/components", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@features/catalogs/presentation/components")
    >();
  return {
    ...actual,
    FormaPagoSelect: ({
      triggerId,
      value,
      onValueChange,
    }: {
      triggerId?: string;
      value?: string;
      onValueChange?: (value: string) => void;
    }) => (
      <select
        id={triggerId}
        value={value}
        onChange={(event) => onValueChange?.(event.target.value)}
      >
        <option value="" />
        <option value="03">03</option>
        <option value="99">99</option>
      </select>
    ),
  };
});

vi.mock("@features/invoicing/application", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/invoicing/application")>();
  return {
    ...actual,
    useSubstituteStampedInvoice: (
      _invoiceId: string,
      opts?: SubstituteOpts,
    ) => {
      substituteOpts = opts;
      return {
        mutate: mutateMock,
        isPending: false,
      };
    },
    useResumeSubstitutionCancel: () => ({
      mutate: vi.fn(),
      isPending: false,
    }),
    useInvoiceLinkedTripsLoading: () => false,
    /** Evita reset del form cuando resuelve el tipo de cliente (carrera bajo carga). */
    useInvoiceReceiverClientType: () => receiverClientType,
    prefetchInvoiceLinkedTrips: vi.fn(
      async (
        queryClient: import("@tanstack/react-query").QueryClient,
        tripIds: string[],
      ) => {
        for (const tripId of tripIds) {
          if (!queryClient.getQueryData(tripQueryKeys.detail(tripId))) {
            queryClient.setQueryData(
              tripQueryKeys.detail(tripId),
              buildTripWithStop(),
            );
          }
        }
      },
    ),
  };
});

vi.mock("@features/trips/application/hooks/trip/useTrip", () => ({
  useTrip: (_tripId: string, options?: { enabled?: boolean }) => {
    if (options?.enabled === false) {
      return { data: undefined, isLoading: false, isError: false, error: null };
    }
    return {
      data: buildTripWithStop(),
      isLoading: false,
      isError: false,
      error: null,
    };
  },
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

function buildInvoice(): Invoice {
  return {
    id: "inv-1",
    tenantId: "tenant-1",
    serie: "A",
    folio: 15,
    cfdiUuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
    invoiceType: "ingreso",
    parentInvoiceId: null,
    activeReplacement: null,
    issuerRfc: "AAA010101AAA",
    issuerName: "Emisor",
    issuerTaxRegime: "601",
    issueLocation: "26015",
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente Demo SA",
    cfdiUsage: "S01",
    receiverTaxRegime: "616",
    receiverPostalCode: "26015",
    issuedAt: "2026-06-01T12:00:00.000Z",
    paymentForm: "03",
    paymentMethod: "PUE",
    currency: "MXN",
    exchangeRate: 1,
    subtotal: 1000,
    discount: 0,
    totalTax: 160,
    retainedTax: 0,
    total: 1160,
    status: "stamped",
    satCancellationStatus: "none",
    satCancellationMessage: null,
    satCancellationUpdatedAt: null,
    pacProvider: "finkok",
    xmlContent: "<xml/>",
    hasStampedXml: true,
    qrCode: null,
    pdfUrl: null,
    stampedAt: "2026-06-01T12:05:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    cancellationCode: null,
    replacementCfdiUuid: null,
    notes: null,
    customerNotes: null,
    trips: [
      {
        tripId: TRIP_ID,
        tripCode: "TRP-001",
        clientName: "Cliente",
        scheduledDeparture: "2026-06-01T08:00:00.000Z",
        originCity: "Monterrey",
        originState: "NL",
        destinationCity: "Saltillo",
        destinationState: "CO",
        baseRate: 1000,
        billingScope: "primary_transport",
      },
    ],
    concepts: [],
    payments: [],
    totalPaid: 0,
    balanceDue: 1160,
    canSubstituteInvoice: true,
    createdAt: "2026-06-01T12:00:00.000Z",
    updatedAt: "2026-06-01T12:05:00.000Z",
    createdBy: "user-1",
    updatedBy: "user-1",
    createdByName: "Admin",
    updatedByName: "Admin",
  };
}

function buildTripWithStop(): Trip {
  const stop: TripStop = {
    id: STOP_ID,
    tripId: TRIP_ID,
    sequenceOrder: 0,
    stopType: "origin",
    status: "pending",
    rfcRemitenteDestinatario: "OLDRFC123456",
    nombreRemitenteDestinatario: "Origen SA",
  } as unknown as TripStop;

  return {
    id: TRIP_ID,
    stops: [stop],
  } as Trip;
}

function renderSheet() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(tripQueryKeys.detail(TRIP_ID), buildTripWithStop());

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TooltipProvider>
          <SubstituteInvoiceSheet
            invoice={buildInvoice()}
            open
            onOpenChange={vi.fn()}
            onRegisterCollection={vi.fn()}
          />
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderSheetWithInvoice(invoice: Invoice) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(tripQueryKeys.detail(TRIP_ID), buildTripWithStop());

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TooltipProvider>
          <SubstituteInvoiceSheet
            invoice={invoice}
            open
            onOpenChange={vi.fn()}
            onRegisterCollection={vi.fn()}
          />
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SubstituteInvoiceSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    substituteOpts = undefined;
    receiverClientType = { clientType: null, isResolving: false };
  });

  it("after SUBSTITUTION_CANCEL_FAILED shows resume cancel CTA and blocks re-substitute", () => {
    const substituteCopy = invoicingCopy.detail.substitute;
    renderSheet();

    act(() => {
      substituteOpts?.onError?.(
        new ApiError("cancel failed", 502, "SUBSTITUTION_CANCEL_FAILED", {
          replacement_cfdi_uuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
        }),
      );
    });

    expect(
      screen.getByText(substituteCopy.cancelFailedTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        substituteCopy.cancelFailedDescription(
          "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
        ),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: substituteCopy.resumeCancel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
    ).toBeDisabled();
  });

  it("shows the folio message for pac_code 207 and keeps the resume CTA", () => {
    const substituteCopy = invoicingCopy.detail.substitute;
    const uuid = "2323ceed-6560-57a1-9587-9a658dc2f68d";
    renderSheet();

    act(() => {
      substituteOpts?.onError?.(
        new ApiError("cancel failed", 502, "SUBSTITUTION_CANCEL_FAILED", {
          replacement_cfdi_uuid: uuid,
          pac_code: "207",
        }),
      );
    });

    expect(
      screen.getByText(substituteCopy.cancelFailedFolioNotAccepted(uuid)),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(substituteCopy.cancelFailedNoSatConnection),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: substituteCopy.resumeCancel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
    ).toBeDisabled();
  });

  it("omits the UUID parenthesis on pac_code 207 when the folio is missing", () => {
    const substituteCopy = invoicingCopy.detail.substitute;
    renderSheet();

    act(() => {
      substituteOpts?.onError?.(
        new ApiError("cancel failed", 502, "SUBSTITUTION_CANCEL_FAILED", {
          pac_code: "207",
        }),
      );
    });

    expect(
      screen.getByText(substituteCopy.cancelFailedFolioNotAccepted(null)),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\(UUID/)).not.toBeInTheDocument();
  });

  it("shows the connection message for pac_code 708 and keeps the resume CTA", () => {
    const substituteCopy = invoicingCopy.detail.substitute;
    renderSheet();

    act(() => {
      substituteOpts?.onError?.(
        new ApiError("cancel failed", 502, "SUBSTITUTION_CANCEL_FAILED", {
          replacement_cfdi_uuid: "2323ceed-6560-57a1-9587-9a658dc2f68d",
          pac_code: "708",
        }),
      );
    });

    expect(
      screen.getByText(substituteCopy.cancelFailedNoSatConnection),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/no aceptó el folio/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: substituteCopy.resumeCancel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
    ).toBeDisabled();
  });

  it("T-4: SUBSTITUTION_STAMP_UNCONFIRMED no muestra solo el error genérico y lleva a la sustituta", () => {
    const substituteCopy = invoicingCopy.detail.substitute;
    renderSheet();

    act(() => {
      substituteOpts?.onError?.(
        new ApiError("unconfirmed", 409, "SUBSTITUTION_STAMP_UNCONFIRMED", {
          replacement_invoice_id: "inv-80",
          original_invoice_id: "inv-1",
          replacement_status: "stamping",
        }),
      );
    });

    expect(
      screen.getByText(substituteCopy.stampUnconfirmedTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(substituteCopy.stampUnconfirmedBody),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(substituteCopy.errorTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: substituteCopy.stampUnconfirmedCta }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: substituteCopy.resumeCancel }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
    ).toBeDisabled();
  });

  it("T-4: activeReplacement en stamping no abre reintento de cancelación", () => {
    const substituteCopy = invoicingCopy.detail.substitute;
    renderSheetWithInvoice({
      ...buildInvoice(),
      canSubstituteInvoice: false,
      activeReplacement: {
        id: "inv-80",
        serie: "A",
        folio: 80,
        cfdiUuid: null,
        status: "stamping",
      },
    });

    expect(
      screen.getByText(substituteCopy.stampUnconfirmedBody),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(substituteCopy.cancelFailedTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: substituteCopy.resumeCancel }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: substituteCopy.stampUnconfirmedCta }),
    ).toBeInTheDocument();
  });

  it("m23: SUBSTITUTION_IN_PROGRESS sin id ofrece reanudar y no muestra la sustituta", () => {
    const substituteCopy = invoicingCopy.detail.substitute;
    renderSheet();

    act(() => {
      substituteOpts?.onError?.(
        new ApiError("in progress", 409, "SUBSTITUTION_IN_PROGRESS"),
      );
    });

    expect(
      screen.getByText(substituteCopy.substitutionInProgressTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(substituteCopy.substitutionInProgressBody),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: substituteCopy.substitutionInProgressResume,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: substituteCopy.stampUnconfirmedCta }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
    ).toBeDisabled();
  });

  it(
    "m23: reanudar vuelve a llamar a sustituir",
    async () => {
      const user = userEvent.setup({ delay: null });
      const substituteCopy = invoicingCopy.detail.substitute;
      renderSheet();

      await user.type(
        screen.getByLabelText(/Motivo de la corrección/i),
        "Corrección del RFC del receptor",
      );
      await user.click(
        screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
      );

      await vi.waitFor(
        () => {
          expect(mutateMock).toHaveBeenCalledTimes(1);
        },
        { timeout: UI_TIMEOUT_MS },
      );

      act(() => {
        substituteOpts?.onError?.(
          new ApiError("in progress", 409, "SUBSTITUTION_IN_PROGRESS"),
        );
      });

      await user.click(
        screen.getByRole("button", {
          name: substituteCopy.substitutionInProgressResume,
        }),
      );

      await vi.waitFor(
        () => {
          expect(mutateMock).toHaveBeenCalledTimes(2);
        },
        { timeout: UI_TIMEOUT_MS },
      );
      expect(
        screen.queryByRole("button", {
          name: substituteCopy.stampUnconfirmedCta,
        }),
      ).not.toBeInTheDocument();
    },
    15_000,
  );

  it("renders operative header, intro and confirm without SAT codes in subtitle", () => {
    renderSheet();

    // Q-8: título con folio + cliente.
    expect(
      screen.getByRole("heading", {
        name: "Sustituir A-15 · Cliente Demo SA",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Motivo SAT 01 — errores con relación"),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Qué va a pasar/i)).toBeInTheDocument();
    expect(screen.getByText(/Relación 04 · motivo 01/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Se timbra la nueva factura/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Se cancela A-15/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/no tiene pagos registrados/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Si no cambias nada abajo/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Qué corriges$/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Solo se envía lo que cambies/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", {
        name: /documentación vencida|Permitir/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Detalle fiscal de la sustitución/i }),
    ).toBeInTheDocument();
  });

  it("QA-100: «Importes» no se pliega con un descuento sin leer", async () => {
    const user = userEvent.setup({ delay: null });
    renderSheet();
    const fold = screen.getByRole("button", {
      name: new RegExp(`^${invoicingCopy.detail.substitute.amounts.sectionTitle}`),
    });
    await user.click(fold);
    const discount = screen.getByLabelText(invoicingCopy.detail.label.discount);
    await user.clear(discount);
    await user.type(discount, "1.500,25");

    await user.click(fold);
    expect(discount).toBeInTheDocument();
    expect(discount).toHaveValue("1.500,25");
    expect(discount).toHaveFocus();

    await user.clear(discount);
    await user.type(discount, "150.25");
    await user.click(fold);
    expect(discount).not.toBeInTheDocument();
  });

  it(
    "prefetches linked trip and includes trip corrections on submit",
    async () => {
      // Sin delay por tecla: el tipado por defecto (~50ms/char) empuja el caso
      // por encima del testTimeout 5s cuando la máquina está cargada (web#53).
      const user = userEvent.setup({ delay: null });
      renderSheet();

      await user.type(
        screen.getByLabelText(/Motivo de la corrección/i),
        "Corrección RFC parada origen",
      );

      await user.click(
        screen.getByRole("button", { name: /Paradas del viaje/i }),
      );

      const correctRfc = await screen.findByRole(
        "button",
        { name: /Corregir RFC/i },
        { timeout: UI_TIMEOUT_MS },
      );
      await user.click(correctRfc);

      const rfcField = await screen.findByLabelText(/RFC remitente/i, undefined, {
        timeout: UI_TIMEOUT_MS,
      });
      await user.clear(rfcField);
      await user.type(rfcField, "XAXX010101000");
      await user.type(
        screen.getByLabelText(/Motivo del cambio/i),
        "RFC incorrecto en parada",
      );

      await user.click(
        screen.getByRole("button", { name: /Incluir en sustitución/i }),
      );

      expect(
        await screen.findByRole(
          "button",
          { name: /Editar de nuevo/i },
          { timeout: UI_TIMEOUT_MS },
        ),
      ).toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: /Timbrar y cancelar A-15/i }),
      );

      await vi.waitFor(
        () => {
          expect(mutateMock).toHaveBeenCalled();
        },
        { timeout: UI_TIMEOUT_MS },
      );

      const payload = mutateMock.mock.calls[0]?.[0];
      expect(payload.corrections?.tripCorrections?.length).toBeGreaterThan(0);
    },
    15_000,
  );
});

describe("SubstituteInvoiceSheet — PUE sin cobros (HS-51)", () => {
  const REAL_FORM_LABEL = /Forma de pago de la nueva factura/;
  const overdue = { phase: "overdue_unpaid", deadline: "2026-12-31" } as const;

  function sheet(
    invoice: Invoice,
    props: Partial<ComponentProps<typeof SubstituteInvoiceSheet>> = {},
  ) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/invoices/inv-1"]}>
          <TooltipProvider>
            <SubstituteInvoiceSheet
              invoice={invoice}
              open
              onOpenChange={vi.fn()}
              onRegisterCollection={vi.fn()}
              {...props}
            />
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  let queryClient: QueryClient;
  beforeEach(() => {
    vi.clearAllMocks();
    receiverClientType = { clientType: null, isResolving: false };
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(tripQueryKeys.detail(TRIP_ID), buildTripWithStop());
  });

  const pue = (overrides: Partial<Invoice> = {}): Invoice => ({
    ...buildInvoice(),
    paymentForm: "03",
    pueCollection: { phase: "in_term", deadline: "2026-12-31" },
    ...overrides,
  });

  it("en plazo advierte y lleva a registrar el cobro", async () => {
    const user = userEvent.setup({ delay: null });
    const onOpenChange = vi.fn();
    const onRegisterCollection = vi.fn();
    render(sheet(pue(), { onOpenChange, onRegisterCollection }));

    expect(
      screen.getByText(
        "Si el cliente ya pagó el total a más tardar el 31 dic, y en la forma que dice la factura, no la sustituyas: registra el cobro.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Registrar cobro" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onRegisterCollection).toHaveBeenCalledTimes(1);
  });

  it("con el mes cerrado nombra el mes y, si ya se capturó algo, pregunta antes de salir", async () => {
    const user = userEvent.setup({ delay: null });
    const onRegisterCollection = vi.fn();
    render(sheet(pue({ pueCollection: overdue }), { onRegisterCollection }));

    await user.type(screen.getByLabelText(/Motivo de la corrección/i), "Algo");
    await user.click(
      screen.getByRole("button", { name: "Registrar cobro de diciembre" }),
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(onRegisterCollection).not.toHaveBeenCalled();
  });

  it.each([
    ["PPD", { paymentMethod: "PPD", pueCollection: null }],
    ["PUE con cobros", { totalPaid: 100 }],
  ] as const)("no advierte en %s", (_name, overrides) => {
    render(sheet(pue(overrides)));
    expect(screen.queryByText("Antes de sustituir")).not.toBeInTheDocument();
  });

  it("en una «99» el enlace pasa a la forma real sin borrar lo capturado y envía la forma elegida", async () => {
    const user = userEvent.setup({ delay: null });
    render(sheet(pue({ paymentForm: "99", pueCollection: overdue })));

    const reason = screen.getByLabelText(/Motivo de la corrección/i);
    await user.type(reason, "Forma de pago real");
    await user.click(
      screen.getByRole("button", { name: "Sustituir con la forma real" }),
    );

    expect(reason).toHaveValue("Forma de pago real");
    expect(
      screen.getByRole("heading", { name: "A-15 por otra factura PUE" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Úsala solo si el cliente pagó el total/),
    ).toBeInTheDocument();
    const submit = screen.getByRole("button", {
      name: "Timbrar PUE y cancelar A-15",
    });
    expect(submit).toBeDisabled();

    await user.selectOptions(screen.getByLabelText(REAL_FORM_LABEL), "99");
    expect(submit).toBeDisabled();
    await user.selectOptions(screen.getByLabelText(REAL_FORM_LABEL), "03");
    await user.click(submit);

    await vi.waitFor(() => expect(mutateMock).toHaveBeenCalledTimes(1), {
      timeout: UI_TIMEOUT_MS,
    });
    const { corrections } = mutateMock.mock.calls[0][0];
    expect(corrections).toMatchObject({ paymentForm: "03" });
    expect(corrections.paymentMethod).not.toBe("PPD");
  });

  it("por PPD muestra qué cambia y lo que pasa al confirmar", async () => {
    const user = userEvent.setup({ delay: null });
    render(sheet(pue({ pueCollection: overdue })));

    expect(
      screen.getByRole("heading", { name: "A-15 por una factura PPD" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/diciembre cerró sin cobro\. Lo que pide el SAT/),
    ).toBeInTheDocument();
    const table = within(screen.getByRole("table"));
    expect(
      table.getByRole("row", { name: "Cómo se cobra Contado · PUE Crédito · PPD" }),
    ).toBeInTheDocument();
    expect(
      table.getByRole("row", {
        name: "Forma de pago 03 · Transferencia 99 · Por definir",
      }),
    ).toBeInTheDocument();
    expect(table.getByText(/Sin cambio · \$1,160\.00/)).toBeInTheDocument();
    expect(screen.getByText("Timbrar la nueva factura PPD")).toBeInTheDocument();
    expect(screen.queryByText("Qué va a pasar")).not.toBeInTheDocument();

    expect(screen.getByText("Qué corriges")).not.toBeVisible();
    await user.click(screen.getByRole("button", { name: "Corregir algo más" }));
    expect(screen.getByText("Qué corriges")).toBeVisible();
  });

  it("si falta algo al confirmar, muestra también las correcciones", async () => {
    const user = userEvent.setup({ delay: null });
    render(sheet(pue({ pueCollection: overdue })));

    await user.click(
      screen.getByRole("button", { name: "Timbrar PPD y cancelar A-15" }),
    );
    await vi.waitFor(() =>
      expect(screen.getByText("Qué corriges")).toBeVisible(),
    );
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it("una PUE en plazo que solo se corrige conserva el panel actual", () => {
    render(sheet(pue()));
    expect(screen.getByText("Qué va a pasar")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("conserva el modo cuando llega el tipo de cliente", () => {
    receiverClientType = { clientType: null, isResolving: true };
    const invoice = pue({ pueCollection: overdue });
    const { rerender } = render(sheet(invoice, { mode: "pue_real_form" }));

    receiverClientType = { clientType: "persona_moral", isResolving: false };
    rerender(sheet(invoice, { mode: "pue_real_form" }));

    expect(screen.getByLabelText(REAL_FORM_LABEL)).toHaveValue("");
  });
});
