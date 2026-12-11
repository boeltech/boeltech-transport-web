import { describe, expect, it } from "vitest";
import {
  MAPBOX_STYLE_DARK,
  MAPBOX_STYLE_LIGHT,
  resolveMapboxStaticStyleId,
  resolveMapboxStyle,
} from "./mapboxStyles";

describe("resolveMapboxStyle", () => {
  it("returns light style for light theme", () => {
    expect(resolveMapboxStyle("light")).toBe(MAPBOX_STYLE_LIGHT);
  });

  it("returns dark style for dark theme", () => {
    expect(resolveMapboxStyle("dark")).toBe(MAPBOX_STYLE_DARK);
  });
});

describe("resolveMapboxStaticStyleId", () => {
  it("returns streets Static segment for light theme", () => {
    expect(resolveMapboxStaticStyleId("light")).toBe("mapbox/streets-v12");
  });

  it("returns dark Static segment for dark theme", () => {
    expect(resolveMapboxStaticStyleId("dark")).toBe("mapbox/dark-v11");
  });

  it("stays aligned with resolveMapboxStyle style ids", () => {
    for (const theme of ["light", "dark"] as const) {
      const styleUrl = resolveMapboxStyle(theme);
      const staticId = resolveMapboxStaticStyleId(theme);
      expect(styleUrl).toBe(`mapbox://styles/${staticId}`);
    }
  });
});
