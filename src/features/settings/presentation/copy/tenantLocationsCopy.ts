/**
 * Copy — directorio de ubicaciones del tenant (ADR-0053 Fase 5 + F3 catálogo).
 * Namespace: settings.copy.tenantLocations.*
 */

export const tenantLocationsCopy = {
  page: {
    breadcrumb: "Bodegas",
    title: "Bodegas y puntos de la empresa",
    description:
      "Lugares de la empresa que no son de un cliente ni de una sucursal. Se ofrecen al armar paradas de cualquier cliente.",
  },
  guide: {
    title: "Cuándo usar este directorio",
    /** Cuerpo de una línea (artboard Bodegas); visible con la guía colapsada. */
    body: "Patio o bodega propia o de un tercero. Lo del cliente va en Cliente → Direcciones; el patio de una sucursal, en Sucursales.",
    /** @deprecated Preferir `body`; se mantiene por tests/lectores antiguos. */
    collapsedHint:
      "Patio o bodega propia o de un tercero. Lo del cliente va en Cliente → Direcciones; el patio de una sucursal, en Sucursales.",
    use: "Bodega o patio propio, o de un tercero, que no pertenece a un cliente ni a una sucursal.",
    notTitle: "No lo uses para",
    notClient: "Patio o bodega del cliente — va en Cliente → Direcciones.",
    notBranch: "Patio de una sucursal — va en Sucursales.",
    notFiscal: "Domicilio fiscal de la empresa — va en General.",
    notStop:
      "Un lugar de un solo viaje — captúralo en la parada; no hace falta catalogarlo.",
  },
  list: {
    title: "Ubicaciones",
    emptyTitle: "Sin ubicaciones en el directorio",
    emptyDescription:
      "Agrega una bodega o patio de la empresa para reutilizarlo en paradas. Si el lugar es del cliente o de una sucursal, no va aquí.",
    emptyCta: "Agregar primera ubicación",
    add: "Agregar ubicación",
    missingPinsNotice: (count: number) =>
      count === 1
        ? "1 sin punto en el mapa."
        : `${count} sin punto en el mapa.`,
    listErrorTitle: "No se pudieron cargar las ubicaciones",
    listErrorDescription:
      "Revisa tu conexión e intenta de nuevo. La lista no se actualizó.",
    listErrorRetry: "Reintentar",
    detailErrorTitle: "No se pudo cargar la ubicación",
    detailErrorDescription:
      "Revisa tu conexión e intenta de nuevo. Puedes elegir otra de la lista.",
    detailErrorRetry: "Reintentar",
    selectPrompt: "Selecciona una ubicación de la lista",
    groups: {
      warehouses: "Bodegas",
      other: "Otras ubicaciones",
    },
  },
  types: {
    warehouse: "Bodega o patio",
    other: "Otra ubicación",
  },
  form: {
    locationName: "Nombre del lugar",
    locationNameHint: "Ej. Bodega Apodaca, Patio terceros Norte",
    addressType: "Tipo",
    save: "Guardar",
    cancel: "Cancelar",
    createTitle: "Nueva ubicación",
    editTitle: "Editar ubicación",
    hint: "Nombre, domicilio y datos operativos de este lugar. No es una dirección de cliente.",
    locationSearchLabel: "Buscar ubicación",
    locationSearchPlaceholder: "Mapa o crear nueva…",
  },
  delete: {
    title: "Eliminar ubicación",
    description:
      "La ubicación dejará de aparecer en el directorio. Las paradas que ya la usaron no se modifican.",
    confirm: "Eliminar",
    cancel: "Cancelar",
  },
  toast: {
    created: "Ubicación creada",
    updated: "Ubicación actualizada",
    deleted: "Ubicación eliminada",
    error: "No se pudo guardar la ubicación",
  },
} as const;
