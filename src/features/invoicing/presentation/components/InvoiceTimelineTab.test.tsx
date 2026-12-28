import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { InvoiceTimelineTab } from "./InvoiceTimelineTab";

describe("InvoiceTimelineTab · intento sin timbrar (HS-45)", () => {
  it.each([
    ["CP_ROUTE_VALIDATION_FAILED", null, "Timbrado detenido antes de enviarse"],
    ["SUBSCRIPTION_INACTIVE", null, "Timbrado detenido antes de enviarse"],
    ["PAC_VALIDATION_ERROR", "CFDI40143", "Intento de timbrado rechazado"],
    ["PAC_CONFIG_ERROR", null, "Intento de timbrado sin completar"],
    [null, null, "Intento de timbrado sin completar"],
  ])("%s", (satCode, pacCode, title) => {
    render(
      <InvoiceTimelineTab
        events={[
          {
            type: "stamp_attempt",
            at: "2026-12-28T18:00:00.000Z",
            by: null,
            byName: null,
            detail: { outcome: "rejected", sat_code: satCode, pac_code: pacCode },
          },
        ]}
      />,
    );
    expect(screen.getByText(title)).toBeInTheDocument();
  });
});
