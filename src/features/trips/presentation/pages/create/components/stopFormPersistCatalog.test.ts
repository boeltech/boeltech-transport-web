import { describe, expect, it, vi } from "vitest";

import type { StopFormData } from "./stopDialogAddressMapper";
import {
  resolveUnifiedCatalogId,
  stripNonUuidCatalogIds,
  submitStopThenCreateCatalog,
  withUnifiedCatalogIds,
} from "./stopFormPersistCatalog";

const CREATED_ID = "6cc9d220-c5a4-4671-9f52-68f0af3b32a8";

function basePayload(over: Partial<StopFormData> = {}): StopFormData {
  return {
    stopCategory: "destination",
    locationName: "FC Juárez",
    street: "Av. Tecnológico",
    exteriorNumber: "100",
    postalCode: "32310",
    satStateCode: "CHH",
    satMunicipalityCode: "037",
    latitude: 31.69,
    longitude: -106.42,
    sourceAddressId: "draft-endpoint",
    clientAddressId: "",
    clientId: "cli-1",
    ...over,
  };
}

describe("resolveUnifiedCatalogId", () => {
  it("returns the first UUID among candidates", () => {
    expect(
      resolveUnifiedCatalogId("draft-endpoint", CREATED_ID, "mapbox.place.x"),
    ).toBe(CREATED_ID);
  });

  it("returns undefined when none are unified UUIDs", () => {
    expect(resolveUnifiedCatalogId("draft-endpoint", "mapbox.place.x")).toBeUndefined();
  });
});

describe("stripNonUuidCatalogIds", () => {
  it("clears draft-endpoint and Mapbox-like ids", () => {
    const next = stripNonUuidCatalogIds(
      basePayload({
        sourceAddressId: "mapbox.place.abc",
        clientAddressId: "temp-1",
      }),
    );
    expect(next.sourceAddressId).toBe("");
    expect(next.clientAddressId).toBe("");
  });

  it("keeps unified UUIDs", () => {
    const next = stripNonUuidCatalogIds(
      basePayload({
        sourceAddressId: CREATED_ID,
        clientAddressId: CREATED_ID,
      }),
    );
    expect(next.sourceAddressId).toBe(CREATED_ID);
    expect(next.clientAddressId).toBe(CREATED_ID);
  });
});

describe("withUnifiedCatalogIds", () => {
  it("sets sourceAddressId and clientAddressId to created UUID", () => {
    const linked = withUnifiedCatalogIds(basePayload(), CREATED_ID, "cli-1");
    expect(linked.sourceAddressId).toBe(CREATED_ID);
    expect(linked.clientAddressId).toBe(CREATED_ID);
    expect(linked.addressId).toBe(CREATED_ID);
    expect(linked.clientId).toBe("cli-1");
  });
});

describe("submitStopThenCreateCatalog", () => {
  it("calls onSubmit before createCatalog and links created UUID", async () => {
    const order: string[] = [];
    const onSubmit = vi.fn(async (payload: StopFormData) => {
      order.push("submit");
      expect(payload.sourceAddressId).toBe("");
      expect(payload.clientAddressId).toBe("");
    });
    const createCatalog = vi.fn(async () => {
      order.push("create");
      return { id: CREATED_ID };
    });

    const result = await submitStopThenCreateCatalog({
      payload: basePayload({ sourceAddressId: "draft-endpoint" }),
      sessionCreatedId: null,
      wantsCreate: true,
      createClientId: "cli-1",
      onSubmit,
      createCatalog,
    });

    expect(order).toEqual(["submit", "create"]);
    expect(result.created).toBe(true);
    expect(result.sessionCreatedId).toBe(CREATED_ID);
    expect(result.createError).toBeUndefined();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(createCatalog).toHaveBeenCalledTimes(1);
  });

  it("does not create when PUT/onSubmit fails", async () => {
    const createCatalog = vi.fn(async () => ({ id: CREATED_ID }));
    const onSubmit = vi.fn(async () => {
      throw new Error("VALIDATION_ERROR");
    });

    await expect(
      submitStopThenCreateCatalog({
        payload: basePayload(),
        sessionCreatedId: null,
        wantsCreate: true,
        createClientId: "cli-1",
        onSubmit,
        createCatalog,
      }),
    ).rejects.toThrow("VALIDATION_ERROR");

    expect(createCatalog).not.toHaveBeenCalled();
  });

  it("skips create when session already has catalog UUID (no duplicate)", async () => {
    const createCatalog = vi.fn(async () => ({ id: CREATED_ID }));
    const onSubmit = vi.fn(async (payload: StopFormData) => {
      expect(payload.sourceAddressId).toBe(CREATED_ID);
      expect(payload.clientAddressId).toBe(CREATED_ID);
    });

    const result = await submitStopThenCreateCatalog({
      payload: basePayload({ sourceAddressId: "draft-endpoint" }),
      sessionCreatedId: CREATED_ID,
      wantsCreate: true,
      createClientId: "cli-1",
      onSubmit,
      createCatalog,
    });

    expect(createCatalog).not.toHaveBeenCalled();
    expect(result.created).toBe(false);
    expect(result.sessionCreatedId).toBe(CREATED_ID);
  });

  it("skips create when payload already has unified clientAddressId", async () => {
    const createCatalog = vi.fn(async () => ({ id: CREATED_ID }));
    const onSubmit = vi.fn(async () => undefined);

    const result = await submitStopThenCreateCatalog({
      payload: basePayload({
        sourceAddressId: "mapbox.place.x",
        clientAddressId: CREATED_ID,
      }),
      sessionCreatedId: null,
      wantsCreate: true,
      createClientId: "cli-1",
      onSubmit,
      createCatalog,
    });

    expect(createCatalog).not.toHaveBeenCalled();
    expect(result.created).toBe(false);
    expect(result.sessionCreatedId).toBe(CREATED_ID);
  });

  it("surfaces createError without failing persist when catalog create fails", async () => {
    const onSubmit = vi.fn(async () => undefined);
    const createCatalog = vi.fn(async () => {
      throw new Error("create failed");
    });

    const result = await submitStopThenCreateCatalog({
      payload: basePayload(),
      sessionCreatedId: null,
      wantsCreate: true,
      createClientId: "cli-1",
      onSubmit,
      createCatalog,
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(result.created).toBe(false);
    expect(result.createError).toBeInstanceOf(Error);
    expect((result.createError as Error).message).toBe("create failed");
  });

  it("does not create when wantsCreate is false", async () => {
    const createCatalog = vi.fn(async () => ({ id: CREATED_ID }));
    await submitStopThenCreateCatalog({
      payload: basePayload(),
      sessionCreatedId: null,
      wantsCreate: false,
      createClientId: "cli-1",
      onSubmit: vi.fn(async () => undefined),
      createCatalog,
    });
    expect(createCatalog).not.toHaveBeenCalled();
  });
});
