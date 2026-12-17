import { describe, expect, it } from "vitest";
import {
  isSatRejectionStampError,
  isStampTransportOrConnectionError,
} from "./isStampTransportError";

describe("isStampTransportOrConnectionError", () => {
  it("reconoce PAC_TRANSPORT_ERROR y homólogos de conexión", () => {
    expect(
      isStampTransportOrConnectionError({
        code: "PAC_TRANSPORT_ERROR",
        pacCode: null,
      }),
    ).toBe(true);
    expect(
      isStampTransportOrConnectionError({
        code: "PAC_TIMEOUT",
        pacCode: null,
      }),
    ).toBe(true);
    expect(
      isStampTransportOrConnectionError({
        code: "TIMEOUT",
        pacCode: null,
      }),
    ).toBe(true);
    expect(
      isStampTransportOrConnectionError({
        code: "NETWORK_ERROR",
        pacCode: null,
      }),
    ).toBe(true);
    expect(
      isStampTransportOrConnectionError({
        code: "PAC_UNKNOWN_ERROR",
        pacCode: null,
      }),
    ).toBe(true);
  });

  it("también mira pacCode si el code no califica", () => {
    expect(
      isStampTransportOrConnectionError({
        code: null,
        pacCode: "PAC_TRANSPORT_ERROR",
      }),
    ).toBe(true);
  });

  it("no trata un rechazo SAT (CP140) como transporte", () => {
    expect(
      isStampTransportOrConnectionError({
        code: "CP140",
        pacCode: "301",
      }),
    ).toBe(false);
  });

  it("null/undefined → false", () => {
    expect(isStampTransportOrConnectionError(null)).toBe(false);
    expect(isStampTransportOrConnectionError(undefined)).toBe(false);
  });
});

describe("isSatRejectionStampError", () => {
  it("true para rechazo de validación con mensaje", () => {
    expect(
      isSatRejectionStampError({
        code: "CP140",
        message: "CP inválido",
        pacCode: "301",
        hint: "Corrige el CP",
        at: "2026-11-01T10:00:00.000Z",
      }),
    ).toBe(true);
  });

  it("false para PAC_TRANSPORT_ERROR aunque traiga mensaje", () => {
    expect(
      isSatRejectionStampError({
        code: "PAC_TRANSPORT_ERROR",
        message: "No se pudo conectar con el PAC",
        pacCode: null,
        hint: null,
        at: "2026-11-01T10:00:00.000Z",
      }),
    ).toBe(false);
  });

  it("false sin error o sin contenido", () => {
    expect(isSatRejectionStampError(null)).toBe(false);
    expect(
      isSatRejectionStampError({
        code: null,
        message: null,
        pacCode: null,
        hint: null,
        at: null,
      }),
    ).toBe(false);
  });
});
