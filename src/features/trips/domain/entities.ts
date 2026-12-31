/**
 * Trip Domain Entities
 * Clean Architecture - Domain Layer
 *
 * Entidades del negocio (readonly) que representan el estado actual.
 * Estas son las estructuras que se reciben del backend y se usan en la UI.
 *
 * NOTA: Los tipos para crear/actualizar están en inputs.ts
 *
 * Ubicación: src/features/trips/domain/entities.ts
 */

import type { ApprovalBlock, ApprovalDecisionOutcome } from "@features/approvals";
import type { PaymentSource } from "@boeltech/cfdi-domain/validadores/trips";
import type {
  TripStatusType,
  StopTypeValue,
  StopStatusValue,
  ExpenseCategoryType,
  ExpenseStatusType,
  CargoStatusType,
  CargoMovementTypeValue,
  CurrencyType,
  TripOperationalOutcomeType,
  TripRouteTypeValue,
} from "./enums";
import type { StopPunctuality } from "./stopAppointment";
import type { StopTimes } from "./stopTimes";
import type { TripChangePolicy } from "./tripChangePolicy.types";

// ============================================================================
// VALUE OBJECTS
// ============================================================================

export interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

export interface Mileage {
  readonly start: number | null;
  readonly end: number | null;
}

export interface CargoInfo {
  readonly description: string | null;
  readonly weight: number | null;
  readonly volume: number | null;
  readonly units: number | null;
  readonly value: number | null;
}

/** Cada importe es null si el API no lo entrega al rol (portal cliente o conductor). */
export interface CostBreakdown {
  /**
   * También es null para esos roles. El tipo sigue en `number` porque
   * Facturación, que solo usa personal de oficina, lo exige así.
   */
  readonly baseRate: number;
  readonly fuelCost: number | null;
  readonly tollCost: number | null;
  readonly otherCosts: number | null;
  readonly totalCost: number | null;
}

export interface DetailedCostBreakdown {
  readonly fuel: number;
  readonly tolls: number;
  readonly driverAllowance: number;
  readonly lodging: number;
  readonly loadingUnloading: number;
  readonly parking: number;
  readonly maintenance: number;
  readonly insurance: number;
  readonly permits: number;
  readonly other: number;
  readonly totalExpenses: number;
}

export interface TripProfitability {
  readonly totalRevenue: number;
  readonly totalExpenses: number;
  readonly grossProfit: number;
  readonly profitMargin: number;
  readonly revenuePerKm: number | null;
  readonly costPerKm: number | null;
  readonly isEstimated: boolean;
}

// ============================================================================
// REFERENCE ENTITIES (para relaciones)
// ============================================================================

export interface VehicleRef {
  readonly id: string;
  readonly unitNumber: string;
  readonly licensePlate: string;
}

export interface DriverRef {
  readonly id: string;
  readonly fullName: string;
  /**
   * Contacto operativo (API `driver.phone` = celular si existe, si no fijo).
   * Opcional si el listado no lo trae.
   */
  readonly phone?: string | null;
}

/**
 * Remolque asignado al viaje con snapshot CP (ADR-0077).
 * Fuente: `trip_trailers` / respuesta `trailers[]`.
 */
export interface TripTrailerRef {
  readonly trailerId: string;
  readonly position: 1 | 2;
  readonly satSubTipoRemCode: string;
  readonly licensePlate: string;
  readonly snapshotAt: string;
}

export interface ClientRef {
  readonly id: string;
  readonly legalName: string;
  /** ADR-0096 — presente en detalle de viaje cuando el API lo envía. */
  readonly cfdiReceptorProfile?: "receptor_cfdi" | "comercial_only";
}

/**
 * ADR-0096 — intención de emisión CFDI por viaje.
 * - emitir_cfdi: ciclo fiscal canónico
 * - sin_cfdi_efectivo: liquidación sin CFDI (efectivo / abasto)
 */
export type CfdiEmissionIntent = "emitir_cfdi" | "sin_cfdi_efectivo";

/** ADR-0096 addendum — estado derivado del ledger de abonos. */
export type OperationalCashCollectionStatus =
  | "pending"
  | "partial"
  | "collected";

/** Resumen embebido en detail de viaje (`operational_cash`). */
export interface OperationalCashSummary {
  readonly status: OperationalCashCollectionStatus;
  readonly collectedTotal: number;
  readonly pendingAmount: number;
  readonly baseRate: number;
  readonly receiptCount: number;
}

/** Abono del ledger (`GET/POST …/operational-cash-receipts`). */
export interface OperationalCashReceipt {
  readonly id: string;
  readonly tripId: string;
  readonly amount: number;
  readonly collectedAt: Date;
  readonly note: string | null;
  /** B2 — default `cash` en abonos previos a migr. 266. */
  readonly paymentInstrument: "cash" | "transfer" | "check" | "other";
  readonly reference: string | null;
  /** B2 — abono perteneciente a un lote. */
  readonly batchId: string | null;
  readonly createdBy: string;
  readonly createdAt: Date;
  readonly voidedAt: Date | null;
  readonly voidedBy: string | null;
  readonly voidReason: string | null;
}

export const CFDI_EMISSION_INTENT_LABELS: Record<CfdiEmissionIntent, string> = {
  emitir_cfdi: "Con factura",
  sin_cfdi_efectivo: "Sin factura",
};

export interface TripInternalStaff {
  readonly id: string;
  readonly tripId: string;
  readonly employeeId: string;
  /** Rol en ruta (`null` si el API no envía valor reconocido). */
  readonly internalRole: "secondary_driver" | "helper" | null;
  readonly employeeFullName: string;
  readonly employeeNumber: string | null;
  readonly employeeStatus: string | null;
  readonly isPaymentResponsible: boolean;
  readonly paymentNotes: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type TripInvoiceStatus =
  | "draft"
  | "stamping"
  | "stamped"
  | "cancellation_pending"
  | "cancelled";

/**
 * Contexto devuelto por el API al cancelar un viaje con CFDI vigente u operaciones fiscales pendientes.
 */
export interface TripFiscalActionRequired {
  readonly invoiceId: string;
  readonly invoiceStatus: TripInvoiceStatus;
  readonly cfdiUuid: string | null;
  readonly suggestedActions?: readonly string[];
}

export interface TripAccessoryInvoice {
  readonly id: string;
  readonly folio: string;
  readonly status: string;
  /** null si el API no entrega el importe al rol. */
  readonly total: number | null;
}

/** Q4 / F0b — espejo del último error de stamp (GET trip → invoicing). */
export interface TripLastStampError {
  readonly code: string;
  readonly message: string;
  readonly pacCode: string | null;
  readonly hint: string | null;
  /** ADR-0113 F1 — MensajeIncidencia sanitizado (`sat_message_safe`). */
  readonly satMessageSafe?: string | null;
  readonly at: string;
  readonly by: string | null;
  readonly byName: string | null;
  readonly stopId: string | null;
}

/** Q5 / F0b — detalle de Atención fiscal (GET trip). */
export interface TripFiscalAttentionDetail {
  readonly mutationKind: string;
  readonly flaggedAt: string;
  readonly flaggedBy: string | null;
  readonly flaggedByName: string | null;
  readonly reason: string;
  readonly invoiceStatus: "stamped" | "cancellation_pending" | null;
}

/** Cancelación ya pedida de la factura de flete, según el SAT. */
export type TripFreightCancellationState =
  | "requesting"
  | "in_process"
  | "unconfirmed"
  | "rejected";

export interface TripInvoicing {
  /** BC: equivale a hasActivePrimaryInvoice (ADR-0068). */
  readonly hasActiveInvoice: boolean;
  readonly hasActivePrimaryInvoice: boolean;
  /** Primaria o `false_trip` no cancelada (ADR-0079). */
  readonly hasActivePrincipalInvoice: boolean;
  /**
   * Id del flete `primary_transport` no cancelado (banner ADR-0079).
   * Distinto de `invoiceId` (principal = primary xor false_trip).
   */
  readonly primaryTransportInvoiceId: string | null;
  /** `null` sin cancelación pedida. Ausentes con una API anterior. */
  readonly primaryTransportCancellation?: TripFreightCancellationState | null;
  readonly primaryTransportInvoiceFolio?: string | null;
  readonly canGenerateInvoice: boolean;
  readonly canGenerateAccessoryInvoice: boolean;
  /** Outcome falso + completed + sin principal activa (ADR-0079). */
  readonly canGenerateFalseTripInvoice: boolean;
  /** ADR-0081: acuerdo de prorrateo multi-RFC activo. */
  readonly hasActiveSplit: boolean;
  readonly splitLegsInvoiced: number;
  readonly splitLegsTotal: number;
  readonly canGenerateSplitShareInvoice: boolean;
  /** Alguna factura activa del viaje ya porta Carta Porte. */
  readonly cartaPorteAttached: boolean;
  readonly invoiceId: string | null;
  readonly invoiceFolio: string | null;
  /** UUID del CFDI timbrado (solo lectura / operación fiscal). */
  readonly invoiceCfdiUuid: string | null;
  readonly invoiceStatus: TripInvoiceStatus | null;
  readonly accessoryInvoices: readonly TripAccessoryInvoice[];
  readonly blockReason: string | null;
  /**
   * RFC de parada que falta para la Carta Porte. No apaga `canGenerateInvoice`:
   * el alta sigue abierta para corregirlo. Ausente en respuestas anteriores.
   */
  readonly cartaPorteBlockReason?: string | null;
  /** Q4 — null si no hay error persistido. Ausente en fixtures antiguos. */
  readonly lastStampError?: TripLastStampError | null;
}

/** ADR-0081 — estado del acuerdo de prorrateo. */
export type TripRevenueSplitStatus = "draft" | "active" | "cancelled";

export interface TripRevenueSplitLeg {
  readonly id: string;
  readonly clientId: string;
  readonly clientLegalName: string | null;
  readonly clientRfc: string | null;
  readonly sharePercent: number;
  readonly sortOrder: number;
  readonly suggestedCartaPorte: boolean;
  /** Factura `split_share` activa ligada a esta porción. */
  readonly invoiceId: string | null;
}

export interface TripRevenueSplit {
  readonly id: string;
  readonly tripId: string;
  readonly status: TripRevenueSplitStatus;
  readonly basisAmount: number;
  readonly currency: string;
  readonly notes: string | null;
  readonly legs: readonly TripRevenueSplitLeg[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Body camelCase para PUT /trips/:id/revenue-split (el client serializa a snake). */
export interface UpsertTripRevenueSplitLegInput {
  readonly clientId: string;
  readonly sharePercent: number;
  readonly suggestedCartaPorte?: boolean;
}

export interface UpsertTripRevenueSplitInput {
  readonly basisAmount: number;
  readonly currency?: string;
  readonly tripClientId?: string;
  readonly legs: readonly UpsertTripRevenueSplitLegInput[];
  readonly activate?: boolean;
  readonly notes?: string | null;
}

// ============================================================================
// CARGO MOVEMENT ENTITY
// ============================================================================

/**
 * Movimiento de Carga
 *
 * Conecta una carga con una parada (pickup o delivery parcial/total).
 * Una carga tiene 1 pickup y 0..N deliveries.
 */
export interface CargoMovement {
  readonly id?: string;
  readonly cargoId?: string;
  readonly stopId?: string;
  readonly stopIndex: number;
  readonly movementType: CargoMovementTypeValue;
  readonly weight: number | null;
  readonly units: number | null;
  readonly completedAt: Date | null;
  readonly notes: string | null;
}

// ============================================================================
// TRIP CARGO ENTITY
// ============================================================================

/**
 * Carga (Cargo/Shipment)
 * Mercancía asociada a un viaje con movimientos pickup/delivery.
 */
export interface TripCargo {
  readonly id: string;
  readonly tenantId: string;
  readonly tripId: string;
  readonly clientId: string;
  readonly client?: ClientRef;

  // Información básica
  readonly description: string;
  readonly productType: string | null;
  readonly weight: number | null;
  readonly volume: number | null;
  readonly units: number | null;
  readonly declaredValue: number | null;
  /** Aseguradora de la carga (SAT: AseguraCarga) */
  readonly aseguraCarga: string | null;
  /** Póliza del seguro de la carga (SAT: PolizaCarga) */
  readonly polizaCarga: string | null;

  // Tarifa
  /** null si el API no la entrega al rol. */
  readonly rate: number | null;
  readonly currency: CurrencyType;

  // Movimientos (pickup/delivery)
  readonly movements: CargoMovement[];

  // Estado
  readonly status: CargoStatusType;
  readonly pickedUpAt: Date | null;
  readonly deliveredAt: Date | null;
  readonly notes: string | null;
  readonly specialInstructions: string | null;

  // ── Carta Porte 3.1 — Nodo Mercancía ──────────────────────────
  readonly satProductCode: string | null; // c_ClaveProdServCP (8 dígitos)
  readonly satProductDescription: string | null; // Descripción del catálogo SAT
  readonly satUnitCode: string | null; // c_ClaveUnidad (ej: "KGM", "H87")
  readonly satUnitName: string | null; // Nombre unidad (ej: "Kilogramo")
  readonly weightInKg: number | null; // PesoEnKg (obligatorio CP)
  readonly dimensions: string | null; // Largo/Alto/Ancho (ej: "50/40/30cm")

  // Material peligroso
  readonly hazardousMaterial: boolean | null;
  readonly requiresHazmat: boolean;
  readonly hazardousMaterialCode: string | null; // c_MaterialPeligroso
  readonly packagingType: string | null; // c_TipoEmbalaje
  readonly packagingDescription: string | null;

  // Sectores regulados (Carta Porte 3.1 §6.4)
  readonly sectorRequirements: Record<string, boolean> | null;
  readonly sectorCofepris: string | null;
  readonly nombreIngredienteActivo: string | null;
  readonly nomQuimico: string | null;
  readonly denominacionGenericaProd: string | null;
  readonly denominacionDistintivaProd: string | null;
  readonly fabricante: string | null;
  readonly fechaCaducidad: string | null;
  readonly loteMedicamento: string | null;
  readonly formaFarmaceutica: string | null;
  readonly condicionesEspTransp: string | null;
  readonly registroSanitarioFolioAutorizacion: string | null;
  readonly permisoImportacion: string | null;
  readonly folioImpoVucem: string | null;
  readonly numCas: string | null;
  readonly razonSocialEmpImp: string | null;
  readonly numRegSanPlagCofepris: string | null;
  readonly datosFabricante: string | null;
  readonly datosFormulador: string | null;
  readonly datosMaquilador: string | null;
  readonly usoAutorizado: string | null;

  // Documentación aduanera (comercio exterior)
  readonly fraccionArancelaria: string | null; // 10 dígitos
  readonly uuidComercioExterior: string | null;

  // Auditoría
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
}

// ============================================================================
// TRIP EXPENSE ENTITY
// ============================================================================

/**
 * Gasto del Viaje (TripExpense)
 */
export interface TripExpense {
  readonly id: string;
  readonly tenantId: string;
  readonly tripId: string;

  // Categorización
  readonly category: ExpenseCategoryType;
  readonly subcategory: string | null;

  // ── Carta Porte 3.1 / CFDI 4.0 — Datos fiscales ──────────────
  readonly satProductCode: string | null; // c_ClaveProdServ (para CFDI)
  readonly satProductDescription: string | null;

  // Información del gasto
  readonly description: string;
  readonly quantity: number | null; // Cantidad (litros, días, etc.)
  readonly unitPrice: number | null; // Precio unitario
  readonly amount: number; // Monto total
  readonly currency: CurrencyType;
  readonly exchangeRate: number | null; // Si es moneda extranjera

  // Forma de pago (SAT)
  readonly paymentMethod: string | null; // c_FormaPago

  // Fecha y ubicación
  readonly expenseDate: Date;
  readonly location: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;

  // Comprobante/Ticket
  readonly hasReceipt: boolean;
  readonly receiptUrl: string | null;
  readonly receiptNumber: string | null; // Folio

  // CFDI (si es factura)
  readonly cfdiUuid: string | null; // UUID del CFDI
  readonly cfdiFolio: string | null; // Folio fiscal

  // Proveedor
  readonly vendorName: string | null;
  readonly vendorRfc: string | null;

  // Fuente de pago (0.35.0 — quién pagó)
  readonly paymentSource: PaymentSource;

  /**
   * Porción de combustible del regreso vacío a cuenta de la empresa.
   * Ausente se lee como false (respuesta vieja o fixture).
   */
  readonly isEmptyReturn?: boolean;

  // Estado y aprobación
  readonly status: ExpenseStatusType;
  /** Legacy API may still send `is_estimated`; UI no longer uses it. */
  readonly isEstimated?: boolean;
  readonly approvedBy: string | null;
  readonly approvedAt: Date | null;
  readonly rejectionReason: string | null;
  /** ADR-0098: autorizado por quien lo registró (único autorizador activo). */
  readonly selfSegregatedApproval?: boolean;
  readonly approverCountAtApprove?: number | null;
  /** ADR-0099: token de concurrencia que viaja como `expected_revision`. */
  readonly approvalRevision?: string | null;
  /**
   * ADR-0099 F6-0: flujo visto por quien consulta. `undefined` = el API no lo
   * informa; `null` = gasto sin flujo (decidido antes del motor).
   */
  readonly approval?: ApprovalBlock | null;
  /** Solo en respuestas de decisión (aprobar/rechazar/devolver). */
  readonly approvalOutcome?: ApprovalDecisionOutcome;

  // Notas
  readonly notes: string | null;

  // Auditoría
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
}

// ============================================================================
// TRIP STOP ENTITY
// ============================================================================

/**
 * Parada de viaje (TripStop)
 */
export interface TripStop {
  readonly id: string;
  readonly tenantId: string;
  readonly tripId: string;
  readonly sequenceOrder: number;
  readonly stopType: StopTypeValue[];
  readonly addressId: string | null;

  // Catálogo de clientes (solo operativo / UI; no Carta Porte)
  readonly clientId: string | null;
  readonly clientAddressId: string | null;

  // Dirección simplificada (texto libre)
  readonly address: string;
  readonly city: string;
  readonly state: string | null;
  readonly postalCode: string | null;

  // Coordenadas
  readonly latitude: number | null;
  readonly longitude: number | null;

  // Información de contacto
  readonly locationName: string | null;
  readonly contactName: string | null;
  readonly contactPhone: string | null;

  // Tiempos
  readonly estimatedArrival: Date | null;
  readonly actualArrival: Date | null;
  readonly estimatedDeparture: Date | null;
  readonly actualDeparture: Date | null;
  /** Origen de cada hora y lo que mandó el conductor. Ausente en API anteriores. */
  readonly times?: StopTimes | null;
  /** Cita del cliente. Ausente si la API no la manda a este rol. */
  readonly appointmentFrom?: Date | null;
  readonly appointmentTo?: Date | null;
  readonly punctuality?: StopPunctuality | null;

  // Estado
  readonly status: StopStatusValue;
  readonly notes: string | null;

  // ── Carta Porte 3.1 — Nodo Ubicación / Domicilio ──────────────
  // ID único para CP (formato: OR000001, DE000001)
  readonly idUbicacion: string | null;

  // Dirección desglosada
  readonly street: string | null;
  readonly exteriorNumber: string | null;
  readonly interiorNumber: string | null;
  readonly colonia: string | null;
  readonly reference: string | null;

  // Claves SAT (catálogos oficiales)
  readonly satCountryCode: string | null; // c_Pais (ej: "MEX")
  readonly satEstadoCode: string | null; // c_Estado (ej: "MEX", "NLE")
  readonly satMunicipioCode: string | null; // c_Municipio (ej: "028")
  readonly satLocalidadCode: string | null; // c_Localidad (ej: "05")
  readonly satColoniaCode: string | null; // c_Colonia (ej: "0001")

  // Datos del remitente/destinatario
  readonly rfcRemitenteDestinatario: string | null;
  readonly nombreRemitenteDestinatario: string | null;
  readonly destinatarioRfc?: string | null;
  readonly destinatarioNombre?: string | null;

  /** @deprecated ADR-0055 — dual-read legacy en `trip_stops` */
  readonly deliveryRfcRemitenteDestinatario: string | null;
  readonly deliveryNombreRemitenteDestinatario: string | null;

  /** Dirección catálogo origen del snapshot (auditoría). */
  readonly sourceAddressId?: string | null;

  /** FK catálogo partners + snapshot arriba (compatibilidad si el catálogo cambia). */
  readonly remitentePartnerId: string | null;
  readonly destinatarioPartnerId: string | null;

  // Distancia (obligatorio para destinos en CP)
  readonly distanceFromPreviousKm: number | null;
  readonly distanceSource:
    | "manual"
    | "mapbox_matrix"
    | "haversine_fallback"
    | null;
  readonly distanceProvider: "mapbox" | "stub" | null;
  readonly distanceConfidence: "high" | "medium" | "low" | null;
  readonly distanceComputedAt: Date | null;

  /** Resumen UI de acción de carga en la parada (opcional, backend) */
  readonly cargoActionDescription?: string | null;

  // Cargas en esta parada (opcional, para vistas)
  readonly cargos?: TripCargo[];

  // Auditoría
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

// ============================================================================
// TRIP STATUS HISTORY ENTITY
// ============================================================================

/**
 * Historial de estado del viaje
 */
export interface TripStatusHistory {
  readonly id: string;
  readonly tripId: string;
  readonly previousStatus: TripStatusType | null;
  readonly newStatus: TripStatusType;
  readonly changedBy: string | null;
  readonly changedByName: string | null;
  readonly changedAt: Date;
  readonly mileage: number | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly reason: string | null;
}

// ============================================================================
// TRIP ENTITY (Aggregate Root)
// ============================================================================

/**
 * Viaje (Trip) - Aggregate Root
 */
export type TripSettlementExceptionStatus =
  | "in_progress"
  | "approved"
  | "rejected"
  | "cancelled"
  | "superseded";

export interface TripSettlementException {
  readonly id: string;
  readonly tripId: string;
  readonly status: TripSettlementExceptionStatus;
  readonly reason: string;
  readonly requestedBy: string;
  /** Nombre del solicitante (API `requested_by_name`); null si no hay nombre usable. */
  readonly requestedByName: string | null;
  readonly approvalInstanceId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly closedAt: Date | null;
  readonly approval: ApprovalBlock | null;
}

export interface Trip {
  readonly id: string;
  readonly tenantId: string;
  readonly tripCode: string;
  readonly vehicleId: string;
  readonly driverId: string;
  readonly clientId: string | null;
  readonly originBranchId: string | null;

  // Fechas programadas
  readonly scheduledDeparture: Date;
  readonly scheduledArrival: Date | null;

  // Fechas reales
  readonly actualDeparture: Date | null;
  readonly actualArrival: Date | null;

  // Kilometraje
  readonly mileage: Mileage;

  // Ubicaciones (resumen operativo)
  readonly originCity: string;
  readonly originState: string | null;
  readonly destinationCity: string;
  readonly destinationState: string | null;

  // Resumen de carga (legacy)
  readonly cargo: CargoInfo;

  // Costos
  readonly costs: CostBreakdown;
  /**
   * SUM subtotal CFDI ingreso stamped vigentes del viaje.
   * Detail API; no confundir con `costs.baseRate` ni con `cobradoViaje`.
   * Ausente en listados.
   */
  readonly facturadoVigente?: number | null;
  /**
   * Suma de montos aplicados a CFDI ingreso stamped vigentes del viaje.
   * Detail API; no confundir con `costs.baseRate`. Ausente en listados.
   */
  readonly cobradoViaje?: number | null;
  readonly detailedCosts: DetailedCostBreakdown | null;
  readonly profitability: TripProfitability | null;

  // Estado
  readonly status: TripStatusType;
  /** ADR-0086: Clasificador de ruta ('local' | 'long_haul' | 'transfer'). */
  readonly routeType?: TripRouteTypeValue;
  /** ADR-0079: `standard` | `false_trip`. Default `standard`. */
  readonly operationalOutcome: TripOperationalOutcomeType;
  readonly falseTripDeclaredAt: Date | null;
  /** ADR-0079: UUID del usuario que declaró el falso, si el API lo envía. */
  readonly falseTripDeclaredBy: string | null;
  /** Nombre completo del declarante (JOIN users en detalle). */
  readonly falseTripDeclaredByName: string | null;
  readonly notes: string | null;
  readonly cancellationReason: string | null;
  readonly invoicing: TripInvoicing;
  /**
   * Desenlace origen: todas las cargas canceladas tras llegada al origen;
   * falta declarar falso o cancelar viaje (GET aditivo API / domain 0.53+).
   */
  readonly originNoCargoPendingOutcome: boolean;
  /**
   * Tras Devolver: falta replan de retorno antes de cerrar
   * (GET aditivo API / domain 0.53+).
   */
  readonly returnReplanRequired: boolean;
  /** Marca operativa: el viaje requiere acción fiscal (SAT / facturación). */
  readonly requiresFiscalAttention: boolean;
  /** Q5 — instante de la bandera; null si apagada o el API no lo envía. */
  readonly requiresFiscalAttentionAt?: string | null;
  /**
   * Q5 — detalle qué/cuándo/quién. Null si la bandera está apagada.
   */
  readonly fiscalAttention?: TripFiscalAttentionDetail | null;
  /**
   * Contexto puntual tras mutación (p. ej. cancelación con CFDI vigente).
   * En lecturas normales suele ser null.
   */
  readonly fiscalActionRequired: TripFiscalActionRequired | null;

  // ── Carta Porte 3.1 — Datos del complemento ──────────────────
  readonly totalDistRec: number | null; // Distancia total recorrida (km)
  readonly idCcp: string | null; // UUID del complemento (auto-generado)

  /**
   * Intención del CFDI asociado al viaje (orientación operativa / UX).
   * Validación fiscal definitiva la realiza el PAC al timbrar.
   */
  readonly cfdiDocumentIntent: "ingreso" | "traslado";

  /**
   * ADR-0096 — liquidación: emitir CFDI vs sin CFDI · efectivo.
   * Default derivado del perfil del cliente si se omite al crear.
   */
  readonly cfdiEmissionIntent: CfdiEmissionIntent;

  /**
   * ADR-0096 — cobro operativo en efectivo (solo `sin_cfdi_efectivo`).
   * Distinto de `cobradoViaje` fiscal. Snapshot = proyección del ledger.
   */
  readonly operationalCashCollectedAt: Date | null;
  readonly operationalCashAmount: number | null;
  readonly operationalCashNote: string | null;
  /**
   * ADR-0096 addendum — resumen derivado del ledger (detail).
   * Null si el API no lo envía (listados / caché parcial).
   */
  readonly operationalCash: OperationalCashSummary | null;

  /**
   * Solicitud de excepción Sin factura (detail). Ausente en listados.
   * `null` si el viaje no tiene solicitud.
   */
  readonly settlementException?: TripSettlementException | null;

  /**
   * M2 C.6 — política del motor. Solo con motor encendido y roles que editan/corrigen.
   * Ausente = motor apagado: la web guarda como hoy (sin preview ni motivo).
   */
  readonly changePolicy?: TripChangePolicy | null;

  // Auditoría
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdByName: string | null;
  readonly updatedByName: string | null;

  // Relaciones (opcionales, se cargan según contexto)
  readonly vehicle?: VehicleRef;
  readonly driver?: DriverRef;
  readonly client?: ClientRef;
  /** Remolques asignados + snapshot (ADR-0077). */
  readonly trailers?: TripTrailerRef[];
  readonly internalStaff?: TripInternalStaff[];
  readonly stops?: TripStop[];
  readonly cargos?: TripCargo[];
  readonly expenses?: TripExpense[];
  readonly statusHistory?: TripStatusHistory[];
}

// ============================================================================
// LIST ITEM (para listados con datos resumidos)
// ============================================================================

export interface TripListItem {
  readonly id: string;
  readonly tripCode: string;
  readonly vehicle: VehicleRef;
  readonly driver: DriverRef;
  readonly client: ClientRef | null;
  readonly originCity: string;
  readonly originState: string | null;
  readonly destinationCity: string;
  readonly destinationState: string | null;
  readonly scheduledDeparture: Date;
  readonly scheduledArrival: Date | null;
  readonly status: TripStatusType;
  readonly routeType?: TripRouteTypeValue;
  readonly operationalOutcome: TripOperationalOutcomeType;
  /** ADR-0096 */
  readonly cfdiEmissionIntent: CfdiEmissionIntent;
  readonly falseTripDeclaredAt: Date | null;
  readonly falseTripDeclaredBy: string | null;
  readonly cargoDescription: string | null;
  /**
   * Tarifa base del listado (F11). Ausente si el API omite `base_rate`
   * (sin `finance.read`). No usar `totalRevenue` para la columna Ingreso.
   */
  readonly baseRate?: number;
  /** Ausentes si el API los omite para el rol. */
  readonly totalCost?: number;
  readonly totalRevenue?: number;
  readonly estimatedProfit?: number;
  readonly cargoCount: number;
  readonly clientCount: number;
  readonly invoicing: TripInvoicing;
  readonly requiresFiscalAttention: boolean;
  readonly internalStaffEmployeeIds?: readonly string[];
  readonly createdAt: Date;
}

// ============================================================================
// DETAIL VIEW (extiende Trip con relaciones garantizadas)
// ============================================================================

export interface TripDetail extends Trip {
  readonly vehicle: VehicleRef;
  readonly driver: DriverRef;
  readonly client: ClientRef | undefined;
  readonly trailers: TripTrailerRef[];
  readonly stops: TripStop[];
  readonly cargos: TripCargo[];
  readonly expenses: TripExpense[];
  readonly statusHistory: TripStatusHistory[];
  readonly profitability: TripProfitability;
}

// ============================================================================
// SUMMARY TYPES
// ============================================================================

/**
 * Resumen de gastos de un viaje
 */
export interface ExpensesSummary {
  readonly total: number;
  readonly byCategory: Record<string, number>;
  readonly estimatedCount: number;
  readonly pendingCount: number;
}

/**
 * Resumen de cargas de un viaje
 */
export interface CargosSummary {
  readonly totalCargos: number;
  readonly totalWeight: number;
  readonly totalUnits: number;
  readonly totalRevenue: number;
  readonly pendingCount: number;
  readonly deliveredCount: number;
}

// ============================================================================
// WORKBENCH SUMMARY (ADR-0090 — centro operativo de viajes)
// ============================================================================

/**
 * Conteos por estado para el awareness strip del workbench de viajes.
 * Workaround v0.5: se compone con N queries `limit=1` mientras
 * el endpoint `GET /trips/workbench-summary` no exista en el API.
 */
export interface TripWorkbenchSummary {
  readonly draft: number;
  readonly scheduled: number;
  readonly inProgress: number;
  readonly completed: number;
  readonly cancelled: number;
  readonly fiscalAttention: number;
  readonly overdue: number;
}

/** Totales del workbench Por facturar (`GET /trips/invoiceable-summary`). */
export interface TripInvoiceableSummary {
  readonly ready: number;
  readonly prorationPending: number;
  readonly blocked: number;
  readonly total: number;
  /** Σ base_rate del bucket ready (Inicio Q15 / F0b). */
  /** Ausente si el API lo omite para el rol. */
  readonly readyAmount?: number;
}

/** Retraso D33 en ítem de ops-day (salida no realizada o llegada tarde). */
export type TripOpsDayDelayKind = "departure" | "arrival";

/** De dónde salió la hora. `unconfirmed`: la del viaje no es la que mandó el conductor. */
export type TripOpsDayTimeSource =
  | "registered"
  | "trip_close"
  | "calculated_at_close"
  | "unconfirmed";

/** Ítem de GET /trips/ops-day-summary (≤6; orden retraso → por salir → en ruta → llegaron). */
export interface TripOpsDayItem {
  readonly id: string;
  readonly tripCode: string;
  readonly originCity: string;
  readonly destinationCity: string;
  readonly status: string;
  readonly scheduledDeparture: string | null;
  readonly scheduledArrival: string | null;
  readonly actualDeparture: string | null;
  readonly actualArrival: string | null;
  /** `undefined` si la API no manda el origen. */
  readonly actualDepartureSource?: TripOpsDayTimeSource | null;
  readonly actualArrivalSource?: TripOpsDayTimeSource | null;
  readonly delayKind: TripOpsDayDelayKind | null;
  readonly delayMs: number | null;
  readonly driverFullName: string | null;
  readonly vehicleUnitNumber: string | null;
}

/** GET /trips/ops-day-summary — Viajes de hoy + desglose retraso (F0b / F1–F2). */
export interface TripOpsDaySummary {
  readonly counts: {
    departing: number;
    inProgress: number;
    overdue: number;
    arrived: number;
  };
  readonly overdueBreakdown: {
    departureLate: number;
    arrivalLate: number;
  };
  readonly items: readonly TripOpsDayItem[];
  readonly nextTrip?: TripOpsDayItem;
  /** Citas (paradas) vencidas sin llegada. Ausente si la API no la manda. */
  readonly overdueAppointments?: {
    count: number;
    oldestDueAt: string | null;
    oldestTripId: string | null;
  };
}
