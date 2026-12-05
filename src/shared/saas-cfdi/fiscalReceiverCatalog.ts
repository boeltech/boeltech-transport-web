/**
 * Catálogo estático del receptor fiscal SaaS (consola F9 · Q16 de F8).
 *
 * La consola de plataforma no puede usar `useCatalogOptions` (el catálogo del API es de
 * alcance tenant). Los códigos válidos por persona salen de `@boeltech/cfdi-domain`
 * (`TAX_REGIMES_MORAL` / `TAX_REGIMES_FISICA`, los mismos que aplica
 * `validateFiscalReceiver`); aquí solo se agregan los nombres del catálogo SAT
 * (c_RegimenFiscal / c_UsoCFDI). El API sigue validando.
 */
import {
  FISCAL_RECEIVER_DEFAULT_CFDI_USE,
  TAX_REGIMES_FISICA,
  TAX_REGIMES_MORAL,
  inferPersonKindFromRfc,
} from "@boeltech/cfdi-domain";

export interface FiscalCatalogOption {
  code: string;
  name: string;
}

/** c_RegimenFiscal (SAT) — nombres oficiales abreviados. */
const TAX_REGIME_NAMES: Record<string, string> = {
  "601": "General de Ley Personas Morales",
  "603": "Personas Morales con Fines no Lucrativos",
  "605": "Sueldos y Salarios e Ingresos Asimilados a Salarios",
  "606": "Arrendamiento",
  "607": "Régimen de Enajenación o Adquisición de Bienes",
  "608": "Demás ingresos",
  "610": "Residentes en el Extranjero sin Establecimiento Permanente en México",
  "611": "Ingresos por Dividendos (socios y accionistas)",
  "612": "Personas Físicas con Actividades Empresariales y Profesionales",
  "614": "Ingresos por intereses",
  "615": "Régimen de los ingresos por obtención de premios",
  "616": "Sin obligaciones fiscales",
  "620": "Sociedades Cooperativas de Producción que optan por diferir sus ingresos",
  "621": "Incorporación Fiscal",
  "622": "Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras",
  "623": "Opcional para Grupos de Sociedades",
  "624": "Coordinados",
  "625": "Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas",
  "626": "Régimen Simplificado de Confianza",
};

/**
 * c_UsoCFDI admitidos para el receptor SaaS (los de `validateFiscalReceiver`;
 * S01 queda fuera: solo aplica con 616, que el SaaS rechaza por genérico).
 */
export const SAAS_CFDI_USE_OPTIONS: readonly FiscalCatalogOption[] = [
  { code: "G01", name: "Adquisición de mercancías" },
  { code: "G02", name: "Devoluciones, descuentos o bonificaciones" },
  { code: "G03", name: "Gastos en general" },
  { code: "I01", name: "Construcciones" },
  { code: "I02", name: "Mobiliario y equipo de oficina por inversiones" },
  { code: "I03", name: "Equipo de transporte" },
  { code: "I04", name: "Equipo de cómputo y accesorios" },
  { code: "I05", name: "Dados, troqueles, moldes, matrices y herramental" },
  { code: "I06", name: "Comunicaciones telefónicas" },
  { code: "I07", name: "Comunicaciones satelitales" },
  { code: "I08", name: "Otra maquinaria y equipo" },
];

export const SAAS_DEFAULT_CFDI_USE = FISCAL_RECEIVER_DEFAULT_CFDI_USE;

function toOptions(codes: Iterable<string>): FiscalCatalogOption[] {
  return [...new Set(codes)]
    .sort()
    .map((code) => ({ code, name: TAX_REGIME_NAMES[code] ?? code }));
}

/**
 * Regímenes para el RFC capturado: moral (12) o física (13). Sin RFC válido, todos.
 * Si `current` no está en la lista (dato guardado de otra persona), se agrega para
 * que el select lo muestre; el API dirá si es válido.
 */
export function taxRegimeOptionsForRfc(
  rfc: string | null | undefined,
  current?: string | null,
): FiscalCatalogOption[] {
  const person = inferPersonKindFromRfc(rfc);
  const codes =
    person === "moral"
      ? [...TAX_REGIMES_MORAL]
      : person === "fisica"
        ? [...TAX_REGIMES_FISICA]
        : [...TAX_REGIMES_MORAL, ...TAX_REGIMES_FISICA];
  const value = current?.trim();
  return toOptions(value && !codes.includes(value) ? [...codes, value] : codes);
}

/** Opciones de uso, con el valor actual agregado si no está en la lista. */
export function cfdiUseOptions(current?: string | null): FiscalCatalogOption[] {
  const value = current?.trim().toUpperCase();
  if (!value || SAAS_CFDI_USE_OPTIONS.some((o) => o.code === value)) {
    return [...SAAS_CFDI_USE_OPTIONS];
  }
  return [...SAAS_CFDI_USE_OPTIONS, { code: value, name: value }];
}

/** «601 · General de Ley Personas Morales» (separador del artboard). */
export function formatFiscalCatalogOption(option: FiscalCatalogOption): string {
  return option.name && option.name !== option.code
    ? `${option.code} · ${option.name}`
    : option.code;
}
