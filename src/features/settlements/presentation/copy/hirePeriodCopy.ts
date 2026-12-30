/** ST-1 · Periodos anteriores al ingreso o del ingreso; mismas frases que manda el API. */
const days = (worked: number, divisor: number) => `${worked} de ${divisor} días`;

export const hirePeriodCopy = {
  days,
  /** `Sueldo base · 8 de 15 días`, como en el recibo. */
  withDays: (label: string, worked: number, divisor: number) =>
    `${label} · ${days(worked, divisor)}`,
  nothingOwed: (date: string) =>
    `Ingresó el ${date}, después de este periodo: no lleva sueldo, pagos fijos ni descuentos de la tarifa.`,
  onlyTrips: (date: string) =>
    `Ingresó el ${date}, después de este periodo: solo se pagan sus viajes y gastos.`,
  prorated: (date: string, worked: number, divisor: number) =>
    `Ingresó el ${date}: ${worked === 1 ? "se paga" : "se pagan"} ${days(worked, divisor)}.`,
  fixDate: "Si la fecha no es correcta, corrígela en Empleados.",
};
