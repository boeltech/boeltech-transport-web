import { describe, expect, it } from "vitest";
import { resolveInvoicesWorkbenchBucket } from "./invoicesWorkbenchConfig";

describe("resolveInvoicesWorkbenchBucket (W10)", () => {
  it("?bucket=issued activa Vigentes", () => {
    expect(resolveInvoicesWorkbenchBucket("issued")).toBe("vigentes");
    expect(resolveInvoicesWorkbenchBucket("stamped")).toBe("vigentes");
  });

  it("alias draft → drafts", () => {
    expect(resolveInvoicesWorkbenchBucket("draft")).toBe("drafts");
  });

  it("respeta un bucket válido", () => {
    expect(resolveInvoicesWorkbenchBucket("vigentes")).toBe("vigentes");
  });
});
