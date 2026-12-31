import { expect, it, vi } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { describeCorrectionError } from "./chargeCorrectionUi";

it("factura detenida con la anterior cancelada: dice las dos salidas, no el mensaje del API", () => {
  const error = new ApiError("Mensaje del api", 409, "SAAS_CFDI_SUBSTITUTE_ORIGINAL_CANCELLED");
  expect(describeCorrectionError(error, vi.fn(), vi.fn())).toEqual({
    title: "No se pudo corregir el cobro",
    description:
      "No se puede corregir este cobro: su factura está detenida y no se timbrará sola. La anterior ya está cancelada en el SAT. Revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro. Si existe y está bien, usa «Cerrar sin timbrar». Si no existe, el propietario de la plataforma puede revisar si se libera. No la liberes si sabes que tiene un error: consulta a tu contador.",
  });
});
