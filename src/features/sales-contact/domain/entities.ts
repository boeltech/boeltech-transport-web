/** De dónde llega la persona al formulario. */
export type SalesContactSource = "landing" | "register_closed";

export type SalesContact = {
  name: string;
  company: string;
  /** 10 dígitos. */
  phone: string;
  fleetUnits: number;
  source: SalesContactSource;
  /** Solo al corregir: el teléfono enviado antes, que este reemplaza. */
  previousPhone?: string;
};

/** Estado de navegación que lleva el origen hasta el formulario. */
export type SalesContactLinkState = { salesContactSource: SalesContactSource };

export function readSalesContactSource(state: unknown): SalesContactSource {
  const source = (state as Partial<SalesContactLinkState> | null)
    ?.salesContactSource;
  return source === "register_closed" ? source : "landing";
}
