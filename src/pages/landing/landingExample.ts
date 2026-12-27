/**
 * El viaje de ejemplo de la landing: única fuente de sus cifras.
 * Personas, empresa y folios son ficticios (`handoff-prd.md` §5, pedido
 * 2026-12-27-landing-propuesta-nueva). Cada saldo es el anterior menos su gasto.
 */
const amount = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** «$29,500.00» */
export const pesos = (value: number): string => `$${amount.format(value)}`;
/** «−$8,580.00», con el signo menos tipográfico (U+2212). */
export const minus = (value: number): string => `−${pesos(value)}`;

/** «+$380.00» */
export const plus = (value: number): string => `+${pesos(value)}`;

export const FREIGHT = 29_500;

/** En el orden en que bajan el saldo. */
export const EXPENSES = [
  {
    key: "diesel",
    label: "Diésel",
    amount: 8_580,
    detail: "330 L a $26.00",
    paidBy: "Pagó la empresa",
  },
  {
    key: "casetas",
    label: "Casetas",
    amount: 4_180,
    detail: null,
    paidBy: "Pagó la empresa",
  },
  {
    key: "comida",
    label: "Comida",
    amount: 380,
    detail: null,
    paidBy: "Pagó el operador",
  },
  {
    key: "operador",
    label: "Operador",
    amount: 3_240,
    detail: "720 km a $4.50",
    paidBy: null,
  },
] as const;

/** Saldo inicial y saldo después de cada gasto. */
export const BALANCES: readonly number[] = EXPENSES.reduce(
  (balances, expense) => [...balances, balances.at(-1)! - expense.amount],
  [FREIGHT],
);

/** Lo que queda del viaje después de pagar al operador. */
export const LEFTOVER = BALANCES.at(-1)!;

const INVOICE = { tax: 4_720, withheld: 1_180, payment: 15_000 };
const INVOICE_TOTAL = FREIGHT + INVOICE.tax - INVOICE.withheld;

export const landingExample = {
  trip: {
    code: "TRP-261207-0002",
    client: "Muebles Arroyo Claro, S.A. de C.V.",
    clientShort: "Muebles Arroyo Claro",
    unit: "T-12",
    driver: "Julián Ramírez Soto",
    route: "Querétaro a Monterrey",
    destination: "Monterrey",
    distance: "720 km",
    loads: [
      { place: "Querétaro", weight: "18,000 kg" },
      { place: "San Luis Potosí", weight: "6,000 kg" },
      { place: "Monterrey", weight: "12,000 kg" },
    ],
    stops: [
      { place: "Querétaro", plan: "05:30", actual: "Salió 05:30" },
      { place: "San Luis Potosí", plan: "08:15", actual: "Llegó 08:20" },
      { place: "Monterrey", plan: "17:30", actual: "Llegó 17:30" },
    ],
  },
  dates: {
    booked: "7 dic",
    stamped: "8 dic, 18:10",
    onRoad: "9 dic, 05:30 a 17:30",
    delivered: "9 dic, 17:30",
  },
  invoice: {
    code: "F-1342",
    tax: INVOICE.tax,
    withheld: INVOICE.withheld,
    total: INVOICE_TOTAL,
    payment: INVOICE.payment,
    balance: INVOICE_TOTAL - INVOICE.payment,
    due: "Vence 7 ene 2027",
  },
  /** Corte de Julián, solo este viaje: kilómetros + reembolso − anticipo. */
  settlement: { perKm: 3_240, refund: 380, advance: 1_500, total: 2_120 },
  receivables: {
    total: 173_940,
    aging: [
      { label: "0 a 30 días", amount: 148_740 },
      { label: "31 a 60 días", amount: 22_000 },
      { label: "61 a 90 días", amount: 3_200 },
    ],
  },
} as const;
