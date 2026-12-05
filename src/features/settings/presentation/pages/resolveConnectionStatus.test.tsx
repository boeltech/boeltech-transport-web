import { describe, expect, it } from "vitest";
import { resolveConnectionStatus } from "./BillingSettingsPage";

describe("resolveConnectionStatus (A7)", () => {
  it("sin prueba manual usa preparation.pac_ping", () => {
    expect(resolveConnectionStatus(undefined, "ok")).toBe("ready");
    expect(resolveConnectionStatus(undefined, "fail")).toBe("pending");
    expect(resolveConnectionStatus(undefined, undefined)).toBe("unknown");
  });

  it("la prueba manual manda", () => {
    expect(resolveConnectionStatus(false, "ok")).toBe("pending");
    expect(resolveConnectionStatus(true, "fail")).toBe("ready");
  });
});
