/**
 * Copy — hub Reportes (/reports)
 */

export const reportsCopy = {
  page: {
    title: "Reportes",
    description: "Descarga tus datos en CSV o ábrelos en pantalla.",
    descriptionNoExport: "Abre tus datos en pantalla.",
  },
  links: {
    title: "Ver en pantalla",
    items: {
      performance: {
        title: "Tendencia",
        description: "Ingreso, gasto y margen mes con mes.",
      },
      margin: {
        title: "Margen",
        description: "Qué clientes, rutas, unidades y operadores te dejan margen.",
      },
      costPerKm: {
        title: "Costo operativo por km",
        description: "Cuánto cuesta y cuánto deja cada unidad por km recorrido.",
      },
      frequentRoutes: {
        title: "Rutas frecuentes",
        description:
          "Cuánto cuesta y cuánto deja un viaje en tus rutas con 3 o más viajes.",
      },
      expenses: {
        title: "Gasto de viaje",
        description:
          "En qué unidades, operadores, clientes o rutas se concentra el gasto.",
      },
      receivables: {
        title: "Cartera",
        description: "Quién te debe, desde cuándo y su estado de cuenta.",
      },
      home: {
        title: "Inicio",
        description: "Viajes del mes, actividad y alertas de la operación.",
      },
    },
  },
  exports: {
    button: {
      download: "Descargar CSV",
      preparing: "Preparando…",
      retry: "Reintentar",
    },
    trips: {
      title: "Viajes",
      description:
        "Código, cliente, ruta, estado, fechas, tarifa base, unidad y conductor.",
      empty: "No hay viajes para exportar con los filtros actuales.",
    },
    finance: {
      title: "Finanzas",
      /** «Diciembre 2026 · datos al 28 dic». */
      period: (month: string, asOf: string) => `${month} · datos al ${asOf}`,
      aging: {
        title: "Antigüedad de saldos por cliente",
        when: "· Saldos de hoy",
        description: "Saldo total y número de facturas de cada cliente.",
        empty: "No hay saldos pendientes para exportar.",
      },
      margin: {
        title: "Viajes del mes con su margen",
        when: "(máx. 100, los más recientes)",
        description:
          "Ingreso, gasto de viaje, comisión y margen operativo de cada viaje.",
        empty: "No hay viajes completados con salida este mes.",
      },
      expenses: {
        title: "Gastos por unidad",
        when: "· Mes en curso",
        description:
          "Gasto de viaje aprobado, viajes y promedio por viaje de cada unidad.",
        empty: "No hay gastos aprobados en el mes en curso.",
      },
    },
  },
  trips: {
    filePrefix: "viajes-operativo",
    toast: {
      success: "Reporte de viajes exportado",
    },
    filters: {
      status: "Estado",
      statusAll: "Todos los estados",
      dateFrom: "Desde",
      dateTo: "Hasta",
      search: "Buscar viaje",
      searchPlaceholder: "Código, cliente o ruta",
      clearFilters: "Limpiar filtros",
    },
    columns: {
      tripCode: "codigo_viaje",
      client: "cliente",
      originCity: "origen_ciudad",
      originState: "origen_estado",
      destinationCity: "destino_ciudad",
      destinationState: "destino_estado",
      status: "estado",
      scheduledDeparture: "salida_programada",
      scheduledArrival: "llegada_programada",
      baseRate: "tarifa_base",
      vehicle: "vehiculo",
      driver: "conductor",
    },
  },
  permissions: {
    whoExports: "Las descargas las hace un administrador, gerente o contador.",
  },
} as const;

export function getTripExportHeaders(): string[] {
  const columns = reportsCopy.trips.columns;
  return [
    columns.tripCode,
    columns.client,
    columns.originCity,
    columns.originState,
    columns.destinationCity,
    columns.destinationState,
    columns.status,
    columns.scheduledDeparture,
    columns.scheduledArrival,
    columns.baseRate,
    columns.vehicle,
    columns.driver,
  ];
}
