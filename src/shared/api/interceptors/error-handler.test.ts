import { describe, expect, it } from "vitest";
import type { AxiosError } from "axios";

import { ApiError, type ApiErrorResponse } from "./error-handler";

function buildAxiosError(data: ApiErrorResponse, status = 422): AxiosError<ApiErrorResponse> {
  return {
    isAxiosError: true,
    response: { status, data, statusText: "Unprocessable Entity", headers: {}, config: {} as never },
    config: {} as never,
    name: "AxiosError",
    message: "Request failed",
    toJSON: () => ({}),
  };
}

describe("ApiError.fromAxiosError", () => {
  it("parsea details con path string (CP31 pre-stamp) sin lanzar join", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error:
          "Datos del operador incompletos para Carta Porte 3.1 (nombre, licencia y RFC del empleado/conductor).",
        code: "CP31_DRIVER_FIGURA_PRESTAMP_FAILED",
        details: [
          {
            code: "CP31_DRIVER_RFC_REQUIRED",
            message:
              "El RFC del operador (empleado del conductor asignado al viaje) es obligatorio para Carta Porte 3.1 (TiposFigura:RFCFigura) y debe tener formato de RFC mexicano válido. Captúrelo en el expediente del empleado/conductor.",
            path: "trip.52f25afe-f42d-4b4c-b35d-80127231ca0e.driver.rfc",
          },
        ],
      }),
    );

    expect(error.message).toContain("Datos del operador incompletos");
    expect(error.validationErrors).toHaveLength(1);
    expect(error.validationErrors[0]?.field).toBe(
      "trip.52f25afe-f42d-4b4c-b35d-80127231ca0e.driver.rfc",
    );
    expect(error.validationErrors[0]?.message).toContain("RFC del operador");
    expect(error.getToastMessage()).toContain("RFC del operador");
  });

  it("traduce CP132 del PAC a mensaje operativo sin códigos técnicos", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: {
          pac_provider: "profact",
          pac_code: "21001",
          pac_rule: "CP132",
          raw: {
            description:
              'CP132 - El valor registrado en el atributo "Ubicaciones:Ubicacion:RFCRemitenteDestinatario" es incorrecto o no se encuentra en la lista de RFC inscritos no cancelados del SAT (l_RFC).',
            detail:
              '[{"Key":"messageDetail","Value":"El atributo RFCRemitenteDestinatario de la ubicación no es valido."}]',
          },
        },
      }),
    );

    expect(error.message).toContain("parada del viaje");
    expect(error.message).toContain("Viajes → Ruta");
    expect(error.message).not.toContain("CP132");
    expect(error.message).not.toContain("RFCRemitenteDestinatario");
    expect(error.message).not.toContain("l_RFC");
  });

  it("traduce PAC_ISSUED_AT_OUT_OF_RANGE a mensaje operativo sin jerga ProFact", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          error:
            "El PAC rechazó el timbrado: la fecha de emisión del CFDI supera las 72 horas permitidas.",
          code: "PAC_ISSUED_AT_OUT_OF_RANGE",
          details: {
            pac_provider: "profact",
            pac_code: "401",
            hint: "Vuelve a intentar el timbrado.",
            raw: "ProFact TimbraCFDI error [401]: La fecha de generación no puede ser mayor a 72 horas",
          },
        },
        422,
      ),
    );

    expect(error.message).toContain("72 horas");
    expect(error.message).toContain("ProFact");
    expect(error.message).toContain("servidor API");
    expect(error.message).not.toContain("Comprobante.Fecha");
  });

  it("fallback 502 INTERNAL_ERROR con 72 horas en error raw usa mensaje operativo", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          error:
            "ProFact TimbraCFDI error [401]: La fecha de generación no puede ser mayor a 72 horas — Comprobante.Fecha",
          code: "INTERNAL_ERROR",
        },
        502,
      ),
    );

    expect(error.message).toContain("72 horas");
    expect(error.message).toContain("PROFACT_FECHA_CLOCK_OFFSET_MINUTES");
    expect(error.message).not.toContain("Comprobante.Fecha");
  });

  it("traduce 502 INTERNAL_ERROR con CFDI40158 en error crudo de ProFact", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          error:
            'ProFact TimbraCFDI error [CFDI40158]: La clave del campo RegimenFiscalR debe corresponder con el tipo de persona (física o moral). — [{"Key":"rfcReceptor","Value":"MERG881004A27"},{"Key":"esPersonaFisica","Value":"True"},{"Key":"regimenFiscalReportado","Value":"622"},{"Key":"regimenFiscalEsperado","Value":"605,606,607,"}]',
          code: "INTERNAL_ERROR",
        },
        502,
      ),
    );

    expect(error.message).toContain("MERG881004A27");
    expect(error.message).toContain("622");
    expect(error.message).toContain("persona física");
    expect(error.message).not.toBe("Error interno del servidor");
    expect(error.message).not.toContain("ProFact");
  });

  it("traduce PAC_VALIDATION_ERROR CFDI40158 con details estructurados", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
          code: "PAC_VALIDATION_ERROR",
          details: {
            pac_rule: "CFDI40158",
            raw: {
              detail:
                '[{"Key":"rfcReceptor","Value":"MERG881004A27"},{"Key":"esPersonaFisica","Value":"True"},{"Key":"regimenFiscalReportado","Value":"622"}]',
            },
            hint:
              "Corrija régimen fiscal en «Corregir datos fiscales» o use un RFC acorde al régimen actual.",
          },
        },
        422,
      ),
    );

    expect(error.message).toContain("622");
    expect(error.message).toContain("MERG881004A27");
    expect(error.message).not.toContain("ProFact");
  });

  it.each([
    ["CFDI40159", "616 · Sin obligaciones fiscales"],
    ["CFDI40161", "S01 · Sin efectos fiscales"],
  ])(
    "traduce PAC_VALIDATION_ERROR %s con el valor correcto y dónde corregirlo",
    (rule, expected) => {
      const error = ApiError.fromAxiosError(
        buildAxiosError({
          error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
          code: "PAC_VALIDATION_ERROR",
          details: { pac_rule: rule, raw: { description: `${rule} - texto SAT` } },
        }),
      );

      expect(error.message).toContain(expected);
      expect(error.message).toContain("«Revisar o corregir»");
      expect(error.message).not.toContain("validación fiscal/XSD");
    },
  );

  it("CFDI40159 con hint de la API igual al copy no lo duplica", () => {
    const hint =
      "El régimen del receptor no corresponde a su RFC. Si es público en general (XAXX010101000), debe ser 616 · Sin obligaciones fiscales. Corrígelo en «Revisar o corregir» de la factura y vuelve a timbrar.";
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: { pac_rule: "CFDI40159", hint },
      }),
    );

    expect(error.message).toBe(hint);
  });

  it("traduce PAC_VALIDATION_ERROR CFDI40143 con copy PRD D1 (RFC receptor / CSF)", () => {
    const hint =
      "El RFC del receptor no está en la lista de RFC inscritos no cancelados del SAT. Verifícalo en la constancia de situación fiscal del cliente, corrige los datos fiscales del receptor y vuelve a timbrar.";
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: { pac_rule: "CFDI40143", pac_code: "CFDI40143" },
      }),
    );

    expect(error.message).toBe(hint);
    expect(error.message).toContain("RFC del receptor");
    expect(error.message).toContain("constancia de situación fiscal");
    expect(error.message).not.toContain("validación fiscal/XSD");
    expect(error.message).not.toContain("parada");
    expect(error.message).not.toContain("l_RFC");
  });

  it("CFDI40143 con hint de la API igual al copy no lo duplica", () => {
    const hint =
      "El RFC del receptor no está en la lista de RFC inscritos no cancelados del SAT. Verifícalo en la constancia de situación fiscal del cliente, corrige los datos fiscales del receptor y vuelve a timbrar.";
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: { pac_rule: "CFDI40143", hint },
      }),
    );

    expect(error.message).toBe(hint);
  });

  it("traduce 502 con CFDI40161 crudo de ProFact antes que la regla de RegimenFiscalR", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          error:
            "ProFact TimbraCFDI error [CFDI40161]: La clave del campo UsoCFDI debe corresponder con el RegimenFiscalR.",
          code: "INTERNAL_ERROR",
        },
        502,
      ),
    );

    expect(error.message).toContain("S01 · Sin efectos fiscales");
    expect(error.message).not.toContain("ProFact");
  });

  it("RECEIVER_GENERIC_RFC_FISCAL_MISMATCH: conserva el mensaje de la API y mapea campos planos sin el hint", () => {
    const apiMessage =
      "Para el RFC XAXX010101000 el SAT solo acepta régimen 616 (Sin obligaciones fiscales) y uso S01 (Sin efectos fiscales). Esta factura tiene régimen 626 y uso G03.";
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: apiMessage,
        code: "RECEIVER_GENERIC_RFC_FISCAL_MISMATCH",
        details: {
          receiver_tax_regime: "El régimen debe ser 616.",
          cfdi_usage: "El uso debe ser S01.",
          hint: "Ajusta el régimen a 616 y el uso a S01 en «Revisar o corregir» de la factura y vuelve a timbrar.",
        },
      }),
    );

    expect(error.message).toBe(apiMessage);
    expect(error.validationErrors.map((entry) => entry.field)).toEqual([
      "receiver_tax_regime",
      "cfdi_usage",
    ]);
  });

  it("CLIENT_GENERIC_RFC_TAX_REGIME_INVALID: details planos → error de campo tax_regime", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          error: "Datos del cliente inválidos",
          code: "CLIENT_GENERIC_RFC_TAX_REGIME_INVALID",
          details: {
            tax_regime:
              "Con RFC genérico (XAXX010101000 o XEXX010101000) el régimen debe ser 616 · Sin obligaciones fiscales.",
          },
        },
        400,
      ),
    );

    expect(error.hasValidationErrors()).toBe(true);
    expect(error.getFieldErrors()).toEqual({
      tax_regime:
        "Con RFC genérico (XAXX010101000 o XEXX010101000) el régimen debe ser 616 · Sin obligaciones fiscales.",
    });
  });

  it("traduce PAC_VALIDATION_ERROR CFDI40147 con RFC+CP del XML prestamp", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: {
          pac_provider: "profact",
          pac_code: "21001",
          pac_rule: "CFDI40147",
          hint: "El código postal fiscal 01210 no coincide con el registrado ante el SAT para el RFC HAÑ930228SM9. Si la factura ya muestra ese código, no lo cambie en el cliente: confírmelo en la constancia de situación fiscal del receptor y, si es el mismo, pida apoyo a soporte.",
          xml_checks: {
            receptorRfc: "HAÑ930228SM9",
            receptorPostalCode: "01210",
            lugarExpedicion: "63901",
          },
        },
      }),
    );

    expect(error.message).toContain("HAÑ930228SM9");
    expect(error.message).toContain("01210");
    expect(error.message).toContain("código postal fiscal");
    expect(error.message).not.toContain("XML");
    expect(error.message).not.toContain("DomicilioFiscalReceptor");
    expect(error.message).not.toContain("dirección de facturación");
    expect(error.message).not.toContain("validación fiscal/XSD");
    expect(error.message).not.toContain("CFDI40147");
  });

  it("CFDI40147 sin hint usa RFC+CP de xml_checks", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: {
          pac_provider: "profact",
          pac_code: "21001",
          pac_rule: "CFDI40147",
          xml_checks: {
            receptorRfc: "HAÑ930228SM9",
            receptorPostalCode: "01210",
            lugarExpedicion: "63901",
          },
        },
      }),
    );

    expect(error.message).toContain("HAÑ930228SM9");
    expect(error.message).toContain("01210");
    expect(error.message).toContain("código postal fiscal");
    expect(error.message).not.toContain("PAC");
    expect(error.message).not.toContain("DomicilioFiscalReceptor");
    expect(error.message).not.toContain("dirección de facturación");
  });

  // Contrato T5-002 / #31: API F1 envía hint y xml_checks en texto plano
  // (RFC con & real, no entidad HTML). La UI debe mostrar L&O… sin L&amp;O literales.
  it("CFDI40147 hint con RFC que contiene & se muestra en texto plano (sin &amp; literal)", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: {
          pac_provider: "profact",
          pac_code: "21001",
          pac_rule: "CFDI40147",
          hint: "El código postal fiscal 01210 no coincide con el registrado ante el SAT para el RFC L&O950913MSA. Si la factura ya muestra ese código, no lo cambie en el cliente: confírmelo en la constancia de situación fiscal del receptor y, si es el mismo, pida apoyo a soporte.",
          xml_checks: {
            receptorRfc: "L&O950913MSA",
            receptorPostalCode: "01210",
            lugarExpedicion: "63901",
          },
        },
      }),
    );

    expect(error.message).toContain("L&O950913MSA");
    expect(error.message).not.toContain("L&amp;O");
    expect(error.message).toContain("01210");
  });

  it("CFDI40147 sin hint reensambla RFC con & desde xml_checks.receptorRfc en texto plano", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "El PAC rechazó el CFDI por validación fiscal/XSD.",
        code: "PAC_VALIDATION_ERROR",
        details: {
          pac_provider: "profact",
          pac_code: "21001",
          pac_rule: "CFDI40147",
          xml_checks: {
            receptorRfc: "L&O950913MSA",
            receptorPostalCode: "01210",
            lugarExpedicion: "63901",
          },
        },
      }),
    );

    expect(error.message).toContain("L&O950913MSA");
    expect(error.message).not.toContain("L&amp;O");
    expect(error.message).toContain("El código postal fiscal 01210");
    expect(error.message).toContain("RFC L&O950913MSA");
  });

  it("prefers dictionary for PAC_NOT_IMPLEMENTED even if data.error is technical", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error:
          "PAC Finkok no está disponible. Configura pac_provider='profact' en Configuración → Facturación.",
        code: "PAC_NOT_IMPLEMENTED",
      }),
    );

    expect(error.message).toBe(
      "El PAC configurado no está disponible. Ve a Configuración → Datos para facturar.",
    );
    expect(error.message).not.toContain("Finkok");
    expect(error.message).not.toContain("profact");
    expect(error.message).not.toContain("pac_provider");
    expect(error.code).toBe("PAC_NOT_IMPLEMENTED");
  });

  it("prefers dictionary for PAC_CONFIG_ERROR without env jargon", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError({
        error: "Falta la variable de entorno PROFACT_TOKEN para usar el PAC ProFact.",
        code: "PAC_CONFIG_ERROR",
      }),
    );

    expect(error.message).toBe(
      "El servicio de timbrado no está configurado correctamente en el servidor. Contacta a soporte.",
    );
    expect(error.message).not.toContain("PROFACT_");
    expect(error.message).not.toContain("variable de entorno");
    expect(error.code).toBe("PAC_CONFIG_ERROR");
  });

  it("fallback de diccionario para VEHICLE_ASSIGNED_TO_ACTIVE_TRIP sin mensaje", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          code: "VEHICLE_ASSIGNED_TO_ACTIVE_TRIP",
        },
        409,
      ),
    );

    expect(error.code).toBe("VEHICLE_ASSIGNED_TO_ACTIVE_TRIP");
    expect(error.message).toContain("viajes activos");
    expect(error.message).toContain("Reasigne");
  });

  it("fallback de diccionario para VEHICLE_INACTIVE sin mensaje", () => {
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          code: "VEHICLE_INACTIVE",
        },
        409,
      ),
    );

    expect(error.code).toBe("VEHICLE_INACTIVE");
    expect(error.message).toContain("dada de baja");
    expect(error.message).toContain("Reasigne la flota");
  });

  it.each([
    ["VEHICLE_ALREADY_INACTIVE", "ya está dada de baja"],
    ["VEHICLE_ALREADY_ACTIVE", "ya está activa"],
    ["VEHICLE_INACTIVE_READONLY", "solo lectura"],
  ])("fallback de diccionario para %s sin mensaje", (code, expected) => {
    const error = ApiError.fromAxiosError(buildAxiosError({ code }, 409));

    expect(error.code).toBe(code);
    expect(error.message).toContain(expected);
    expect(error.message).not.toMatch(/elimin/i);
  });

  it("conserva mensaje del backend con trip_code en VEHICLE_ASSIGNED_TO_ACTIVE_TRIP", () => {
    const backendMessage =
      "No se puede dar de baja la unidad porque tiene viajes activos (TRP-260907-0002). Reasigne o libere la flota en esos viajes antes de continuar.";
    const error = ApiError.fromAxiosError(
      buildAxiosError(
        {
          error: backendMessage,
          code: "VEHICLE_ASSIGNED_TO_ACTIVE_TRIP",
        },
        409,
      ),
    );

    expect(error.message).toBe(backendMessage);
    expect(error.message).toContain("TRP-260907-0002");
  });
});
