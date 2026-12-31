import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";

import { estimateRoadDistanceKm } from "@shared/utils/geoUtils";

import { tripDetailCopy } from "../../copy";
import { TripStopSearchConfirmSheet } from "./TripStopSearchConfirmSheet";

const copy = tripDetailCopy.route;

vi.mock("../../pages/create/components/StopFormSheet", () => ({
  StopFormSheet: ({
    open,
    heading,
    primaryActionLabel,
    consequences,
    selectionConfirm,
    hideChromeHeader,
    variant,
    anatomy,
    onChangeLocation,
    addressReplaced,
    initialData,
  }: {
    open: boolean;
    heading?: string;
    primaryActionLabel?: string;
    consequences?:
      | ReactNode
      | ((live: {
          locationName: string;
          latitude: number | null;
          longitude: number | null;
          street?: string | null;
          postalCode?: string | null;
          satCountryCode?: string | null;
          satStateCode?: string | null;
          satMunicipalityCode?: string | null;
          exteriorNumber?: string | null;
          isDirty?: boolean;
        }) => ReactNode);
    selectionConfirm?: string;
    hideChromeHeader?: boolean;
    variant?: string;
    anatomy?: string;
    onChangeLocation?: (appointment: { appointmentFrom?: string }) => void;
    addressReplaced?: boolean;
    initialData?: {
      appointmentFrom?: string;
      locationName?: string;
      latitude?: number | null;
      longitude?: number | null;
      street?: string | null;
      postalCode?: string | null;
      satCountryCode?: string | null;
      satStateCode?: string | null;
      satMunicipalityCode?: string | null;
      exteriorNumber?: string | null;
    };
  }) => {
    const [contactDirty, setContactDirty] = useState(false);
    if (!open) return null;
    const box =
      typeof consequences === "function"
        ? consequences({
            locationName: initialData?.locationName ?? "",
            latitude: initialData?.latitude ?? null,
            longitude: initialData?.longitude ?? null,
            street: initialData?.street ?? null,
            postalCode: initialData?.postalCode ?? null,
            satCountryCode: initialData?.satCountryCode ?? null,
            satStateCode: initialData?.satStateCode ?? null,
            satMunicipalityCode: initialData?.satMunicipalityCode ?? null,
            exteriorNumber: initialData?.exteriorNumber ?? null,
            isDirty: contactDirty,
          })
        : consequences;
    return (
      <div
        data-testid="stop-form-inner"
        data-selection-confirm={selectionConfirm}
        data-hide-header={hideChromeHeader ? "true" : "false"}
        data-variant={variant ?? "sheet"}
        data-anatomy={anatomy ?? "cards"}
        data-appointment={initialData?.appointmentFrom ?? ""}
        data-address-replaced={String(addressReplaced)}
      >
        <span>{heading}</span>
        <span>{primaryActionLabel}</span>
        {onChangeLocation ? (
          <button type="button" 
            onClick={() =>
              onChangeLocation({ appointmentFrom: initialData?.appointmentFrom })
            }
          >
            {copy.action.changeLocation}
          </button>
        ) : null}
        <button type="button" onClick={() => setContactDirty(true)}>
          sim-contact-dirty
        </button>
        {box}
      </div>
    );
  },
}));

const PICK_TECNOLOGICO = {
  locationName: "Tecnológico Santa Fe",
  street: "Av Santa Fe",
  exteriorNumber: "100",
  postalCode: "01376",
  latitude: 19.36,
  longitude: -99.26,
};

vi.mock("@shared/ui/location", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/location")>();
  return {
    ...actual,
    LocationPicker: ({
      onSelect,
      ariaLabel,
    }: {
      onSelect: (value: import("@shared/ui/location").LocationValue) => void;
      ariaLabel?: string;
    }) => (
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => onSelect(PICK_TECNOLOGICO)}
      >
        pick-map-result
      </button>
    ),
  };
});

describe("TripStopSearchConfirmSheet F9c", () => {
  it("mounts Sheet overlay with ctx and Usar CTA; no stepper on Confirmar (D3)", () => {
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="confirm"
        category="destination"
        heading={copy.panel.chooseDestination}
        contextLine={copy.panel.contextLine("TR-001", 2, 2, copy.panel.roleDestination)}
        consequenceFromLabel="CEDIS Norte"
        consequenceNeighborLatitude={25.7}
        consequenceNeighborLongitude={-100.3}
        initialData={{
          stopCategory: "destination",
          stopType: ["destination", "delivery"],
          locationName: "Soriana Hiper",
          latitude: 25.54,
          longitude: -103.42,
        }}
      />,
    );

    const panel = screen.getByTestId("trip-stop-search-confirm-panel");
    expect(panel).toHaveAttribute("data-step", "confirm");
    expect(panel).toHaveAttribute("data-variant", "sheet");
    expect(panel.className).toMatch(/sm:max-w-xl/);
    expect(panel.className).toMatch(/md:max-w-2xl/);
    expect(panel.className).toMatch(/overflow-hidden/);
    expect(panel.className).toMatch(/h-full/);
    expect(panel.className).toMatch(/flex-col/);
    expect(panel.closest('[role="dialog"]')).not.toBeNull();
    expect(screen.getByTestId("trip-stop-panel-context")).toHaveTextContent(
      "TR-001 · parada 2 de 2 · Entrega",
    );
    expect(screen.queryByTestId("trip-stop-panel-stepper")).not.toBeInTheDocument();
    expect(screen.getByTestId("stop-form-inner")).toHaveAttribute(
      "data-selection-confirm",
      "immediate",
    );
    expect(screen.getByTestId("stop-form-inner")).toHaveAttribute(
      "data-variant",
      "inline",
    );
    expect(screen.getByTestId("stop-form-inner")).toHaveAttribute(
      "data-hide-header",
      "true",
    );
    expect(screen.getByTestId("stop-form-inner")).toHaveAttribute(
      "data-anatomy",
      "flat",
    );
    expect(screen.getByText(copy.panel.useAsDestination)).toBeInTheDocument();
    expect(
      screen.getByTestId("trip-stop-confirm-consequences"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Confirmar ubicación")).not.toBeInTheDocument();
    expect(
      screen.queryByText(copy.hint.routeSavedVsCartaPorte),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.action.changeLocation }),
    ).toBeInTheDocument();
  });

  it("al editar guarda la parada; cambiar de lugar conserva la cita y lo avisa", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        mode="edit"
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        category="destination"
        initialData={{
          stopCategory: "destination",
          stopType: ["destination", "delivery"],
          locationName: "Soriana Hiper",
          appointmentFrom: "2027-01-12T11:00",
        }}
      />,
    );
    expect(screen.getByText("Guardar parada")).toBeInTheDocument();
    expect(screen.queryByText(copy.panel.useAsDestination)).not.toBeInTheDocument();
    expect(screen.getByTestId("stop-form-inner")).toHaveAttribute(
      "data-address-replaced",
      "false",
    );

    await user.click(screen.getByRole("button", { name: copy.action.changeLocation }));
    await user.click(screen.getByText("pick-map-result"));
    const form = screen.getByTestId("stop-form-inner");
    expect(form).toHaveAttribute("data-appointment", "2027-01-12T11:00");
    expect(form).toHaveAttribute("data-address-replaced", "true");
  });

  it("shows the Buscar→Confirmar stepper only while searching (D3)", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="search"
        category="destination"
      />,
    );

    expect(screen.getByTestId("trip-stop-panel-stepper")).toBeInTheDocument();
    expect(screen.queryByTestId("stop-form-inner")).not.toBeInTheDocument();

    await user.click(screen.getByText("pick-map-result"));

    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "confirm",
    );
    expect(screen.queryByTestId("trip-stop-panel-stepper")).not.toBeInTheDocument();
    expect(screen.getByTestId("stop-form-inner")).toHaveAttribute(
      "data-anatomy",
      "flat",
    );
  });

  it("shows stepper on Agregar escala Buscar and hides it on Confirmar", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="search"
        category="waypoint"
        mode="create"
        heading={copy.panel.addWaypointTitle}
      />,
    );

    expect(screen.getByTestId("trip-stop-panel-stepper")).toBeInTheDocument();
    expect(
      screen.getByText(copy.composer.waypointOperationQuestion),
    ).toBeInTheDocument();

    await user.click(screen.getByText("pick-map-result"));

    expect(screen.queryByTestId("trip-stop-panel-stepper")).not.toBeInTheDocument();
    expect(screen.getByTestId("stop-form-inner")).toBeInTheDocument();
  });

  it("search pick advances to Confirmar in the same Sheet", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="search"
        category="destination"
      />,
    );

    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "search",
    );
    await user.click(screen.getByText("pick-map-result"));
    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "confirm",
    );
    expect(screen.getByTestId("stop-form-inner")).toBeInTheDocument();
    expect(screen.getByTestId("trip-stop-search-confirm-panel").closest('[role="dialog"]')).not.toBeNull();
  });

  it("Cambiar returns from Confirmar to Buscar in the same Sheet", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="confirm"
        category="origin"
        initialData={{
          stopCategory: "origin",
          stopType: ["origin", "pickup"],
          locationName: "CEDIS",
        }}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.changeLocation }),
    );
    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "search",
    );
  });
});

describe("TripStopSearchConfirmSheet F9d", () => {
  it("keeps Confirmar after re-render with a new initialData object", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onSubmit = vi.fn();
    const { rerender } = render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialStep="search"
        category="origin"
        initialData={{
          stopCategory: "origin",
          stopType: ["origin", "pickup"],
        }}
      />,
    );

    await user.click(screen.getByText("pick-map-result"));
    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "confirm",
    );

    rerender(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialStep="search"
        category="origin"
        initialData={{
          stopCategory: "origin",
          stopType: ["origin", "pickup"],
          locationName: "objeto-nuevo-del-padre",
        }}
      />,
    );

    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "confirm",
    );
    expect(screen.getByTestId("stop-form-inner")).toBeInTheDocument();
  });

  it("reseeds to initialStep when reopened after close", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onSubmit = vi.fn();
    const { rerender } = render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialStep="search"
        category="origin"
      />,
    );

    await user.click(screen.getByText("pick-map-result"));
    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "confirm",
    );

    rerender(
      <TripStopSearchConfirmSheet
        open={false}
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialStep="search"
        category="origin"
      />,
    );
    rerender(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialStep="search"
        category="origin"
      />,
    );

    expect(screen.getByTestId("trip-stop-search-confirm-panel")).toHaveAttribute(
      "data-step",
      "search",
    );
  });
});

describe("TripStopSearchConfirmSheet F9i consecuencias reactivas", () => {
  const vortice = { lat: 19.43, lng: -99.13 };

  it("edit origen + pick: bloque muestra draft → vecino; km ≠ total stale", async () => {
    const user = userEvent.setup();
    const staleTotalKm = 222;
    const expectedKm = estimateRoadDistanceKm(
      PICK_TECNOLOGICO.latitude,
      PICK_TECNOLOGICO.longitude,
      vortice.lat,
      vortice.lng,
    );
    expect(expectedKm).not.toBeNull();
    expect(Math.round(expectedKm!)).not.toBe(staleTotalKm);

    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="confirm"
        category="origin"
        mode="edit"
        heading="Editar parada 1"
        consequenceToLabel="Vórtice"
        consequenceNeighborLatitude={vortice.lat}
        consequenceNeighborLongitude={vortice.lng}
        initialData={{
          stopCategory: "origin",
          stopType: ["origin", "pickup"],
          locationName: "Amazon México",
          latitude: 19.4,
          longitude: -99.2,
        }}
      />,
    );

    const before = screen.getByTestId("trip-stop-confirm-consequences");
    expect(before).toHaveTextContent("Amazon México → Vórtice");
    expect(before).not.toHaveTextContent(String(staleTotalKm));

    await user.click(
      screen.getByRole("button", { name: copy.action.changeLocation }),
    );
    await user.click(screen.getByText("pick-map-result"));

    const after = screen.getByTestId("trip-stop-confirm-consequences");
    expect(after).toHaveTextContent("Tecnológico Santa Fe → Vórtice");
    expect(after).not.toHaveTextContent("Amazon México");
    expect(after).not.toHaveTextContent(String(staleTotalKm));
    expect(after).toHaveTextContent(
      copy.panel.consequenceDistance(
        expectedKm!.toLocaleString("es-MX", { maximumFractionDigits: 0 }),
      ),
    );
  });

  it("sin coords de vecino: pending sin cifra stale (D-EP-4)", () => {
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="confirm"
        category="origin"
        consequenceToLabel="Vórtice"
        initialData={{
          stopCategory: "origin",
          stopType: ["origin", "pickup"],
          locationName: "Tecnológico Santa Fe",
          latitude: 19.36,
          longitude: -99.26,
        }}
      />,
    );

    const box = screen.getByTestId("trip-stop-confirm-consequences");
    expect(box).toHaveTextContent("Tecnológico Santa Fe → Vórtice");
    expect(box).toHaveTextContent(copy.panel.consequenceDistancePending);
    expect(box).not.toHaveTextContent("222");
    expect(box.textContent).not.toMatch(/\d+\s*km/);
  });

  it("create Cambiar destino (F9f): pick actualiza …→ draft", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="search"
        category="destination"
        mode="create"
        consequenceFromLabel="Amazon México"
        consequenceNeighborLatitude={19.4}
        consequenceNeighborLongitude={-99.2}
      />,
    );

    await user.click(screen.getByText("pick-map-result"));

    const box = screen.getByTestId("trip-stop-confirm-consequences");
    expect(box).toHaveTextContent("Amazon México → Tecnológico Santa Fe");
    expect(box).not.toHaveTextContent("Bambú");
  });

  it("edit solo contacto: Al guardar · La ruta y la distancia no cambian (D6)", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="confirm"
        category="destination"
        mode="edit"
        heading="Editar parada 2"
        consequenceFromLabel="CEDIS Norte"
        consequenceNeighborLatitude={25.7}
        consequenceNeighborLongitude={-100.3}
        initialData={{
          stopCategory: "destination",
          stopType: ["destination", "delivery"],
          locationName: "Soriana Hiper",
          street: "Av Constitución",
          exteriorNumber: "100",
          postalCode: "64000",
          satCountryCode: "MEX",
          satStateCode: "NLE",
          satMunicipalityCode: "039",
          latitude: 25.54,
          longitude: -103.42,
        }}
      />,
    );

    const before = screen.getByTestId("trip-stop-confirm-consequences");
    expect(before).toHaveTextContent(copy.panel.consequencesTitleDestination);
    expect(before).not.toHaveTextContent(copy.panel.routeUnchanged);
    expect(
      screen.queryByText(copy.hint.routeSavedVsCartaPorte),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "sim-contact-dirty" }));

    const after = screen.getByTestId("trip-stop-confirm-consequences");
    expect(after).toHaveTextContent(copy.panel.consequencesTitleSave);
    expect(after).toHaveTextContent(copy.panel.routeUnchanged);
    expect(after).not.toHaveTextContent("Soriana Hiper →");
  });

  it("edit con lugar nuevo vuelve a las viñetas F9i (D-EP-7)", async () => {
    const user = userEvent.setup();
    render(
      <TripStopSearchConfirmSheet
        open
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        initialStep="confirm"
        category="origin"
        mode="edit"
        heading="Editar parada 1"
        consequenceToLabel="Vórtice"
        consequenceNeighborLatitude={19.43}
        consequenceNeighborLongitude={-99.13}
        initialData={{
          stopCategory: "origin",
          stopType: ["origin", "pickup"],
          locationName: "Amazon México",
          street: "Av Santa Fe",
          postalCode: "01376",
          satCountryCode: "MEX",
          satStateCode: "CMX",
          satMunicipalityCode: "010",
          latitude: 19.4,
          longitude: -99.2,
        }}
      />,
    );

    await user.click(screen.getByRole("button", { name: "sim-contact-dirty" }));
    expect(screen.getByTestId("trip-stop-confirm-consequences")).toHaveTextContent(
      copy.panel.routeUnchanged,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.changeLocation }),
    );
    await user.click(screen.getByText("pick-map-result"));

    const after = screen.getByTestId("trip-stop-confirm-consequences");
    expect(after).toHaveTextContent("Tecnológico Santa Fe → Vórtice");
    expect(after).not.toHaveTextContent(copy.panel.routeUnchanged);
  });
});
