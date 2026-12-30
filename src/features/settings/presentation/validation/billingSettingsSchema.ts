/**
 * Esquema del formulario de datos para facturar.
 *
 * El proveedor de timbrado no tiene control visible: se rehidrata desde el
 * servidor y se reenvía sin alterarlo. El modo de prueba lo calcula el servidor:
 * aquí no va en el formulario ni en el guardado.
 *
 * La serie de Carta Porte fue retirada del contrato (migración 132): la emisión
 * usa una sola serie (`serie_factura`).
 */

import { z } from "zod";

import { toPaymentFormField } from "@shared/cfdi/paymentTerms";

import {
  resolveSelectablePacProvider,
  type BillingSettings,
} from "../../domain";

export const ALLOWED_TASA_IVA = [0, 0.08, 0.16] as const;

export type AllowedTasaIva = (typeof ALLOWED_TASA_IVA)[number];

export function normalizeTasaIva(value: unknown): AllowedTasaIva | null {
  const parsed =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  if (!Number.isFinite(parsed)) return null;
  const matched = ALLOWED_TASA_IVA.find(
    (allowed) => Math.abs(allowed - parsed) < 0.000001,
  );
  return matched ?? null;
}

export const billingSettingsSchema = z
  .object({
    pacProvider: z.string().min(1, "Falta el timbrador"),
    // Credenciales opcionales a nivel schema — la validación condicional
    // se resuelve en superRefine según el timbrador configurado.
    pacUsername: z.string().optional(),
    pacPassword: z.string().optional(),
    defaultUsoCfdi: z.string().min(1, "Elige el uso de CFDI que se precargará"),
    // Vacía con PUE: cada factura de contado la pide (HS-52). Con PPD es «99».
    defaultFormaPago: z.string(),
    defaultMetodoPago: z
      .string()
      .min(1, "Elige el método de pago que se precargará"),
    serieFactura: z
      .string()
      .min(1, "Escribe la serie de tus facturas de servicio")
      .max(5, "La serie admite hasta 5 caracteres"),
    folioInicial: z
      .number({ message: "Escribe el primer folio de tus facturas de servicio" })
      .min(1, "El primer folio debe ser 1 o mayor"),
    claveProductoServicio: z
      .string()
      .min(1, "Elige la clave de producto o servicio que se precargará"),
    claveUnidad: z.string().min(1, "Elige la clave de unidad que se precargará"),
    moneda: z.literal("MXN"),
    tasaIva: z
      .number()
      .refine(
        (value) => ALLOWED_TASA_IVA.includes(value as AllowedTasaIva),
        { message: "Elige una tasa de IVA válida: 0%, 8% o 16%" },
      ),
  });

export type BillingSettingsFormData = z.infer<typeof billingSettingsSchema>;

export function mapSettingsToForm(
  settings: BillingSettings,
): BillingSettingsFormData {
  return {
    pacProvider: resolveSelectablePacProvider(settings.pacProvider),
    pacUsername: settings.pacUsername ?? "",
    // El servidor nunca devuelve el password; no rehidratar.
    pacPassword: "",
    defaultUsoCfdi: settings.defaultUsoCfdi,
    defaultFormaPago: toPaymentFormField(
      settings.defaultMetodoPago,
      settings.defaultFormaPago,
    ),
    defaultMetodoPago: settings.defaultMetodoPago,
    serieFactura: settings.serieFactura,
    folioInicial: settings.folioInicial,
    claveProductoServicio: settings.claveProductoServicio,
    claveUnidad: settings.claveUnidad,
    // MXN fijo en UI de facturación (select bloqueado); no rehidratar otra moneda.
    moneda: "MXN",
    tasaIva: normalizeTasaIva(settings.tasaIva) ?? 0.16,
  };
}
