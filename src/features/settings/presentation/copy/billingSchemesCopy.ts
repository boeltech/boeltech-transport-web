import type { BillingCadenceKind } from "../../domain/billingScheme.types";

/**
 * Copy patio — capa A Configuración (frecuencias de envío).
 * Glosario PRD/DOM: al vuelo / semanal / cortes del mes / mensual.
 * Sin jerga `billing_scheme` / «esquema de facturación» en chrome.
 */
export const billingSchemesCopy = {
  page: {
    title: "Frecuencias de envío",
    description:
      "Cada cuánto se arma el correo del periodo. Se asignan en la ficha de cada cliente.",
    assignmentTip: "Se elige en la ficha de cada cliente",
    clientsCta: "Ir a clientes",
    periodMailCta: "Ir a Correo del periodo",
    periodMailHref: "/finance/dispatch/period",
  },
  list: {
    title: "Frecuencias",
    add: "Nueva frecuencia",
    emptyTitle: "Aún no hay frecuencias de envío",
    /** P2-25: vacío compacto (una línea). */
    emptyDescription: "Crea la primera para asignarla a tus clientes.",
    emptyCta: "Crear primera frecuencia",
    loading: "Cargando frecuencias…",
    defaultBadge: "Predeterminada",
    inactiveBadge: "Inactiva",
    /** W19 — 2.ª línea del ítem: «Semanal · Lun · 7 clientes». */
    clientsCount: (n: number) =>
      n === 0 ? "Sin clientes" : n === 1 ? "1 cliente" : `${n} clientes`,
    selectPrompt: "Selecciona una frecuencia de la lista para ver su detalle.",
    editRowAria: (name: string) => `Editar frecuencia ${name}`,
  },
  /** Etiquetas cortas (lista, resumen, badges). */
  cadence: {
    event: "Al vuelo",
    periodic_weekly: "Semanal",
    periodic_decadal: "Cortes del mes",
    periodic_monthly: "Mensual",
  } satisfies Record<BillingCadenceKind, string>,
  /**
   * Opciones del select / tarjetas: título patio + glosa humana.
   * Nunca mostrar solo el kind crudo (`event`, `periodic_decadal`, …).
   */
  cadenceOption: {
    event: "Al vuelo — en cuanto cierra el viaje",
    periodic_weekly: "Semanal",
    periodic_decadal: "Cortes del mes — p. ej. día 10, 20, fin",
    periodic_monthly: "Mensual",
  } satisfies Record<BillingCadenceKind, string>,
  /** A1-F5 · hints de las 4 tarjetas de ritmo (artboard Nueva). */
  cadenceCardHint: {
    event: "Diario, con lo que cerró en las últimas horas.",
    periodic_weekly: "Uno o varios días de la semana.",
    periodic_decadal: "Días fijos, p. ej. 10, 20 y fin.",
    periodic_monthly: "Un día del mes o el N.º día hábil.",
  } satisfies Record<BillingCadenceKind, string>,
  weekdays: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const,
  monthsShort: [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ] as const,
  weekdaysLong: [
    "domingo",
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábado",
  ] as const,
  naturalDescription: {
    event: (hours: number) =>
      `Al vuelo: cuando un viaje se cierra, sus facturas listas pueden incluirse en un envío hasta ${hours} horas después del cierre.`,
    weekly: (weekdays: number[]) => {
      // Q-15: «Cada lunes…», no «Cada Lun…».
      const days = weekdays
        .map((d) => billingSchemesCopy.weekdaysLong[d] ?? d)
        .join(" y ");
      return `Cada ${days} se agrupan las facturas listas de los viajes cerrados en el periodo y se preparan para envío por correo.`;
    },
    decadal: (monthDays: number[]) =>
      `Los días ${monthDays.join(", ")} de cada mes se prepara el envío con las facturas listas del periodo.`,
    monthlyDays: (monthDays: number[]) =>
      `Los días ${monthDays.join(", ")} de cada mes se prepara el envío con las facturas listas del periodo.`,
    monthlyBusiness: (n: number) =>
      `El ${n}.º día hábil de cada mes se prepara el envío con las facturas listas del periodo.`,
    fallback:
      "Define cuándo se prepara el envío por correo con las facturas ya listas del periodo.",
  },
  detail: {
    summaryTitle: "Resumen",
    periodRuleTitle: "Regla del periodo",
    periodExampleTitle: "¿Qué facturas entran?",
    detailsTitle: "Detalles",
    createdAt: (label: string) => `Creado: ${label}`,
    updatedAt: (label: string) => `Última actualización: ${label}`,
    edit: "Editar",
    deactivate: "Desactivar",
    /** W19 — header del detalle: «Editar» · «Más ▾». */
    more: "Más",
    nextCutLabel: "Próximo corte",
    nextCutWithRange: (cut: string, from: string, to: string) =>
      `${cut} · entran del ${from} al ${to}`,
    nextCutEvent: "Sin corte de calendario: sale tras cerrar cada viaje.",
    nextCutUnknown: "Se calcula al guardar la frecuencia.",
    defaultHint: "Se propone al asignar clientes nuevos.",
    periodRules: {
      frequency: (label: string) => `Frecuencia: ${label}`,
      windowHours: (hours: number) =>
        `Espera tras cierre del viaje: ${hours} horas`,
      weekdays: (days: string) => `Días de corte: ${days}`,
      monthDays: (days: string) => `Días de corte del mes: ${days}`,
      businessDays: (n: number) =>
        `Día hábil del mes: ${n}.º desde inicio de mes`,
      tripInclusion:
        "Viajes incluidos: cerrados en el periodo (fecha de cierre operativo del viaje)",
    },
    periodExample: {
      event: (hours: number) =>
        `Al vuelo: cada vez que se cierra un viaje, las facturas listas de ese viaje pueden incluirse en un envío hasta ${hours} horas después del cierre. No hay periodo fijo: el envío se activa por el cierre de cada viaje.`,
      weekly: (daysLong: string) =>
        `Ejemplo: cada ${daysLong} se prepara un envío con las facturas de viajes cerrados desde el último corte hasta ese día.`,
      decadal: (parts: string) => `Ejemplo: ${parts}`,
      monthlyDays: (days: string) =>
        `Ejemplo: el envío del día ${days} incluye facturas de viajes cerrados del 1 al ${days} del mes.`,
      monthlyDaysMulti: (days: string) =>
        `Ejemplo: los días ${days} de cada mes se prepara un envío con las facturas de viajes cerrados desde el último corte hasta ese día.`,
      monthlyBusiness: (n: number) =>
        `Ejemplo: el envío se prepara el ${n}.º día hábil del mes e incluye facturas de viajes cerrados desde el último corte hasta ese día.`,
      fallback:
        "Las facturas de viajes cerrados en el periodo de corte pueden incluirse en el siguiente envío.",
    },
  },
  form: {
    createTitle: "Nueva frecuencia",
    editTitle: "Editar frecuencia",
    createDescription:
      "Nombra la frecuencia y elige el ritmo: al vuelo, semanal, cortes del mes o mensual.",
    editDescription: "Ajusta el nombre, el ritmo o los días de corte.",
    name: "Nombre",
    nameHint: "Ej. Corte semanal jueves–viernes",
    cadence: "¿Cada cuánto?",
    cadenceHint:
      "Cada opción define un ciclo distinto. Las facturas de viajes cerrados entre un corte y el siguiente entran en el envío.",
    isDefault: "Frecuencia predeterminada",
    isDefaultHint:
      "Se ofrece por defecto al asignar clientes (o si el cliente no tiene frecuencia). Solo una activa puede serlo.",
    previewLabel: "Así se vería",
    previewNextCutPending:
      "El próximo corte se calcula al guardar la frecuencia.",
    params: {
      windowHours: "Horas después de cerrar el viaje",
      windowHoursHint:
        "Se cuentan los viajes cerrados en las últimas horas antes del envío.",
      weekdays: "Días de corte",
      monthDays: "Días de corte del mes",
      monthDaysHint: "Ej. 10, 20, 30. Números del 1 al 31, separados por coma.",
      businessDays: "N.º día hábil del mes",
      businessDaysHint: "Ej. 3 = tercer día hábil desde el inicio de mes.",
      monthlyMode: "Tipo de corte mensual",
      monthlyByDays: "Por días calendario",
      monthlyByBusiness: "Por día hábil",
    },
    save: "Guardar frecuencia",
    cancel: "Cancelar",
    validation: {
      summaryTitle: "Revisa estos campos",
      nameRequired: "Indica un nombre para la frecuencia",
      windowHoursRequired: "Indica las horas tras cerrar el viaje",
      weekdaysRequired: "Selecciona al menos un día de corte",
      monthDaysRequired: "Indica al menos un día de corte del mes",
      businessDaysRequired: "Indica el día hábil (1–15)",
    },
  },
  delete: {
    title: "Desactivar frecuencia",
    description:
      "La frecuencia dejará de estar disponible para nuevos envíos del periodo. Los clientes asignados conservan la referencia hasta que la cambies.",
    confirm: "Desactivar",
    cancel: "Cancelar",
  },
  toast: {
    created: "Frecuencia creada",
    updated: "Frecuencia actualizada",
    deleted: "Frecuencia desactivada",
    error: "No se pudo guardar la frecuencia",
  },
  /** EN9 — clientes por frecuencia. */
  clients: {
    title: "Clientes con esta frecuencia",
    subtitle: (count: number) =>
      count === 1
        ? "1 cliente · se cambia en la ficha de cada uno"
        : `${count} clientes · se cambia en la ficha de cada uno`,
    emptyTitle: "Ningún cliente con esta frecuencia",
    emptyDescription:
      "Asigna la frecuencia en la ficha del cliente (Cómo le mandamos el correo).",
    loadError: "No se pudieron cargar los clientes",
    retry: "Reintentar",
    saleSolo: "Sale solo",
    loConfirmas: "Lo confirmas tú",
    columns: {
      client: "Cliente",
      invoices: "Facturas",
      reps: "Comprobantes de pago",
    },
  },
  calendar: {
    title: "¿Qué entra en el próximo corte?",
    cutDay: "Corte",
    inclusion: "Entran",
    empty: "Elige o crea una frecuencia para ver el calendario.",
    loading: "Calculando el corte…",
  },
  paramsSummary: {
    event: (hours: number) => `${hours} h tras cerrar viaje`,
    weekly: (days: number[]) =>
      days
        .map((d) => billingSchemesCopy.weekdays[d] ?? d)
        .join(", "),
    monthDays: (days: number[]) => `Días ${days.join(", ")}`,
    businessDays: (n: number) => `${n}.º día hábil del mes`,
  },
} as const;
