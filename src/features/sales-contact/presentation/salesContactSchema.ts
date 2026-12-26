import { z } from "zod";
import { salesContactCopy } from "./salesContactCopy";

const { errors } = salesContactCopy;

/** Quita separadores y la lada de México. */
export function normalizeMexicanPhone(value: string): string {
  return value.replace(/[\s\-().]/g, "").replace(/^\+52/, "");
}

/** `5512345678` → `55 1234 5678`. */
export function formatMexicanPhone(phone: string): string {
  return phone.replace(/^(\d{2})(\d{4})(\d{4})$/, "$1 $2 $3");
}

/** Mismas reglas que `POST /public/sales-contact`. */
export const salesContactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, errors.name)
    .max(100, "Máximo 100 caracteres."),
  company: z
    .string()
    .trim()
    .min(2, errors.company)
    .max(120, "Máximo 120 caracteres."),
  phone: z
    .string()
    .transform(normalizeMexicanPhone)
    .pipe(z.string().regex(/^\d{10}$/, errors.phone)),
  fleetUnits: z
    .string()
    .trim()
    .regex(/^[1-9]\d{0,3}$/, errors.fleetUnits)
    .transform(Number),
});

export type SalesContactFormInput = z.input<typeof salesContactSchema>;
export type SalesContactFormOutput = z.output<typeof salesContactSchema>;
