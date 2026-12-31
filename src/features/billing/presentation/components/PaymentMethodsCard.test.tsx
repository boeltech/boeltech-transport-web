import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { BillingPaymentMethod } from "../../domain/entities";
import {
  isSaasStripeNotConfiguredError,
  SAAS_STRIPE_NOT_CONFIGURED,
} from "../../infrastructure/stripeClient";
import { billingCopy } from "../copy/billingCopy";
import { PaymentMethodsCard } from "./PaymentMethodsCard";

const mockHasPermission = vi.fn();
const mockListPaymentMethods = vi.fn();
const mockCreateSetupIntent = vi.fn();
const mockDeletePaymentMethod = vi.fn();
const mockSetDefault = vi.fn();

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: mockHasPermission }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    toast: vi.fn(),
  }),
}));

vi.mock("@features/auth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: {
      id: "u1",
      role: "admin",
      tenant: { id: "t1" },
    },
  }),
}));

vi.mock("../../infrastructure/stripeClient", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../infrastructure/stripeClient")>();
  return {
    ...actual,
    isStripePublishableConfigured: () => true,
    getStripePromise: () => Promise.resolve(null),
  };
});

vi.mock("../../infrastructure/billingApi", () => ({
  billingApi: {
    listPaymentMethods: (...args: unknown[]) => mockListPaymentMethods(...args),
    createSetupIntent: (...args: unknown[]) => mockCreateSetupIntent(...args),
    confirmSetupIntent: vi.fn(),
    setDefaultPaymentMethod: (...args: unknown[]) => mockSetDefault(...args),
    deletePaymentMethod: (...args: unknown[]) =>
      mockDeletePaymentMethod(...args),
  },
}));

const PM_DEFAULT: BillingPaymentMethod = {
  id: "pm-1",
  tenantId: "t1",
  gateway: "stripe",
  gatewayPaymentMethodId: "pm_stripe",
  brand: "visa",
  last4: "4242",
  expMonth: 12,
  expYear: 2030,
  isDefault: true,
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z",
};

function wrap(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("PaymentMethodsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPermission.mockImplementation(
      (resource: string, action: string) =>
        resource === "billing" && (action === "read" || action === "update"),
    );
    mockListPaymentMethods.mockResolvedValue([PM_DEFAULT]);
  });

  it("lists masked card and outline Administrar tarjetas (P1.1 / FS1)", async () => {
    wrap(<PaymentMethodsCard />);

    await waitFor(() => {
      expect(screen.getByText(/visa •••• 4242/i)).toBeInTheDocument();
    });

    expect(
      screen.getByText(billingCopy.paymentMethods.defaultBadge),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.paymentMethods.addCard }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.paymentMethods.delete }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.paymentMethods.description),
    ).toBeInTheDocument();
    expect(billingCopy.paymentMethods.description).not.toMatch(/CFDI|flete/i);
    expect(billingCopy.paymentMethods.autoChargeHint).not.toMatch(/CFDI|flete/i);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("does not promise auto-charge when there is no card", async () => {
    mockListPaymentMethods.mockResolvedValue([]);
    wrap(<PaymentMethodsCard />);

    await waitFor(() => {
      expect(
        screen.getByText(billingCopy.paymentMethods.empty),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(billingCopy.paymentMethods.autoChargeHint),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).toBeInTheDocument();
  });

  it("hides mutations when accountant has billing.read only", async () => {
    mockHasPermission.mockImplementation(
      (resource: string, action: string) =>
        resource === "billing" && action === "read",
    );

    wrap(<PaymentMethodsCard />);

    await waitFor(() => {
      expect(screen.getByText(/visa •••• 4242/i)).toBeInTheDocument();
    });

    expect(
      screen.queryByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.paymentMethods.addCard }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.paymentMethods.delete }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.paymentMethods.readOnlyHint),
    ).toBeInTheDocument();
  });

  it("W-13: fuera de lista el contador no lee el texto de cambiar tarjeta", async () => {
    mockHasPermission.mockImplementation(
      (resource: string, action: string) =>
        resource === "billing" && action === "read",
    );

    wrap(
      <PaymentMethodsCard
        hideCard
        hideActions
        description={billingCopy.paymentMethods.descriptionTransfer}
      />,
    );

    expect(
      screen.getByText(billingCopy.paymentMethods.descriptionTransfer),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.paymentMethods.readOnlyHint),
    ).not.toBeInTheDocument();
  });

  it("P2-8: fuera de lista sin tarjeta ni acciones no deja hueco de contenido", () => {
    wrap(
      <PaymentMethodsCard
        hideCard
        hideActions
        description={billingCopy.paymentMethods.descriptionTransfer}
      />,
    );

    expect(
      screen.getByText(billingCopy.paymentMethods.descriptionTransfer),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/visa/i)).not.toBeInTheDocument();
  });

  it("P2-5: la nota de rechazo conserva la vigencia", async () => {
    wrap(
      <PaymentMethodsCard
        cardNote={billingCopy.paymentMethods.rejectedOn("1 dic")}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/visa •••• 4242/i)).toBeInTheDocument();
    });
    expect(
      screen.getByText("Vence 12/30 · rechazada el 1 dic"),
    ).toBeInTheDocument();
  });

  it("opens Sheet and starts SetupIntent when Agregar tarjeta is clicked", async () => {
    const user = userEvent.setup();
    mockCreateSetupIntent.mockResolvedValue({
      clientSecret: "seti_secret",
      customerId: "cus_1",
      setupIntentId: "seti_1",
    });

    wrap(<PaymentMethodsCard />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: billingCopy.paymentMethods.manageCards,
        }),
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    );

    const sheet = await screen.findByTestId("billing-manage-cards-sheet");
    const addBtn = within(sheet).getByRole("button", {
      name: billingCopy.paymentMethods.addCard,
    });
    await user.click(addBtn);

    await waitFor(() => {
      expect(mockCreateSetupIntent).toHaveBeenCalled();
    });
  });

  it("shows a persistent alert when listing payment methods fails", async () => {
    mockListPaymentMethods.mockRejectedValue(
      new ApiError("No se pudieron cargar los métodos", 500, "INTERNAL_ERROR"),
    );

    wrap(<PaymentMethodsCard />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /No se pudieron cargar los métodos/i,
      );
    });
    expect(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).toBeInTheDocument();
  });

  it("shows a persistent gateway alert and hides manage CTA when Stripe is not configured", async () => {
    const gatewayError = new ApiError(
      "Gateway down",
      503,
      SAAS_STRIPE_NOT_CONFIGURED,
    );
    expect(isSaasStripeNotConfiguredError(gatewayError)).toBe(true);
    mockListPaymentMethods.mockRejectedValue(gatewayError);

    const onGatewayUnavailable = vi.fn();
    wrap(<PaymentMethodsCard onGatewayUnavailable={onGatewayUnavailable} />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        billingCopy.paymentMethods.gatewayUnavailable,
      );
    });
    expect(
      screen.queryByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    ).not.toBeInTheDocument();
    expect(onGatewayUnavailable).toHaveBeenCalled();
  });

  it("con un cargo no encontrado, el servicio caído no invita a transferir", async () => {
    mockListPaymentMethods.mockRejectedValue(
      new ApiError("Gateway down", 503, SAAS_STRIPE_NOT_CONFIGURED),
    );
    wrap(<PaymentMethodsCard hasNotFoundCharge />);
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        /^El cobro con tarjeta no está disponible en este momento\. Contacta a Boeltech\.$/,
      ),
    );
  });

  async function openSheetAndStartSetup(manageWarning?: string) {
    const user = userEvent.setup();
    mockCreateSetupIntent.mockResolvedValue({
      clientSecret: "seti_secret",
      customerId: "cus_1",
      setupIntentId: "seti_1",
    });

    wrap(<PaymentMethodsCard manageWarning={manageWarning} />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: billingCopy.paymentMethods.manageCards,
        }),
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    );

    const sheet = await screen.findByTestId("billing-manage-cards-sheet");
    await user.click(
      within(sheet).getByRole("button", {
        name: billingCopy.paymentMethods.addCard,
      }),
    );

    await waitFor(() => {
      expect(mockCreateSetupIntent).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(
        within(sheet).getByText(billingCopy.paymentMethods.elementsHint),
      ).toBeInTheDocument();
    });

    return { user, sheet };
  }

  it("el aviso sigue a la vista con el formulario para guardar abierto", async () => {
    const { sheet } = await openSheetAndStartSetup("Intentaremos cobrar.");
    expect(within(sheet).getByRole("note")).toHaveTextContent(
      "Intentaremos cobrar.",
    );
    expect(
      within(sheet).getByRole("button", {
        name: billingCopy.paymentMethods.saveCard,
      }),
    ).toBeInTheDocument();
  });

  it("keeps the Sheet open when focus leaves without a pointer event", async () => {
    await openSheetAndStartSetup();

    const outside = document.createElement("button");
    outside.textContent = "fuera-foco";
    document.body.appendChild(outside);
    outside.focus();

    await waitFor(() => {
      expect(screen.getByTestId("billing-manage-cards-sheet")).toBeInTheDocument();
    });

    outside.remove();
  });

  it("does not close the Sheet on pointer outside a Stripe test overlay", async () => {
    const { user } = await openSheetAndStartSetup();

    const stripeUi = document.createElement("iframe");
    stripeUi.src = "https://js.stripe.com/v3/elements-inner-card";
    stripeUi.setAttribute("name", "__privateStripeFrame");
    stripeUi.setAttribute("data-testid", "stripe-overlay-test");
    document.body.appendChild(stripeUi);

    await user.click(stripeUi);

    await waitFor(() => {
      expect(screen.getByTestId("billing-manage-cards-sheet")).toBeInTheDocument();
    });

    stripeUi.remove();
  });

  it("closes the Sheet with Cerrar and with the backdrop", async () => {
    const user = userEvent.setup();
    wrap(<PaymentMethodsCard />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: billingCopy.paymentMethods.manageCards,
        }),
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    );
    expect(await screen.findByTestId("billing-manage-cards-sheet")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    await waitFor(() => {
      expect(
        screen.queryByTestId("billing-manage-cards-sheet"),
      ).not.toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    );
    expect(await screen.findByTestId("billing-manage-cards-sheet")).toBeInTheDocument();

    const backdrop = document.querySelector("[data-sheet-backdrop]");
    expect(backdrop).toBeInstanceOf(HTMLElement);
    await user.click(backdrop as HTMLElement);
    await waitFor(() => {
      expect(
        screen.queryByTestId("billing-manage-cards-sheet"),
      ).not.toBeInTheDocument();
    });
  });

  it("keeps setup-start failure visible as an alert in the Sheet", async () => {
    const user = userEvent.setup();
    mockCreateSetupIntent.mockRejectedValue(
      new ApiError("No se pudo iniciar el alta", 502, "STRIPE_SETUP_FAILED"),
    );

    wrap(<PaymentMethodsCard />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: billingCopy.paymentMethods.manageCards,
        }),
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.manageCards,
      }),
    );

    const sheet = await screen.findByTestId("billing-manage-cards-sheet");
    await user.click(
      within(sheet).getByRole("button", {
        name: billingCopy.paymentMethods.addCard,
      }),
    );

    await waitFor(() => {
      expect(
        within(sheet).getByRole("alert"),
      ).toHaveTextContent(/No se pudo iniciar el alta/i);
    });
  });
});
