import { describe, expect, it } from "vitest";
import {
  hasVisibleStampError,
  isSatRejectionStampError,
  isStampTransportOrConnectionError,
  isTripDataStampError,
  resolveStampErrorOrigin,
  type StampErrorOrigin,
} from "./isStampTransportError";

const CODES_BY_ORIGIN: Record<StampErrorOrigin, (string | null)[]> = {
  sat: [
    "PAC_VALIDATION_ERROR",
    "PAC_CP108_RFC_INVALID",
    "PAC_CP132_UBICACION_RFC_INVALID",
    "INVALID_RFC_AT_STOP",
    "PAC_ISSUED_AT_OUT_OF_RANGE",
    "PAC_CERTIFICATE_NOT_CSD",
    "CP140",
    "CFDI40143",
  ],
  connection: [
    "PAC_TRANSPORT_ERROR",
    "PAC_UNKNOWN_ERROR",
    "PAC_TIMEOUT",
    "TIMEOUT",
    "NETWORK_ERROR",
    "INVOICE_STAMP_UNCONFIRMED",
  ],
  service: [
    "PAC_CONFIG_ERROR",
    "PAC_AUTH_ERROR",
    "PAC_NOT_IMPLEMENTED",
    "CFDI_PRESTAMP_PREPARATION_FAILED",
    "INVOICE_STAMP_IN_PROGRESS",
    "INTERNAL_ERROR",
    "STAMP_PLAN_CHECK_FAILED",
    "DEMO_ENTITY_NOT_STAMPABLE",
  ],
  app: [
    "CP_ROUTE_VALIDATION_FAILED",
    "CP31_INVALID_NUMERIC_DATA",
    "CP31_STOP_RFC_PRESTAMP_FAILED",
    "CP31_FECHA_UBICACION_PRESTAMP_FAILED",
    "CP31_VEHICLE_PLATE_PRESTAMP_FAILED",
    "CP31_STOP_DOMICILIO_PRESTAMP_FAILED",
    "CP31_REMOLQUES_REQUIRED",
    "CP31_DRIVER_FIGURA_PRESTAMP_FAILED",
    "CP31_VEHICLE_INCOMPLETE",
    "CP31_PRESTAMP_PREPARATION_FAILED",
    "RECEIVER_GENERIC_RFC_FISCAL_MISMATCH",
    "RECEIVER_CLIENT_TYPE_UNRESOLVED",
    "PERSONA_MORAL_RETENTION_REQUIRED",
    "PERSONA_MORAL_RETENTION_INCOHERENT",
    "CSD_PASSWORD_NOT_CONFIGURED",
    "SPLIT_MULTIPLE_CARTA_PORTE_BEARERS",
    "SUBSTITUTION_ORIGINAL_UUID_MISSING",
  ],
  plan: ["STAMP_QUOTA_EXCEEDED", "TRIAL_ENDED", "SUBSCRIPTION_INACTIVE"],
  unknown: ["PAC_UNEXPECTED_ERROR", "CODIGO_NUEVO", "CP31_CODIGO_NUEVO", "", null],
};

describe("resolveStampErrorOrigin (HS-45)", () => {
  it.each(
    Object.entries(CODES_BY_ORIGIN).flatMap(([origin, codes]) =>
      codes.map((code) => [code, origin] as const),
    ),
  )("%s es %s", (code, origin) => {
    expect(resolveStampErrorOrigin({ code, pacCode: null })).toBe(origin);
  });

  it("la conexión gana aunque el otro código sea de rechazo", () => {
    expect(
      resolveStampErrorOrigin({
        code: "PAC_VALIDATION_ERROR",
        pacCode: "PAC_TIMEOUT",
      }),
    ).toBe("connection");
  });

  it("una regla del SAT en pacCode basta si el código no está clasificado", () => {
    expect(
      resolveStampErrorOrigin({ code: null, pacCode: "CFDI40143" }),
    ).toBe("sat");
  });

  it("solo los códigos de Carta Porte de la app llevan al viaje", () => {
    expect(isTripDataStampError({ code: "CP_ROUTE_VALIDATION_FAILED" })).toBe(true);
    expect(isTripDataStampError({ code: "CP31_VEHICLE_INCOMPLETE" })).toBe(true);
    expect(isTripDataStampError({ code: "CSD_PASSWORD_NOT_CONFIGURED" })).toBe(false);
    expect(isTripDataStampError({ code: "CP140" })).toBe(false);
    expect(isTripDataStampError({ code: "TRIAL_ENDED" })).toBe(false);
  });

  it("un error de la app se muestra, pero no como rechazo del SAT", () => {
    const error = {
      code: "CP_ROUTE_VALIDATION_FAILED",
      message: "Faltan datos",
      pacCode: null,
      hint: null,
      at: null,
    };
    expect(hasVisibleStampError(error)).toBe(true);
    expect(isSatRejectionStampError(error)).toBe(false);
    expect(
      hasVisibleStampError({ ...error, code: "INVOICE_STAMP_UNCONFIRMED" }),
    ).toBe(false);
  });
});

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
