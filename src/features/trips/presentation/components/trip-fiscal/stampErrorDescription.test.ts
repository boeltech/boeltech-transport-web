import { describe, expect, it } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";
import { describeStampApiError } from "./stampErrorDescription";

describe("describeStampApiError", () => {
  it("CSD_PASSWORD_NOT_CONFIGURED apunta a Datos para facturar", () => {
    const error = new ApiError(
      "No se encontró la contraseña del CSD para este tenant. Re-suba el certificado con contraseña o configure el secreto correspondiente.",
      422,
      "CSD_PASSWORD_NOT_CONFIGURED",
    );

    const message = describeStampApiError(error);

    expect(message).toBe(tripFiscalCopy.stamp.csdPasswordNotConfigured);
    expect(message).toMatch(/Datos para facturar/i);
    expect(message).toMatch(/CSD|sello/i);
  });

  it("PAC_CONFIG_ERROR con mensaje stamp config añade next-step a Datos para facturar", () => {
    const apiMessage =
      "No se pudo timbrar: la cuenta o el RFC emisor no están listos en el proveedor de timbrado.";
    const error = new ApiError(apiMessage, 422, "PAC_CONFIG_ERROR", {
      pac_provider: "finkok",
      pac_code: "701",
    });

    const message = describeStampApiError(error);

    expect(message).toContain(apiMessage);
    expect(message).toMatch(/Datos para facturar/i);
    expect(message).toMatch(/soporte/i);
  });

  it("PAC_CONFIG_ERROR con hint 702 conserva el hint y apunta a Datos para facturar", () => {
    const apiMessage =
      "No se pudo timbrar: la cuenta o el RFC emisor no están listos en el proveedor de timbrado.";
    const hint =
      "En el panel del proveedor (demo), agregue el RFC emisor en Clientes y vuelva a timbrar.";
    const error = new ApiError(apiMessage, 422, "PAC_CONFIG_ERROR", {
      pac_provider: "finkok",
      pac_code: "702",
      hint,
    });

    const message = describeStampApiError(error);

    expect(message).toContain(hint);
    expect(message).toMatch(/Datos para facturar/i);
    expect(message).not.toMatch(/Error genérico/i);
  });

  it("no duplica next-step si el mensaje API ya nombra Datos para facturar", () => {
    const apiMessage =
      "No se pudo timbrar: la cuenta o el RFC emisor no están listos. Registre el RFC emisor en Datos para facturar o en el panel del timbrador.";
    const error = new ApiError(apiMessage, 422, "PAC_CONFIG_ERROR", {
      pac_code: "702",
    });

    const message = describeStampApiError(error);

    expect(message).toBe(apiMessage);
    expect(message.match(/Datos para facturar/gi)?.length).toBe(1);
  });

  it("apunta al catálogo de vehículos cuando falta Autotransporte CP3.1", () => {
    const error = new ApiError(
      "Datos del vehículo incompletos para Carta Porte 3.1 (configuración vehicular SAT...). Complételos en el catálogo de vehículos y vuelva a timbrar.",
      422,
      "CP31_VEHICLE_INCOMPLETE",
      {
        issues: [
          {
            code: "CP31_VEHICLE_INCOMPLETE",
            message:
              "Datos del vehículo incompletos para Carta Porte 3.1: configuración vehicular SAT, aseguradora de responsabilidad civil, peso bruto vehicular (toneladas, mayor a cero).",
            path: "vehicle.trip_id:trip-1",
          },
        ],
      },
      [
        {
          field: "vehicle.trip_id:trip-1",
          label: "vehicle.trip_id:trip-1",
          message:
            "Datos del vehículo incompletos para Carta Porte 3.1: configuración vehicular SAT, aseguradora de responsabilidad civil, peso bruto vehicular (toneladas, mayor a cero).",
        },
      ],
    );

    const message = describeStampApiError(error);

    expect(message).toContain("configuración vehicular SAT");
    expect(message).toMatch(/Vehículos/i);
    expect(message).toMatch(/vuelva a timbrar/i);
  });

  it("también reconoce detalle CP31_VEHICLE_INCOMPLETE bajo código genérico legacy", () => {
    const error = new ApiError(
      "No se pudo preparar el complemento Carta Porte 3.1 previo al timbrado.",
      500,
      "CP31_PRESTAMP_PREPARATION_FAILED",
      {
        issues: [
          {
            code: "CP31_VEHICLE_INCOMPLETE",
            message:
              "Datos del vehículo incompletos para Carta Porte 3.1: peso bruto vehicular.",
          },
        ],
      },
    );

    const message = describeStampApiError(error);

    expect(message).toContain("peso bruto vehicular");
    expect(message).toMatch(/Vehículos/i);
  });

  it("usa details.hint cuando el mensaje PAC queda genérico (CFDI40147)", () => {
    const error = new ApiError(
      "El PAC rechazó el CFDI por validación fiscal/XSD.",
      422,
      "PAC_VALIDATION_ERROR",
      {
        pac_rule: "CFDI40147",
        hint:
          "El código postal fiscal 01210 no coincide con el registrado ante el SAT para el RFC HAÑ930228SM9. Si la factura ya muestra ese código, no lo cambie en el cliente: confírmelo en la constancia de situación fiscal del receptor y, si es el mismo, pida apoyo a soporte.",
      },
    );

    const message = describeStampApiError(error);

    expect(message).toContain("01210");
    expect(message).toContain("HAÑ930228SM9");
    expect(message).toContain("código postal fiscal");
    expect(message).not.toContain("validación fiscal/XSD");
  });

  it("hint CFDI40147 con RFC que contiene & se muestra sin entidad HTML literal", () => {
    const hint =
      "El código postal fiscal 01210 no coincide con el registrado ante el SAT para el RFC L&O950913MSA. Si la factura ya muestra ese código, no lo cambie en el cliente: confírmelo en la constancia de situación fiscal del receptor y, si es el mismo, pida apoyo a soporte.";
    const error = new ApiError(
      "El PAC rechazó el CFDI por validación fiscal/XSD.",
      422,
      "PAC_VALIDATION_ERROR",
      {
        pac_rule: "CFDI40147",
        hint,
      },
    );

    const message = describeStampApiError(error);

    expect(message).toContain("L&O950913MSA");
    expect(message).not.toContain("L&amp;O");
    expect(message).not.toContain("validación fiscal/XSD");
  });

  it("RECEIVER_GENERIC_RFC_FISCAL_MISMATCH muestra el mensaje de la API sin viñetas por campo", () => {
    const apiMessage =
      "Para el RFC XAXX010101000 el SAT solo acepta régimen 616 (Sin obligaciones fiscales) y uso S01 (Sin efectos fiscales). Esta factura tiene régimen 626 y uso G03.";
    const error = new ApiError(
      apiMessage,
      422,
      "RECEIVER_GENERIC_RFC_FISCAL_MISMATCH",
      {
        receiver_tax_regime: "El régimen debe ser 616.",
        cfdi_usage: "El uso debe ser S01.",
      },
      [
        {
          field: "receiver_tax_regime",
          label: "receiver_tax_regime",
          message: "El régimen debe ser 616.",
        },
        { field: "cfdi_usage", label: "cfdi_usage", message: "El uso debe ser S01." },
      ],
    );

    expect(describeStampApiError(error)).toBe(apiMessage);
  });

  it("PAC_CERTIFICATE_NOT_CSD usa details.hint del API (PRD §E-c)", () => {
    const hint =
      "No se timbró: el certificado cargado no es un CSD. Reemplázalo en Configuración → Datos para facturar (CSD, no e.firma) y vuelve a timbrar.";
    const error = new ApiError(hint, 422, "PAC_CERTIFICATE_NOT_CSD", {
      pac_provider: "finkok",
      pac_code: "306",
      hint,
    });

    const message = describeStampApiError(error);

    expect(message).toBe(hint);
    expect(message).toMatch(/CSD/i);
    expect(message).toMatch(/Datos para facturar/i);
    expect(message).not.toContain("validación fiscal/XSD");
  });

  it("PAC_CERTIFICATE_NOT_CSD sin hint usa el message del API si no es genérico XSD", () => {
    const apiMessage =
      "No se timbró: el certificado cargado no es un CSD. Reemplázalo en Configuración → Datos para facturar (CSD, no e.firma) y vuelve a timbrar.";
    const error = new ApiError(apiMessage, 422, "PAC_CERTIFICATE_NOT_CSD", {
      pac_code: "306",
      pac_provider: "finkok",
    });

    expect(describeStampApiError(error)).toBe(apiMessage);
  });

  it("pac_code 306 con PAC_VALIDATION_ERROR genérico no deja solo XSD (fallback PRD)", () => {
    const error = new ApiError(
      "El PAC rechazó el CFDI por validación fiscal/XSD.",
      422,
      "PAC_VALIDATION_ERROR",
      {
        pac_provider: "finkok",
        pac_code: "306",
      },
    );

    const message = describeStampApiError(error);

    expect(message).toBe(tripFiscalCopy.stamp.pacCertificateNotCsd);
    expect(message).not.toContain("validación fiscal/XSD");
    expect(message).toMatch(/e\.firma/i);
  });

  it("pacCode camelCase 306 también dispara copy CSD (no XSD)", () => {
    const error = new ApiError(
      "El PAC rechazó el CFDI por validación fiscal/XSD.",
      422,
      "PAC_VALIDATION_ERROR",
      {
        pacProvider: "finkok",
        pacCode: "306",
      },
    );

    const message = describeStampApiError(error);

    expect(message).toBe(tripFiscalCopy.stamp.pacCertificateNotCsd);
    expect(message).not.toContain("validación fiscal/XSD");
  });

  it("PAC_CERTIFICATE_NOT_CSD con message crudo Stamp error [306] usa fallback PRD", () => {
    const error = new ApiError(
      "Stamp error [306]: EL certificado no es de tipo CSD",
      422,
      "PAC_CERTIFICATE_NOT_CSD",
      { pac_code: "306" },
    );

    const message = describeStampApiError(error);

    expect(message).toBe(tripFiscalCopy.stamp.pacCertificateNotCsd);
    expect(message).not.toMatch(/Stamp error/i);
  });

  it("incluye hint de PAC_ISSUED_AT_OUT_OF_RANGE cuando aporta reintento", () => {
    const hint =
      "Vuelve a intentar el timbrado; al timbrar se actualiza la fecha de emisión. Si el error persiste, verifica la hora del servidor API (zona México) y la sincronización de reloj con el proveedor de timbrado.";
    const error = new ApiError(
      "No se pudo timbrar: la fecha de emisión está fuera de la ventana de 72 horas. Vuelve a intentarlo; si continúa, contacta a soporte.",
      422,
      "PAC_ISSUED_AT_OUT_OF_RANGE",
      {
        pac_provider: "finkok",
        pac_code: "401",
        hint,
      },
    );

    const message = describeStampApiError(error);

    expect(message).toContain("72 horas");
    expect(message).toContain(hint);
  });

  it("si no se pudo revisar el plan, dice que no se envió a timbrar", () => {
    const apiMessage =
      "No se envió a timbrar: no se pudo revisar el plan. Vuelve a intentar.";
    const error = Object.assign(new Error("Request failed with status code 500"), {
      isAxiosError: true,
      response: {
        status: 500,
        data: { error: apiMessage, code: "STAMP_PLAN_CHECK_FAILED" },
      },
    });

    expect(describeStampApiError(error)).toBe(apiMessage);
  });

  it("402 sin convertir a ApiError muestra el texto de la API, no el de Axios", () => {
    const apiMessage = "Tu plan no está activo. Reactívalo para timbrar.";
    const error = Object.assign(new Error("Request failed with status code 402"), {
      isAxiosError: true,
      response: {
        status: 402,
        data: { error: apiMessage, code: "SUBSCRIPTION_INACTIVE" },
      },
    });

    expect(describeStampApiError(error)).toBe(apiMessage);
  });
});
