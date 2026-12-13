import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { resolveMapboxToSat } from "@shared/geolocation/addressResolver";

import { LocationSheet } from "./LocationSheet";
import { LOCATION_FIELD_COPY } from "./locationFieldCopy";

vi.mock("@shared/geolocation/addressResolver", () => ({
  resolveMapboxToSat: vi.fn(),
}));

vi.mock("@shared/ui/address-input/AddressGeolocationPanel", () => ({
  default: ({
    onCoordinatesChange,
  }: {
    onCoordinatesChange?: (coords: {
      latitude: number;
      longitude: number;
    }) => void;
  }) => (
    <button
      type="button"
      data-testid="geo-panel-move-pin"
      onClick={() =>
        onCoordinatesChange?.({ latitude: 25.79, longitude: -100.19 })
      }
    >
      move-pin
    </button>
  ),
}));

describe("LocationSheet H3", () => {
  beforeEach(() => {
    vi.mocked(resolveMapboxToSat).mockReset();
  });

  it("disables save while resolving SAT", async () => {
    let resolveFn!: (value: unknown) => void;
    vi.mocked(resolveMapboxToSat).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFn = resolve;
        }),
    );

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Bodega",
          postalCode: "66600",
          street: "Av Industria",
          exteriorNumber: "120",
        }}
        onSave={vi.fn()}
        showMap={false}
      />,
    );

    const save = screen.getByRole("button", { name: LOCATION_FIELD_COPY.save });
    await waitFor(() => {
      expect(save).toBeDisabled();
    });

    resolveFn({
      resolved: { satStateCode: "19", satMunicipalityCode: "006" },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    await waitFor(() => {
      expect(save).not.toBeDisabled();
    });
  });

  it("does not overwrite user neighborhood when it differs from last auto", async () => {
    const user = userEvent.setup();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: {
        satStateCode: "19",
        satMunicipalityCode: "006",
        neighborhoodName: "Centro",
        satNeighborhoodCode: "0002",
      },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    const onSave = vi.fn();
    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Bodega",
          postalCode: "66600",
          street: "Av Industria",
          exteriorNumber: "120",
          neighborhoodName: "Parque Industrial",
          satNeighborhoodCode: "0001",
          satStateCode: "19",
          satMunicipalityCode: "006",
        }}
        onSave={onSave}
        showMap={false}
      />,
    );

    await waitFor(() => {
      expect(resolveMapboxToSat).toHaveBeenCalled();
    });

    // Change street to re-trigger resolve; neighborhood should stay user value
    await user.type(
      screen.getByLabelText(LOCATION_FIELD_COPY.streetLabel),
      " Norte",
    );

    await waitFor(() => {
      expect(resolveMapboxToSat.mock.calls.length).toBeGreaterThan(1);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
      ).not.toBeDisabled();
    });

    await user.click(
      screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
    );

    expect(onSave).toHaveBeenCalled();
    const saved = onSave.mock.calls[0]![0];
    expect(saved.neighborhoodName).toBe("Parque Industrial");
    expect(saved.satNeighborhoodCode).toBe("0001");
  });

  it("shows ambiguity alert from satAmbiguities on open", () => {
    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Draft",
          postalCode: "66600",
          satAmbiguities: ["neighborhood"],
        }}
        onSave={vi.fn()}
        showMap={false}
      />,
    );

    expect(
      screen.getByText(LOCATION_FIELD_COPY.ambiguityHint),
    ).toBeInTheDocument();
    expect(LOCATION_FIELD_COPY.ambiguityHint).toMatch(/Completar domicilio/);
  });

  it("hides pin tip when ambiguity banner is shown (D4)", () => {
    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        preferMapPin
        value={{
          locationName: "Draft",
          postalCode: "66600",
          satAmbiguities: ["neighborhood"],
        }}
        onSave={vi.fn()}
        showMap
      />,
    );

    expect(
      screen.getByText(LOCATION_FIELD_COPY.ambiguityHint),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(LOCATION_FIELD_COPY.lowConfidenceSheetHint),
    ).not.toBeInTheDocument();
  });

  it("keeps a stable SAT status slot in the DOM (D2)", () => {
    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{ locationName: "Draft" }}
        onSave={vi.fn()}
        showMap={false}
      />,
    );

    expect(screen.getByTestId("location-sheet-sat-status")).toBeInTheDocument();
  });

  it("debounces SAT resolve while typing street (D3)", async () => {
    const user = userEvent.setup();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: { satStateCode: "19", satMunicipalityCode: "006" },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Bodega",
          postalCode: "66600",
          street: "Av",
        }}
        onSave={vi.fn()}
        showMap={false}
      />,
    );

    await waitFor(
      () => {
        expect(resolveMapboxToSat).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    vi.mocked(resolveMapboxToSat).mockClear();

    await user.type(
      screen.getByLabelText(LOCATION_FIELD_COPY.streetLabel),
      "x",
    );
    expect(resolveMapboxToSat).not.toHaveBeenCalled();

    await waitFor(
      () => {
        expect(resolveMapboxToSat).toHaveBeenCalledTimes(1);
      },
      { timeout: 2000 },
    );
  });

  it("does not pass fabricated 0,0 coordinates to resolver", async () => {
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: { satStateCode: "19" },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Sin coords",
          postalCode: "66600",
        }}
        onSave={vi.fn()}
        showMap={false}
      />,
    );

    await waitFor(() => {
      expect(resolveMapboxToSat).toHaveBeenCalled();
    });

    expect(vi.mocked(resolveMapboxToSat).mock.calls[0]![0].position).toBeNull();
  });

  it("saves manual accuracy after pin move (H6)", async () => {
    const user = userEvent.setup();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: { satStateCode: "19", satMunicipalityCode: "006" },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    const onSave = vi.fn();
    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Pin",
          postalCode: "66600",
          latitude: 25.78,
          longitude: -100.18,
          geocodingAccuracy: "approximate",
        }}
        onSave={onSave}
        showMap
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
      ).not.toBeDisabled();
    });

    await user.click(screen.getByTestId("geo-panel-move-pin"));
    await user.click(
      screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
    );

    expect(onSave).toHaveBeenCalled();
    const saved = onSave.mock.calls[0]![0];
    expect(saved.geocodingAccuracy).toBe("manual");
    expect(saved.latitude).toBe(25.79);
    expect(saved.longitude).toBe(-100.19);
  });

  it("shows neighborhood line without summary card or accuracy badges", async () => {
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: {
        satStateCode: "19",
        satMunicipalityCode: "006",
        neighborhoodName: "Parque Industrial",
        satNeighborhoodCode: "0001",
      },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Bodega",
          postalCode: "66600",
          street: "Av Industria",
          exteriorNumber: "120",
          geocodingAccuracy: "approximate",
          isCartaPorteReady: true,
        }}
        onSave={vi.fn()}
        showMap={false}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Parque Industrial/)).toBeInTheDocument();
    });

    expect(screen.getByText(LOCATION_FIELD_COPY.sheetDescription)).toBeInTheDocument();
    expect(screen.queryByText("Resumen")).not.toBeInTheDocument();
    expect(screen.queryByText("Más detalles")).not.toBeInTheDocument();
    expect(screen.queryByText("Punto aproximado")).not.toBeInTheDocument();
    expect(screen.queryByText(LOCATION_FIELD_COPY.cartaPorteReady)).not.toBeInTheDocument();
  });

  it("keeps satAmbiguities on Usar so consumers can gate Completar domicilio", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: { satStateCode: "22" },
      confidence: "low",
      ambiguities: ["neighborhood", "municipality"],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        value={{
          locationName: "Altea",
          postalCode: "76127",
        }}
        onSave={onSave}
        showMap={false}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(LOCATION_FIELD_COPY.ambiguityHint),
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
    );
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        satAmbiguities: ["neighborhood", "municipality"],
      }),
    );
  });

  it("disables Usar for tripStop when name+CP lack map coordinates", async () => {
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: { satStateCode: "22" },
      confidence: "low",
      ambiguities: ["neighborhood"],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        context="tripStop"
        value={{
          locationName: "Altea",
          postalCode: "76127",
        }}
        onSave={vi.fn()}
        showMap
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
      ).toBeDisabled();
    });
    expect(
      screen.getByText(LOCATION_FIELD_COPY.tripStopUseHint),
    ).toBeInTheDocument();
  });

  it("offers Usar solo como ciudad when tripStop is not put-ready", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onOpenChange = vi.fn();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: {},
      confidence: "low",
      ambiguities: [],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={onOpenChange}
        context="tripStop"
        value={{
          locationName: "Monterrey, N.L.",
          postalCode: "64000",
        }}
        onSave={onSave}
        showMap
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
      ).toBeDisabled();
    });

    await user.click(
      screen.getByRole("button", { name: LOCATION_FIELD_COPY.useAsCityOnly }),
    );
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        locationName: "Monterrey",
        localityName: "Monterrey",
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("disables Usar for tripStop when coords+CP lack satStateCode", async () => {
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: {},
      confidence: "low",
      ambiguities: [],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        context="tripStop"
        value={{
          locationName: "Altea Bodega",
          postalCode: "76127",
          street: "Calle Uno",
          latitude: 20.59,
          longitude: -100.39,
        }}
        onSave={vi.fn()}
        showMap
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
      ).toBeDisabled();
    });
    expect(
      screen.getByText(LOCATION_FIELD_COPY.tripStopUseHint),
    ).toBeInTheDocument();
  });

  it("enables Usar for tripStop with soft neighborhood ambiguity (create-new multi-colonia)", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: { satStateCode: "31" },
      confidence: "medium",
      ambiguities: ["neighborhood"],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        context="tripStop"
        value={{
          locationName: "Nombre Bodega",
          postalCode: "97390",
          street: "Calle 20",
          satStateCode: "31",
          latitude: 20.97,
          longitude: -89.62,
          satAmbiguities: ["neighborhood"],
        }}
        onSave={onSave}
        showMap
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(LOCATION_FIELD_COPY.ambiguityHint),
      ).toBeInTheDocument();
    });

    const save = screen.getByRole("button", {
      name: LOCATION_FIELD_COPY.save,
    });
    await waitFor(() => {
      expect(save).not.toBeDisabled();
    });
    expect(
      screen.queryByText(LOCATION_FIELD_COPY.tripStopUseHint),
    ).not.toBeInTheDocument();

    await user.click(save);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        satAmbiguities: ["neighborhood"],
        satStateCode: "31",
      }),
    );
  });

  it("disables Usar for tripStop when hard municipality ambiguity remains", async () => {
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: { satStateCode: "22" },
      confidence: "medium",
      ambiguities: ["municipality"],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        context="tripStop"
        value={{
          locationName: "Altea Bodega",
          postalCode: "76127",
          street: "Calle Uno",
          satStateCode: "22",
          latitude: 20.59,
          longitude: -100.39,
          satAmbiguities: ["municipality"],
        }}
        onSave={vi.fn()}
        showMap
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: LOCATION_FIELD_COPY.save }),
      ).toBeDisabled();
    });
    expect(
      screen.getByText(LOCATION_FIELD_COPY.tripStopUseHint),
    ).toBeInTheDocument();
  });

  it("clears stale satAmbiguities when resolve returns empty list", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: {
        satStateCode: "22",
        satMunicipalityCode: "014",
        neighborhoodName: "Centro",
      },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        context="tripStop"
        value={{
          locationName: "Altea Bodega",
          postalCode: "76127",
          street: "Calle Uno",
          satStateCode: "22",
          latitude: 20.59,
          longitude: -100.39,
          satAmbiguities: ["neighborhood", "municipality"],
        }}
        onSave={onSave}
        showMap
      />,
    );

    await waitFor(() => {
      expect(
        screen.queryByText(LOCATION_FIELD_COPY.ambiguityHint),
      ).not.toBeInTheDocument();
    });

    const save = screen.getByRole("button", {
      name: LOCATION_FIELD_COPY.save,
    });
    await waitFor(() => {
      expect(save).not.toBeDisabled();
    });
    await user.click(save);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        satAmbiguities: undefined,
      }),
    );
  });

  it("enables Usar for tripStop when put-ready (coords, CP, estado SAT, sin ambigüedades)", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    vi.mocked(resolveMapboxToSat).mockResolvedValue({
      resolved: {
        satStateCode: "22",
        satMunicipalityCode: "014",
        neighborhoodName: "Centro",
      },
      confidence: "high",
      ambiguities: [],
      mapboxLabel: "",
    });

    render(
      <LocationSheet
        open
        onOpenChange={vi.fn()}
        context="tripStop"
        value={{
          locationName: "Altea",
          postalCode: "76127",
          street: "Calle Uno",
          satStateCode: "22",
          latitude: 20.59,
          longitude: -100.39,
        }}
        onSave={onSave}
        showMap
      />,
    );

    const save = screen.getByRole("button", {
      name: LOCATION_FIELD_COPY.save,
    });
    await waitFor(() => {
      expect(save).not.toBeDisabled();
    });
    await user.click(save);
    expect(onSave).toHaveBeenCalled();
  });
});