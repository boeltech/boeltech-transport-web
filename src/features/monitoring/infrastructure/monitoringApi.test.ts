import { describe, expect, it, vi } from "vitest";

const { postMock } = vi.hoisted(() => ({ postMock: vi.fn() }));

vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: { post: postMock },
}));

import { monitoringApi } from "./monitoringApi";

describe("monitoringApi.linkGpsDevice", () => {
  it("sends device_model in snake_case", async () => {
    postMock.mockResolvedValue({ data: {} });

    await monitoringApi.linkGpsDevice("v-1", {
      imei: "860012345678901",
      deviceModel: "FMC130",
    });

    expect(postMock).toHaveBeenCalledWith("/vehicles/v-1/gps/device", {
      imei: "860012345678901",
      device_model: "FMC130",
    });
  });
});
