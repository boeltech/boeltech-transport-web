import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ClientAddressForm } from "./ClientAddressForm";
import { CLIENT_ADDRESS_FISCAL_COPY } from "../config/clientConfig";
import { addressCatalogCopy } from "../copy/addressCatalogCopy";

vi.mock("@shared/ui/address-input", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/address-input")>();
  return {
    ...actual,
    AddressInput: () => <div data-testid="address-input-stub" />,
  };
});

vi.mock("@shared/ui/location", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/location")>();
  return {
    ...actual,
    LocationField: () => <div data-testid="location-field-stub" />,
  };
});

vi.mock("../../application/hooks/useClientAddresses", () => ({
  useClientAddresses: () => ({ data: [], isLoading: false }),
}));

const CLIENT_RFC = "EKU9003173C9";
const CLIENT_NAME = "Demo Logística SA";

function renderForm(
  props: Partial<ComponentProps<typeof ClientAddressForm>> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ClientAddressForm
        formContext="additional"
        clientRfc={CLIENT_RFC}
        clientName={CLIENT_NAME}
        defaultValues={{ addressType: "shipping" }}
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe("ClientAddressForm RFC/nombre autofill", () => {
  it("precarga desde el cliente al montar, no rellena al borrar, y el botón sí reaplica", async () => {
    const user = userEvent.setup();
    renderForm({ layout: "catalog" });

    await user.click(
      screen.getByRole("button", { name: /Quién recibe aquí/i }),
    );

    const rfc = screen.getByLabelText(addressCatalogCopy.optional.rfcLabel);
    const name = screen.getByLabelText(addressCatalogCopy.optional.nombreLabel);

    expect(rfc).toHaveValue(CLIENT_RFC);
    expect(name).toHaveValue(CLIENT_NAME);

    await user.clear(rfc);
    await user.clear(name);

    await waitFor(() => {
      expect(rfc).toHaveValue("");
      expect(name).toHaveValue("");
    });

    await user.click(
      screen.getByRole("button", {
        name: addressCatalogCopy.optional.useClientData,
      }),
    );

    await waitFor(() => {
      expect(rfc).toHaveValue(CLIENT_RFC);
      expect(name).toHaveValue(CLIENT_NAME);
    });
  });

  it("en layout wizard tampoco reinyecta al vaciar (mismo effect eliminado)", async () => {
    const user = userEvent.setup();
    renderForm();

    const rfc = screen.getByLabelText(CLIENT_ADDRESS_FISCAL_COPY.rfcLabel);
    const name = screen.getByLabelText(CLIENT_ADDRESS_FISCAL_COPY.nombreLabel);

    expect(rfc).toHaveValue(CLIENT_RFC);
    expect(name).toHaveValue(CLIENT_NAME);

    await user.clear(rfc);
    await user.clear(name);

    await waitFor(() => {
      expect(rfc).toHaveValue("");
      expect(name).toHaveValue("");
    });

    await user.click(
      screen.getByRole("button", {
        name: CLIENT_ADDRESS_FISCAL_COPY.useClientData,
      }),
    );

    await waitFor(() => {
      expect(rfc).toHaveValue(CLIENT_RFC);
      expect(name).toHaveValue(CLIENT_NAME);
    });
  });
});
