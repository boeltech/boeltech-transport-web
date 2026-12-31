import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { DATE_FIELD_COPY } from "@shared/ui/form/dateFieldUtils";

import { wizardCopy } from "../../../copy";
import { appointmentCopy as copy } from "../../../copy/tripDetail/appointmentCopy";
import { StopFormSheet } from "./StopFormSheet";
import type { StopFormData } from "./stopDialogAddressMapper";

const stopForm = wizardCopy.route.stopForm;

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));

vi.mock("@shared/permissions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/permissions")>();
  return {
    ...actual,
    usePermissions: () => ({ hasPermission: () => false }),
  };
});

vi.mock("@features/clients/application/hooks/useClients", () => ({
  useActiveClients: () => ({ data: [] }),
}));

vi.mock("@features/clients/application/hooks/useClientAddresses", () => ({
  useClientAddress: () => ({ data: undefined }),
}));

vi.mock("@features/clients/application/hooks/useUpdateClientAddress", () => ({
  useUpdateClientAddress: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@features/clients/application/hooks/useCreateClientAddress", () => ({
  useCreateClientAddress: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@features/partners", () => ({
  PartnerSnapshotPicker: () => null,
}));

vi.mock("@shared/ui/address-input/AddressInput", () => ({
  default: ({ namePrefix }: { namePrefix?: string }) => (
    <input id={`${namePrefix ?? ""}-postal-code`} aria-label="Código postal" />
  ),
}));

vi.mock("@shared/ui/address-input", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/address-input")>();
  return {
    ...actual,
    AddressGeocodingSectionContent: () => (
      <div data-testid="geocoding-stub" />
    ),
    EntityAddressForm: () => null,
  };
});

vi.mock("@shared/ui/location", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/location")>();
  return {
    ...actual,
    LocationField: () => <div data-testid="location-field-stub" />,
  };
});

vi.mock("../validation/tripStopAddressValidation", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../validation/tripStopAddressValidation")
    >();
  return {
    ...actual,
    validateTripStopAddressComplete: async () => ({ ok: true as const }),
  };
});

const DESTINATION_READY: StopFormData = {
  stopCategory: "destination",
  stopType: ["destination", "delivery"],
  locationName: "CEDIS Sur",
  street: "Av Cliente",
  exteriorNumber: "1",
  postalCode: "44100",
  satCountryCode: "MEX",
  satStateCode: "JAL",
  satMunicipalityCode: "039",
  cityName: "Guadalajara",
  latitude: 20.67,
  longitude: -103.35,
  estimatedArrival: "2026-05-28T18:00:00",
  rfcRemitenteDestinatario: "EKU9003173C9",
  nombreRemitenteDestinatario: "Destino SA",
  contactName: "Marta Ruiz",
  contactPhone: "871 555 0142",
};


const WITH_APPOINTMENT: StopFormData = {
  ...DESTINATION_READY,
  appointmentFrom: "2027-01-12T14:00",
  appointmentTo: "2027-01-12T15:00",
};

function renderSheet(props: Partial<ComponentProps<typeof StopFormSheet>> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <StopFormSheet
        open
        variant="inline"
        anatomy="flat"
        hideChromeHeader
        keepBillingCollapsed
        mode="edit"
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
        initialData={DESTINATION_READY}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onSubmit, user: userEvent.setup() };
}

const openContact = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: new RegExp(stopForm.flat.foldContact) }));
const section = () => within(screen.getByTestId("stop-appointment"));
const time = (id: "From" | "To") =>
  document.getElementById(`stop-appointment${id}-time`) as HTMLInputElement;
const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: stopForm.action.save }));

describe("StopFormSheet · cita del cliente", () => {
  it("el botón de guardar se puede ubicar para devolverle el foco", () => {
    renderSheet();
    expect(
      screen.getByRole("button", { name: stopForm.action.save }),
    ).toHaveAttribute("data-stop-submit");
  });

  it("al elegir el día propone 08:00 a la vista, también con el plegable cerrado", async () => {
    const { user } = renderSheet();
    await openContact(user);
    expect(time("From")).toHaveValue("");
    expect(section().getAllByText(DATE_FIELD_COPY.placeholderDate)).toHaveLength(2);

    const reveal = vi.spyOn(Element.prototype, "scrollIntoView");
    await user.click(section().getByLabelText(copy.from));
    await user.click(screen.getByRole("button", { name: "15" }));
    expect(time("From")).toHaveValue("08:00");
    // En celular el pie puede tapar la hora: se trae a la vista.
    await waitFor(() => expect(reveal.mock.contexts).toContain(time("From")));
    reveal.mockRestore();

    await openContact(user);
    expect(screen.queryByTestId("stop-appointment")).not.toBeInTheDocument();
    expect(screen.getByText(/Cita: 15 \w+, 08:00/)).toBeInTheDocument();
  });

  it("borrar la hora de «De» quita la cita completa y se guarda aparte", async () => {
    const { user, onSubmit } = renderSheet({ initialData: WITH_APPOINTMENT });
    await openContact(user);
    await user.clear(time("From"));
    expect(time("To")).toHaveValue("");
    expect(time("To")).toBeDisabled();

    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const [data, meta] = onSubmit.mock.calls[0]!;
    expect(data.appointmentFrom).toBeUndefined();
    expect(data.appointmentTo).toBeUndefined();
    expect(meta).toEqual({ onlyAppointmentChanged: true });
  });

  it("borrar la hora de «A» deja solo «De» y no regresa la anterior", async () => {
    const { user } = renderSheet({ initialData: WITH_APPOINTMENT });
    await openContact(user);
    await user.clear(time("To"));
    expect(time("To")).toHaveValue("");
    await openContact(user);
    expect(screen.getByText(/Cita: 12 ene, 14:00$/)).toBeInTheDocument();
  });

  it("si cambia otro dato además de la cita, no es un cambio solo de cita", async () => {
    const { user, onSubmit } = renderSheet({ initialData: WITH_APPOINTMENT });
    await openContact(user);
    await user.type(screen.getByLabelText(stopForm.label.contactName), " Z");
    await user.clear(time("To"));
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]).toHaveLength(1);
  });

  it("«A» antes de «De» no se guarda: abre el plegable y enfoca el campo", async () => {
    const { user, onSubmit } = renderSheet({
      initialData: { ...WITH_APPOINTMENT, appointmentTo: "2027-01-12T13:00" },
    });
    expect(screen.queryByTestId("stop-appointment")).not.toBeInTheDocument();
    // El renglón cerrado no repite la «A» inválida.
    expect(screen.getByText(/Cita: 12 ene, 14:00$/)).toBeInTheDocument();
    await save(user);
    expect(await screen.findByText(copy.toBeforeFrom)).toBeInTheDocument();
    await waitFor(() =>
      expect(document.getElementById("stop-appointmentTo")).toHaveFocus(),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("avisa, sin bloquear, si la llegada estimada es posterior a la cita", async () => {
    const { user, onSubmit } = renderSheet({
      initialData: { ...WITH_APPOINTMENT, estimatedArrival: "2027-01-12T18:00:00" },
    });
    await openContact(user);
    expect(screen.getByText(copy.estimatedAfter)).toBeInTheDocument();
    await user.type(screen.getByLabelText(stopForm.label.contactName), " Z");
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it("con otro domicilio pregunta si la cita sigue vigente", async () => {
    const { user } = renderSheet({
      initialData: WITH_APPOINTMENT,
      addressReplaced: true,
    });
    const card = screen.getByTestId("stop-appointment-review");
    expect(card).toHaveTextContent("Cita: 12 ene, 14:00 a 15:00");
    await user.click(screen.getByRole("button", { name: copy.addressChanged.keep }));
    expect(screen.queryByTestId("stop-appointment-review")).not.toBeInTheDocument();
    expect(screen.getByText(/Cita: 12 ene, 14:00 a 15:00/)).toBeInTheDocument();
  });

  it("«Quitar cita» la quita", async () => {
    const { user } = renderSheet({
      initialData: WITH_APPOINTMENT,
      addressReplaced: true,
    });
    await user.click(screen.getByRole("button", { name: copy.addressChanged.remove }));
    expect(screen.queryByText(/Cita: /)).not.toBeInTheDocument();
  });

  it("con la llegada registrada solo se lee", async () => {
    const { user } = renderSheet({
      initialData: WITH_APPOINTMENT,
      appointmentLocked: true,
    });
    await openContact(user);
    expect(section().getByText(copy.locked)).toBeInTheDocument();
    expect(time("From")).toBeNull();
  });

  it("quien no recibe la cita no ve la sección; sin cambiar de domicilio no pregunta", async () => {
    const { user } = renderSheet({
      initialData: WITH_APPOINTMENT,
      showAppointment: false,
    });
    await openContact(user);
    expect(screen.queryByTestId("stop-appointment")).not.toBeInTheDocument();
    expect(screen.queryByTestId("stop-appointment-review")).not.toBeInTheDocument();
    expect(screen.queryByText(/Cita: /)).not.toBeInTheDocument();
  });

  it("en el origen la ayuda no habla de llegada estimada", async () => {
    const { user } = renderSheet({
      initialData: {
        ...DESTINATION_READY,
        stopCategory: "origin",
        stopType: ["origin", "pickup"],
      },
    });
    await openContact(user);
    expect(section().getByText(copy.helpOrigin)).toBeInTheDocument();
  });
});
