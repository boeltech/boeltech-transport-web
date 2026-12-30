import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { monitoringCopy } from "../copy/monitoringCopy";
import { LinkGpsDeviceSheet } from "./LinkGpsDeviceSheet";

const mockLink = vi.fn();
const mockToast = vi.fn();

vi.mock("@features/monitoring/infrastructure", () => ({
  monitoringApi: {
    linkGpsDevice: (...args: unknown[]) => mockLink(...args),
  },
}));

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: mockToast }),
}));

function renderSheet() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <LinkGpsDeviceSheet
        vehicleId="v-1"
        vehicleLabel="T-001"
        open
        onOpenChange={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

const IMEI = "860012345678901";

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  model: string = monitoringCopy.linkSheet.modelOptions.FMC130,
) {
  await user.type(screen.getByLabelText(/IMEI/i), IMEI);
  await user.click(
    screen.getByRole("combobox", { name: /modelo del dispositivo/i }),
  );
  await user.click(await screen.findByRole("option", { name: model }));
  await user.click(
    screen.getByRole("button", { name: monitoringCopy.linkSheet.submit }),
  );
}

describe("LinkGpsDeviceSheet — F4.3 copy", () => {
  beforeAll(() => {
    // Radix Select necesita pointer capture; jsdom no lo trae.
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
  });

  beforeEach(() => {
    mockLink.mockReset();
    mockToast.mockReset();
  });

  it("success toast mentions auto-create / first signal", async () => {
    mockLink.mockResolvedValue({
      data: {
        id: "link-1",
        vehicleId: "v-1",
        imei: IMEI,
        traccarDeviceId: "42",
        linkedAt: "2026-11-13T12:00:00Z",
        linkedByName: null,
      },
      message: "ok",
    });
    const user = userEvent.setup();
    renderSheet();

    await fillAndSubmit(user);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: monitoringCopy.linkSheet.success,
          description: monitoringCopy.linkSheet.successDescription,
          variant: "success",
        }),
      );
    });
  });

  it("keeps GPS_IMEI_NOT_IN_TRACCAR message when auto-create is off", async () => {
    mockLink.mockRejectedValue(
      new ApiError("missing", 422, "GPS_IMEI_NOT_IN_TRACCAR"),
    );
    const user = userEvent.setup();
    renderSheet();

    await fillAndSubmit(user);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: monitoringCopy.linkSheet.errorNotInTraccar,
          variant: "error",
        }),
      );
    });
  });

  it("maps MODULE_NOT_ENTITLED to complemento no contratado (no paywall)", async () => {
    mockLink.mockRejectedValue(
      new ApiError("forbidden", 403, "MODULE_NOT_ENTITLED"),
    );
    const user = userEvent.setup();
    renderSheet();

    await fillAndSubmit(user);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: monitoringCopy.linkSheet.errorNotEntitled,
          variant: "error",
        }),
      );
    });
    expect(monitoringCopy.linkSheet.errorNotEntitled).toMatch(
      /complemento.*no está contratado/i,
    );
    expect(monitoringCopy.linkSheet.errorNotEntitled).not.toMatch(
      /comprar|precio|upgrade|API/i,
    );
  });

  it.each([
    ["FMC130", monitoringCopy.linkSheet.modelOptions.FMC130],
    ["other", monitoringCopy.linkSheet.modelOptions.other],
  ])("sends the chosen model: %s", async (deviceModel, label) => {
    mockLink.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderSheet();

    await fillAndSubmit(user, label);

    await waitFor(() => {
      expect(mockLink).toHaveBeenCalledWith("v-1", { imei: IMEI, deviceModel });
    });
  });

  it("asks for the model before linking", async () => {
    const user = userEvent.setup();
    renderSheet();

    await user.type(screen.getByLabelText(/IMEI/i), IMEI);
    await user.click(
      screen.getByRole("button", { name: monitoringCopy.linkSheet.submit }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      monitoringCopy.linkSheet.modelRequired,
    );
    expect(mockLink).not.toHaveBeenCalled();
  });

  it("maps GPS_IMEI_UNAVAILABLE without hinting at another company", async () => {
    mockLink.mockRejectedValue(
      new ApiError("conflict", 409, "GPS_IMEI_UNAVAILABLE"),
    );
    const user = userEvent.setup();
    renderSheet();

    await fillAndSubmit(user);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: monitoringCopy.linkSheet.errorImeiUnavailable,
          variant: "error",
        }),
      );
    });
    expect(monitoringCopy.linkSheet.errorImeiUnavailable).not.toMatch(
      /empresa|cliente|asignado|otr[ao]/i,
    );
  });
});
