import { describe, expect, it } from "vitest";
import { formatPacProviderName } from "./formatPacProviderName";

describe("formatPacProviderName", () => {
  it("capitalizes finkok", () => {
    expect(formatPacProviderName("finkok")).toBe("Finkok");
    expect(formatPacProviderName("FINKOK")).toBe("Finkok");
  });

  it("returns em dash when empty", () => {
    expect(formatPacProviderName(null)).toBe("—");
    expect(formatPacProviderName("")).toBe("—");
  });
});
