import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TripStop } from "@features/trips/domain";
import { FixStopRfcSheet } from "./FixStopRfcSheet";

/** Esperas puntuales bajo carga CI (no subir timeout global). */
const UI_TIMEOUT_MS = 5_000;

const mutate = vi.fn();
const hasPermissionMock = vi.hoisted(() => vi.fn(() => true));

vi.mock("@features/trips/application/hooks/usePatchStopFiscal", () => ({
  usePatchStopFiscal: () => ({
    mutate,
    isPending: false,
  }),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: hasPermissionMock,
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
  useOverlayMutationFeedback: () => ({
    submissionError: null,
    showOverlayError: vi.fn(),
    clearOverlayError: vi.fn(),
    inlineThreshold: 160,
  }),
}));

const stop: TripStop = {
  id: "stop-1",
  tenantId: "t1",
  tripId: "trip-1",
  sequenceOrder: 2,
  stopType: ["waypoint"],
  addressId: "addr-1",
  clientId: null,
  clientAddressId: "client-addr-1",
  address: "Calle 1",
  city: "Monterrey",
  state: "NL",
  postalCode: "64000",
  latitude: null,
  longitude: null,
  locationName: null,
  contactName: null,
  contactPhone: null,
  estimatedArrival: null,
  actualArrival: null,
  estimatedDeparture: null,
  actualDeparture: null,
  status: "pending",
  notes: null,
  idUbicacion: null,
  street: null,
  exteriorNumber: null,
  interiorNumber: null,
  colonia: null,
  reference: null,
  satCountryCode: null,
  satEstadoCode: null,
  satMunicipioCode: null,
  satLocalidadCode: null,
  satColoniaCode: null,
  rfcRemitenteDestinatario: "CRN140902QW3",
  nombreRemitenteDestinatario: "Cliente",
  deliveryRfcRemitenteDestinatario: null,
  deliveryNombreRemitenteDestinatario: null,
  remitentePartnerId: null,
  destinatarioPartnerId: null,
  distanceFromPreviousKm: null,
  distanceSource: null,
  distanceProvider: null,
  distanceConfidence: null,
  distanceComputedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("FixStopRfcSheet", () => {
  beforeEach(() => {
    mutate.mockClear();
    hasPermissionMock.mockReset();
    hasPermissionMock.mockReturnValue(true);
  });

  it(
    "keeps submit enabled and shows validation when RFC or reason is incomplete",
    async () => {
      // Sin delay por tecla: el tipado por defecto (~50ms/char) empuja el caso
      // por encima del testTimeout 5s cuando la máquina está cargada (web#53).
      const user = userEvent.setup({ delay: null });

      render(
        <FixStopRfcSheet
          tripId="trip-1"
          stop={stop}
          open
          onOpenChange={vi.fn()}
        />,
      );

      const submitButton = screen.getByRole("button", {
        name: "Validar y volver a timbrar",
      });
      expect(submitButton).toBeEnabled();

      await user.click(submitButton);
      expect(
        await screen.findByText(
          "El motivo debe tener al menos 5 caracteres",
          {},
          { timeout: UI_TIMEOUT_MS },
        ),
      ).toBeInTheDocument();

      const reasonInput = screen.getByLabelText("Motivo del cambio");
      expect(reasonInput).toHaveAttribute("aria-invalid", "true");
      expect(reasonInput).toHaveClass("border-destructive");

      const rfcInput = screen.getByLabelText("RFC remitente/destinatario");
      await user.clear(rfcInput);
      await user.type(rfcInput, "INVALID");
      await user.click(submitButton);
      expect(
        await screen.findByText(
          "Formato SAT inválido",
          {},
          { timeout: UI_TIMEOUT_MS },
        ),
      ).toBeInTheDocument();
      expect(rfcInput).toHaveAttribute("aria-invalid", "true");
      expect(rfcInput).toHaveAttribute(
        "aria-describedby",
        "fiscal-correction-rfc-error",
      );
      expect(rfcInput).toHaveClass("border-destructive");

      await user.clear(rfcInput);
      await user.type(rfcInput, "EKU9003173C9");
      await user.type(screen.getByLabelText("Motivo del cambio"), "12345");
      expect(submitButton).toBeEnabled();
    },
    15_000,
  );

  it("shows propagation checkbox only when stop has clientAddressId", () => {
    const { rerender } = render(
      <FixStopRfcSheet
        tripId="trip-1"
        stop={stop}
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(
      screen.getByLabelText(
        "También actualizar el RFC en la dirección guardada del cliente",
      ),
    ).toBeInTheDocument();

    rerender(
      <FixStopRfcSheet
        tripId="trip-1"
        stop={{ ...stop, clientAddressId: null }}
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByLabelText(
        "También actualizar el RFC en la dirección guardada del cliente",
      ),
    ).not.toBeInTheDocument();
  });

  it("hides propagation checkbox without clients.update", () => {
    hasPermissionMock.mockImplementation(
      (module: string, action: string) =>
        !(module === "clients" && action === "update"),
    );

    render(
      <FixStopRfcSheet
        tripId="trip-1"
        stop={stop}
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByLabelText(
        "También actualizar el RFC en la dirección guardada del cliente",
      ),
    ).not.toBeInTheDocument();
  });

  it("updates reason counter while typing", async () => {
    const user = userEvent.setup({ delay: null });

    render(
      <FixStopRfcSheet
        tripId="trip-1"
        stop={stop}
        open
        onOpenChange={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("Motivo del cambio"), "abcde");
    expect(
      await screen.findByText("5/500", {}, { timeout: UI_TIMEOUT_MS }),
    ).toBeInTheDocument();
  });
});
