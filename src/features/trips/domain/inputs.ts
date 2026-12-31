/**
 * Trip Domain Inputs
 * Clean Architecture - Domain Layer
 *
 * Tipos para crear y actualizar entidades.
 * Estos tipos se usan en UseCases y se envían al backend.
 *
 * PATRÓN:
 * - Todo en camelCase
 * - El apiClient convierte automáticamente a snake_case
 * - NO se necesitan funciones toApi*()
 *
 * Ubicación: src/features/trips/domain/inputs.ts
 */

import type { PaymentSource } from "@boeltech/cfdi-domain/validadores/trips";
import type {
  TripStatusType,
  TripRouteTypeValue,
  StopTypeValue,
  ExpenseCategoryType,
  CargoStatusType,
  CargoMovementTypeValue,
  CurrencyType,
} from "./enums";

export interface CargoSectorRequirementsInput {
  sectorCofepris?: boolean;
  nombreIngredienteActivo?: boolean;
  nomQuimico?: boolean;
  denominacionGenericaProd?: boolean;
  denominacionDistintivaProd?: boolean;
  fabricante?: boolean;
  fechaCaducidad?: boolean;
  loteMedicamento?: boolean;
  formaFarmaceutica?: boolean;
  condicionesEspTransp?: boolean;
  registroSanitarioFolioAutorizacion?: boolean;
  permisoImportacion?: boolean;
  folioImpoVucem?: boolean;
  numCas?: boolean;
  razonSocialEmpImp?: boolean;
  numRegSanPlagCofepris?: boolean;
  datosFabricante?: boolean;
  datosFormulador?: boolean;
  datosMaquilador?: boolean;
  usoAutorizado?: boolean;
}

// ============================================================================
// CARGO MOVEMENT INPUTS
// ============================================================================

/**
 * Input para crear un movimiento de carga
 */
export interface CreateCargoMovementInput {
  /** UUID de parada persistida; requerido por POST /trips/:id/cargos. */
  stopId?: string;
  stopIndex: number;
  movementType: CargoMovementTypeValue;
  weight?: number;
  units?: number;
  notes?: string;
}

/**
 * Input para completar un movimiento de carga
 */
export interface CompleteCargoMovementInput {
  completedAt?: string; // ISO 8601
  notes?: string;
}

/**
 * Input para PATCH de un movimiento existente (parada y/o qty).
 * - `stopId` + `stopIndex` juntos o ninguno.
 * - `weight` / `units` opcionales; `null` limpia; omitir = no tocar.
 * - Al menos parada y/o qty (contrato F1 `@boeltech/cfdi-domain` 0.54+).
 */
export interface UpdateCargoMovementStopInput {
  stopId?: string;
  stopIndex?: number;
  weight?: number | null;
  units?: number | null;
}

// ============================================================================
// CARGO INPUTS
// ============================================================================

/**
 * Input para crear una carga
 */
export interface CreateCargoInput {
  // Datos básicos
  clientId: string;
  description: string;
  productType?: string;
  weight?: number;
  volume?: number;
  units?: number;
  declaredValue?: number;
  /** SAT: AseguraCarga */
  aseguraCarga?: string;
  /** SAT: PolizaCarga */
  polizaCarga?: string;

  // NOTA: El campo `rate` fue eliminado del input de creación de carga.
  // Para viajes consolidados (LTL multi-cliente), se implementará prorrateo
  // de tarifa por carga en un módulo futuro.

  // Movimientos
  movements?: CreateCargoMovementInput[];

  // Notas
  notes?: string;
  specialInstructions?: string;

  // ── Carta Porte 3.1 — Nodo Mercancía ──────────────────────────
  satProductCode?: string; // c_ClaveProdServCP (8 dígitos)
  satProductDescription?: string;
  satUnitCode?: string; // c_ClaveUnidad (ej: "KGM", "H87", "XBX")
  satUnitName?: string; // Nombre unidad (ej: "Kilogramo", "Pieza")
  currency?: CurrencyType; // Moneda SAT para valor de mercancía (v1: MXN)
  weightInKg?: number; // PesoEnKg (obligatorio para CP)
  dimensions?: string; // Largo/Alto/Ancho (ej: "50/40/30cm")

  // Material peligroso
  hazardousMaterial?: boolean;
  requiresHazmat?: boolean; // Derivado de catálogo SAT
  hazardousMaterialCode?: string; // c_MaterialPeligroso (ej: "1203")
  packagingType?: string; // c_TipoEmbalaje (ej: "4H2")
  packagingDescription?: string;

  // Sectores regulados (Carta Porte 3.1 §6.4)
  sectorRequirements?: CargoSectorRequirementsInput;
  sectorCofepris?: string;
  nombreIngredienteActivo?: string;
  nomQuimico?: string;
  denominacionGenericaProd?: string;
  denominacionDistintivaProd?: string;
  fabricante?: string;
  fechaCaducidad?: string;
  loteMedicamento?: string;
  formaFarmaceutica?: string;
  condicionesEspTransp?: string;
  registroSanitarioFolioAutorizacion?: string;
  permisoImportacion?: string;
  folioImpoVucem?: string;
  numCas?: string;
  razonSocialEmpImp?: string;
  numRegSanPlagCofepris?: string;
  datosFabricante?: string;
  datosFormulador?: string;
  datosMaquilador?: string;
  usoAutorizado?: string;

  // Comercio exterior (opcional)
  fraccionArancelaria?: string; // 10 dígitos
  uuidComercioExterior?: string;

  /** M2 — motivo del motor de edición (En Ruta). */
  reason?: string;
  /** M2 — guarda optimista (`expected_updated_at`). */
  expectedUpdatedAt?: string;
}

/**
 * Input para actualizar una carga
 */
export interface UpdateCargoInput {
  // Datos básicos
  description?: string;
  productType?: string | null;
  weight?: number | null;
  volume?: number | null;
  units?: number | null;
  declaredValue?: number | null;
  aseguraCarga?: string | null;
  polizaCarga?: string | null;

  // Tarifa
  rate?: number;
  currency?: CurrencyType;

  // Estado
  status?: CargoStatusType;

  // Notas
  notes?: string | null;
  specialInstructions?: string | null;

  // ── Carta Porte 3.1 — Nodo Mercancía ──────────────────────────
  satProductCode?: string | null;
  satProductDescription?: string | null;
  satUnitCode?: string | null;
  satUnitName?: string | null;
  weightInKg?: number | null;
  dimensions?: string | null;

  // Material peligroso
  hazardousMaterial?: boolean | null;
  requiresHazmat?: boolean | null;
  hazardousMaterialCode?: string | null;
  packagingType?: string | null;
  packagingDescription?: string | null;

  // Sectores regulados
  sectorRequirements?: CargoSectorRequirementsInput | null;
  sectorCofepris?: string | null;
  nombreIngredienteActivo?: string | null;
  nomQuimico?: string | null;
  denominacionGenericaProd?: string | null;
  denominacionDistintivaProd?: string | null;
  fabricante?: string | null;
  fechaCaducidad?: string | null;
  loteMedicamento?: string | null;
  formaFarmaceutica?: string | null;
  condicionesEspTransp?: string | null;
  registroSanitarioFolioAutorizacion?: string | null;
  permisoImportacion?: string | null;
  folioImpoVucem?: string | null;
  numCas?: string | null;
  razonSocialEmpImp?: string | null;
  numRegSanPlagCofepris?: string | null;
  datosFabricante?: string | null;
  datosFormulador?: string | null;
  datosMaquilador?: string | null;
  usoAutorizado?: string | null;

  // Comercio exterior
  fraccionArancelaria?: string | null;
  uuidComercioExterior?: string | null;

  /** M2 — motivo del motor de edición (En Ruta). */
  reason?: string;
  /** M2 — guarda optimista (`expected_updated_at`). */
  expectedUpdatedAt?: string;
}

// ============================================================================
// EXPENSE INPUTS
// ============================================================================

/**
 * Input para crear un gasto
 */
export interface CreateExpenseInput {
  // Categorización
  category: ExpenseCategoryType;
  subcategory?: string;

  // Información del gasto
  description: string;
  quantity?: number; // Cantidad (litros, días, etc.)
  unitPrice?: number; // Precio unitario
  amount: number; // Monto total

  // Moneda
  currency?: CurrencyType;
  exchangeRate?: number; // Si es moneda extranjera

  // ── CFDI 4.0 — Datos fiscales ──────────────────────────────────
  satProductCode?: string; // c_ClaveProdServ
  satProductDescription?: string;
  paymentMethod?: string; // c_FormaPago (01, 03, 04, etc.)

  // Fecha y ubicación
  expenseDate?: string | Date; // ISO 8601 o Date
  location?: string;

  // Comprobante
  hasReceipt?: boolean;
  receiptUrl?: string;
  receiptNumber?: string; // Folio

  // CFDI (si es factura)
  cfdiUuid?: string; // UUID del CFDI
  cfdiFolio?: string; // Folio fiscal

  // Fuente de pago (quién fondeó — create required, cfdi-domain 0.43.0)
  paymentSource: PaymentSource;

  /** Porción de combustible del regreso vacío. El bridge siempre la envía. */
  isEmptyReturn?: boolean;

  // Proveedor
  vendorName?: string;
  vendorRfc?: string;

  // Notas
  notes?: string;
}

export type TripInternalStaffRole = "secondary_driver" | "helper";

export interface CreateTripInternalStaffInput {
  employeeId: string;
  /** Rol en ruta; el API lo exige. UX v1: por defecto `helper`. */
  internalRole?: TripInternalStaffRole;
  isPaymentResponsible?: boolean;
  paymentNotes?: string;
}

/**
 * Input para actualizar un gasto
 */
export interface UpdateExpenseInput {
  // Categorización
  category?: ExpenseCategoryType;
  subcategory?: string | null;

  // Información del gasto
  description?: string;
  quantity?: number | null;
  unitPrice?: number | null;
  amount?: number;

  // Moneda
  currency?: CurrencyType;
  exchangeRate?: number | null;

  // ── CFDI 4.0 — Datos fiscales ──────────────────────────────────
  satProductCode?: string | null;
  satProductDescription?: string | null;
  paymentMethod?: string | null;

  // Fecha y ubicación
  expenseDate?: string | Date;
  location?: string | null;

  // Comprobante
  hasReceipt?: boolean;
  receiptUrl?: string | null;
  receiptNumber?: string | null;

  // CFDI
  cfdiUuid?: string | null;
  cfdiFolio?: string | null;

  // Fuente de pago (quién pagó — 0.35.0)
  paymentSource?: PaymentSource;

  /** Porción de combustible del regreso vacío. El bridge siempre la envía para poder desmarcar. */
  isEmptyReturn?: boolean;

  // Proveedor
  vendorName?: string | null;
  vendorRfc?: string | null;

  // Notas
  notes?: string | null;
}

// ============================================================================
// STOP INPUTS
// ============================================================================

/**
 * Input para crear una parada
 */
export interface CreateStopInput {
  // Orden y tipo
  sequenceOrder: number;
  stopType: StopTypeValue[];
  /** @deprecated No enviar FK de catálogo en alta; usar snapshot inline + `sourceAddressId`. */
  addressId?: string;
  sourceAddressId?: string;
  /** Parada guardada de la que viene: con ella la API conserva su cita al reemplazar la ruta. */
  sourceStopId?: string;

  // Dirección simplificada
  address: string;
  city: string;
  state?: string;
  postalCode?: string;

  // Coordenadas
  latitude?: number;
  longitude?: number;

  // Información de contacto
  locationName?: string;
  contactName?: string;
  contactPhone?: string;

  // Tiempos estimados (ISO 8601)
  estimatedArrival?: string;
  estimatedDeparture?: string;

  /**
   * Cita del cliente (ISO 8601 con zona). Omitir las dos claves la conserva;
   * `appointmentFrom: null` la quita. En una parada que ya existía van solo si la
   * persona la cambió: la que se cargó pudo quedar vieja.
   */
  appointmentFrom?: string | null;
  appointmentTo?: string | null;

  // Notas
  notes?: string;

  // ── Carta Porte 3.1 — Nodo Ubicación / Domicilio ──────────────
  // ID único (formato: OR000001, DE000001) - se puede auto-generar
  idUbicacion?: string;

  // Dirección desglosada
  street?: string;
  exteriorNumber?: string;
  interiorNumber?: string;
  colonia?: string;
  reference?: string;

  // Claves SAT (catálogos oficiales)
  satCountryCode?: string; // c_Pais (ej: "MEX")
  satStateCode?: string; // c_Estado (ej: "MEX", "NLE")
  satMunicipalityCode?: string; // c_Municipio (ej: "028")
  satLocalityCode?: string; // c_Localidad
  satNeighborhoodCode?: string; // c_Colonia

  // Datos del remitente/destinatario
  rfcRemitenteDestinatario?: string;
  nombreRemitenteDestinatario?: string;
  destinatarioRfc?: string;
  destinatarioNombre?: string;

  /** @deprecated ADR-0055 — preferir `destinatarioRfc` / envelope CP */
  deliveryRfcRemitenteDestinatario?: string;
  deliveryNombreRemitenteDestinatario?: string;
  remitentePartnerId?: string;
  destinatarioPartnerId?: string;

  // Distancia desde parada anterior (km)
  distanceFromPreviousKm?: number;
  distanceSource?: "manual" | "mapbox_matrix" | "haversine_fallback";
  distanceProvider?: "mapbox" | "stub";
  distanceConfidence?: "high" | "medium" | "low";
  distanceComputedAt?: string;

  // Catálogo (opcional; metadato operativo, no fiscal)
  clientId?: string;
  clientAddressId?: string;
}

/** ADR-0093 E1 — item de `pending_stops` (modify con `id`; insert sin `id`). */
export type ReplanPendingStopInput = CreateStopInput & { id?: string };

/**
 * Input para actualizar una parada
 */
export interface UpdateStopInput {
  // Orden y tipo
  sequenceOrder?: number;
  stopType?: StopTypeValue[];
  addressId?: string | null;

  // Dirección simplificada
  address?: string;
  city?: string;
  state?: string | null;
  postalCode?: string | null;

  // Coordenadas
  latitude?: number | null;
  longitude?: number | null;

  // Información de contacto
  locationName?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;

  // Tiempos
  estimatedArrival?: string | null;
  actualArrival?: string | null;
  estimatedDeparture?: string | null;
  actualDeparture?: string | null;

  // Notas
  notes?: string | null;

  // ── Carta Porte 3.1 — Nodo Ubicación / Domicilio ──────────────
  idUbicacion?: string | null;
  street?: string | null;
  exteriorNumber?: string | null;
  interiorNumber?: string | null;
  colonia?: string | null;
  reference?: string | null;

  // Claves SAT
  satCountryCode?: string | null;
  satStateCode?: string | null;
  satMunicipalityCode?: string | null;
  satLocalityCode?: string | null;
  satNeighborhoodCode?: string | null;

  // Datos del remitente/destinatario
  rfcRemitenteDestinatario?: string | null;
  nombreRemitenteDestinatario?: string | null;

  deliveryRfcRemitenteDestinatario?: string | null;
  deliveryNombreRemitenteDestinatario?: string | null;
  remitentePartnerId?: string | null;
  destinatarioPartnerId?: string | null;

  // Distancia
  distanceFromPreviousKm?: number | null;
  distanceSource?: "manual" | "mapbox_matrix" | "haversine_fallback" | null;
  distanceProvider?: "mapbox" | "stub" | null;
  distanceConfidence?: "high" | "medium" | "low" | null;
  distanceComputedAt?: string | null;

  // Catálogo (opcional)
  clientId?: string | null;
  clientAddressId?: string | null;
}

// ============================================================================
// TRIP INPUTS
// ============================================================================

/**
 * Input para crear un viaje (completo con detalles)
 */
export interface CreateTripInput {
  // Recursos asignados
  vehicleId: string;
  driverId: string;
  clientId?: string;
  originBranchId?: string;

  /**
   * Remolques del pool (ADR-0077). Obligatorios vía API/paquete cuando Config S/R.
   * Forma canónica: `{ trailerId, position }` con position 1|2; máx 2.
   */
  trailers?: Array<{ trailerId: string; position: 1 | 2 }>;

  /**
   * Solo para refine S/R en schemas del paquete (no persistido en BD).
   * El API lo puede ignorar; se envía al validar create/update.
   */
  satConfigAutotransporteCode?: string;

  /** Intención CFDI (Ingreso vs Traslado) — UX y futuro timbrado. */
  cfdiDocumentIntent?: "ingreso" | "traslado";

  /**
   * ADR-0096 — liquidación del viaje. Opcional al create (API deriva del cliente).
   */
  cfdiEmissionIntent?: "emitir_cfdi" | "sin_cfdi_efectivo";

  /**
   * ADR-0086 — clase de ruta operativa (compensa al operador). Default API: `long_haul`.
   */
  routeType?: TripRouteTypeValue;

  // Fechas programadas
  scheduledDeparture: string; // ISO 8601
  scheduledArrival?: string;

  // Kilometraje inicial
  startMileage?: number;

  // Origen
  originCity: string;
  originState?: string;

  // Destino
  destinationCity: string;
  destinationState?: string;

  // Resumen de carga (legacy)
  cargoDescription?: string;
  cargoWeight?: number;
  cargoVolume?: number;
  cargoUnits?: number;
  cargoValue?: number;

  // Tarifa base
  baseRate?: number;

  // Notas
  notes?: string;

  // ── Carta Porte 3.1 ──────────────────────────────────────────
  numTotalMercancias?: number;
  pesoBrutoTotal?: number;
  unidadPeso?: string;

  // Paradas
  stops?: CreateStopInput[];

  // Cargas
  cargos?: CreateCargoInput[];

  // Gastos estimados
  estimatedExpenses?: CreateExpenseInput[];

  // Equipo de apoyo interno (no se incluye en Carta Porte)
  internalStaff?: CreateTripInternalStaffInput[];

  // Opciones de comportamiento
  options?: {
    /** `reserve` = hold draft comercial (ADR-0071); `full` = alta completa (default). */
    createIntent?: "reserve" | "full";
    scheduleAfterCreate?: boolean;
    startImmediately?: boolean;
    startMileage?: number;
  };

  /** Flag transitorio: permite asignar activos con documentación vencida. */
  allowExpiredDocs?: boolean;
}

/**
 * Input para actualizar un viaje
 */
export interface UpdateTripInput {
  // Recursos asignados
  vehicleId?: string;
  driverId?: string;
  clientId?: string | null;
  originBranchId?: string | null;

  /**
   * Remolques del pool (ADR-0077). En update parcial: omitir la clave no exige remolques.
   */
  trailers?: Array<{ trailerId: string; position: 1 | 2 }>;

  /** Solo refine S/R (no persistido). */
  satConfigAutotransporteCode?: string;

  cfdiDocumentIntent?: "ingreso" | "traslado";

  /** ADR-0096 */
  cfdiEmissionIntent?: "emitir_cfdi" | "sin_cfdi_efectivo";
  /**
   * Motivo 10–500 al cambiar la Factura del viaje (bitácora).
   * Con motor encendido (M2): también motivo obligatorio En Ruta (5–500).
   * El API lo lee del body crudo; no forma parte del schema Zod del PUT.
   */
  reason?: string;

  /**
   * M2 — guarda optimista (`expected_updated_at`). ISO con zona.
   * Solo con motor encendido; valor al abrir el formulario (no la última recarga).
   */
  expectedUpdatedAt?: string;

  /**
   * ADR-0086 — clase de ruta. Editable hasta liquidación pagada (`paid_lock`).
   * PUT solo con este campo habilitado fuera de draft|scheduled.
   */
  routeType?: TripRouteTypeValue;

  // Fechas programadas
  scheduledDeparture?: string;
  scheduledArrival?: string | null;

  // Kilometraje inicial (odómetro al salir; requerido para confirmar reserva)
  startMileage?: number;

  // Origen
  originCity?: string;
  originState?: string | null;

  // Destino
  destinationCity?: string;
  destinationState?: string | null;

  // Resumen de carga (legacy)
  cargoDescription?: string | null;
  cargoWeight?: number | null;
  cargoVolume?: number | null;
  cargoUnits?: number | null;
  cargoValue?: number | null;

  // Tarifa
  baseRate?: number;

  // Notas
  notes?: string | null;

  // ── Carta Porte 3.1 ──────────────────────────────────────────
  totalDistRec?: number | null;
  numTotalMercancias?: number | null;
  pesoBrutoTotal?: number | null;
  unidadPeso?: string | null;

  // Equipo de apoyo interno (reemplazo completo)
  internalStaff?: CreateTripInternalStaffInput[];

  /** Reemplazo completo de paradas (si el backend lo soporta en PUT /trips/:id) */
  stops?: CreateStopInput[];

  /** Reemplazo completo de cargas */
  cargos?: CreateCargoInput[];

  /** Gastos estimados (reemplazo o merge según API) */
  estimatedExpenses?: CreateExpenseInput[];

  /** Flag transitorio: permite asignar activos con documentación vencida. */
  allowExpiredDocs?: boolean;
}

/**
 * Input para actualizar el estado de un viaje
 */
export interface UpdateTripStatusInput {
  status: TripStatusType;
  mileage?: number;
  latitude?: number;
  longitude?: number;
  reason?: string;
}

/**
 * Input para cancelar un viaje
 */
export interface CancelTripInput {
  reason: string;
}

/**
 * Body de `POST /trips/:tripId/clone` (camelCase; apiClient → snake).
 * UX exige ambas fechas; el API las acepta opcionales.
 */
export interface CloneTripInput {
  scheduledDeparture: string; // ISO 8601
  scheduledArrival: string; // ISO 8601
  /** Solo se manda cuando es verdadero: un API anterior rechaza el campo. */
  allowExpiredDocs?: true;
}

// ============================================================================
// RESULT TYPES
// ============================================================================

/**
 * Advertencia soft al crear (p. ej. overlap en create_intent=reserve).
 */
export interface CreateTripWarning {
  code: string;
  message: string;
  vehicleId?: string;
  driverId?: string;
  trailerId?: string;
  conflictingTripId?: string;
  conflictingTripCode?: string;
}

/**
 * Resultado de crear un viaje con detalles
 */
export interface CreateTripResult {
  tripId: string;
  tripCode: string;
  stopsCreated: number;
  cargosCreated: number;
  expensesCreated: number;
  finalStatus: TripStatusType;
  warnings?: CreateTripWarning[];
}

/**
 * Resultado paginado genérico
 */
export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
