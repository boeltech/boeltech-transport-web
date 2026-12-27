/** Mismo formato que valida el login; algo distinto se corrige en el campo. */
const COMPANY_IDENTIFIER = /^[a-z0-9-]+$/;

/** Hasta aquí el identificador cabe entero en 320 px; más largo, se parte. */
const COMPANY_ON_ONE_LINE_MAX = 22;

export function companyFitsOnOneLine(company: string): boolean {
  return company.length <= COMPANY_ON_ONE_LINE_MAX;
}

export type InitialCompany = {
  /** Valor inicial del formulario. */
  value: string;
  /** Empresa que se muestra como dato; `null` = se pide en el campo. */
  remembered: string | null;
};

/** `?subdomain=` gana sobre la empresa guardada en el dispositivo. */
export function resolveInitialCompany(
  fromQuery: string | null,
  saved: string | null,
): InitialCompany {
  const value = (fromQuery?.trim() || saved?.trim() || "").toLowerCase();
  return { value, remembered: COMPANY_IDENTIFIER.test(value) ? value : null };
}
