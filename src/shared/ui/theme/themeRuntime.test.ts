import { describe, expect, it } from "vitest";
import {
  cycleThemeMode,
  isLightFirstPath,
  isLightOnlyPath,
  parseStoredThemeMode,
  resolveThemeMode,
  THEME_DEFAULT_MODE,
  THEME_MODE_CYCLE,
  THEME_STORAGE_KEY,
} from "./themeRuntime";

describe("themeRuntime", () => {
  it("isLightFirstPath covers public access only, same list as index.html", async () => {
    expect(isLightFirstPath("/login")).toBe(true);
    expect(isLightFirstPath("/login/find-company")).toBe(true);
    expect(isLightFirstPath("/accept-invitation/")).toBe(true);
    expect(isLightFirstPath("/platform/login")).toBe(false);
    expect(isLightFirstPath("/dashboard")).toBe(false);

    const { readFileSync } = await import("node:fs");
    const read = (path: string) => readFileSync(path, "utf8");
    const pathList = /\((login\|[a-z|\\/-]+)\)/;
    expect(read("index.html")).toMatch(pathList);
    expect(read("index.html").match(pathList)?.[1]).toBe(
      read("src/shared/ui/theme/themeRuntime.ts").match(pathList)?.[1],
    );
  });

  it("isLightOnlyPath covers only the landing, same rule as index.html", async () => {
    expect(isLightOnlyPath("/welcome")).toBe(true);
    expect(isLightOnlyPath("/welcome/")).toBe(true);
    expect(isLightOnlyPath("/login")).toBe(false);
    expect(isLightOnlyPath("/dashboard")).toBe(false);

    const { readFileSync } = await import("node:fs");
    const rule = "/^\\/welcome\\/?$/";
    for (const path of [
      "index.html",
      "src/shared/ui/theme/themeRuntime.ts",
    ]) {
      expect(readFileSync(path, "utf8")).toContain(rule);
    }
  });

  it("exports stable storage constants", () => {
    expect(THEME_STORAGE_KEY).toBe("boeltech-theme");
    expect(THEME_DEFAULT_MODE).toBe("system");
  });

  it("resolveThemeMode returns explicit modes", () => {
    expect(resolveThemeMode("dark", false)).toBe("dark");
    expect(resolveThemeMode("light", true)).toBe("light");
  });

  it("resolveThemeMode follows system preference", () => {
    expect(resolveThemeMode("system", true)).toBe("dark");
    expect(resolveThemeMode("system", false)).toBe("light");
  });

  it("parseStoredThemeMode accepts valid modes only", () => {
    expect(parseStoredThemeMode("system")).toBe("system");
    expect(parseStoredThemeMode("dark")).toBe("dark");
    expect(parseStoredThemeMode("light")).toBe("light");
    expect(parseStoredThemeMode("invalid")).toBeNull();
    expect(parseStoredThemeMode(null)).toBeNull();
  });

  it("cycleThemeMode rotates system → light → dark → system", () => {
    expect(THEME_MODE_CYCLE).toEqual(["system", "light", "dark"]);
    expect(cycleThemeMode("system")).toBe("light");
    expect(cycleThemeMode("light")).toBe("dark");
    expect(cycleThemeMode("dark")).toBe("system");
  });

  it("cycleThemeMode falls back to system for invalid mode", () => {
    expect(cycleThemeMode("invalid" as "light")).toBe("system");
  });
});
