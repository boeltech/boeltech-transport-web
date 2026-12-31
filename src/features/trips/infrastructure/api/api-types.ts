/**
 * Trip API Response Types
 * Clean Architecture - Infrastructure Layer
 *
 * Tipos que representan la estructura exacta de las respuestas del backend.
 * Todos en snake_case para coincidir con el formato JSON del servidor.
 *
 * NOTA: Estos tipos SOLO se usan en los mappers.
 *       El resto de la aplicación usa los tipos de dominio (camelCase).
 *
 * Ubicación: src/features/trips/infrastructure/api/api-types.ts
 */

import type {
  TripStatusType,
  StopTypeValue,
  StopStatusValue,
  ExpenseCategoryType,
  ExpenseStatusType,
  CargoStatusType,
  CargoMovementTypeValue,
} from "@features/trips/domain";
import type { ApiApprovalBlockRaw } from "@features/approvals";
import type { StopPunctualityStatus } from "@features/trips/domain";
import type { ApiStopTimes } from "./stop-times-mappers";

// ============================================================================
// REFERENCE RESPONSES
// ============================================================================

export interface ApiVehicleRefResponse {
  id: string;
  unit_number: string;
  license_plate: string;
}

export interface ApiDriverRefResponse {
  id: string;
  full_name: string;
  /**
   * Contacto operativo del API (celular del empleado si existe; si no, teléfono).
   * Presente en detalle de viaje cuando el API lo envía.
   */
  phone?: string | null;
  mobile_phone?: string | null;
}

/** Asignación remolque + snapshot CP (ADR-0077). */
export interface ApiTripTrailerResponse {
  trailer_id: string;
  position: number;
  sat_sub_tipo_rem_code: string;
  license_plate: string;
  snapshot_at: string;
}

export interface ApiClientRefResponse {
  id: string;
  legal_name: string;
  /** ADR-0096 */
  cfdi_receptor_profile?: "receptor_cfdi" | "comercial_only";
}

export interface ApiTripFiscalActionRequiredResponse {
  invoice_id: string;
  invoice_status: "draft" | "stamping" | "stamped" | "cancellation_pending" | "cancelled";
  cfdi_uuid?: string | null;
  suggested_actions?: string[];
}

export interface ApiTripAccessoryInvoice {
  id: string;
  folio: string;
  status: string;
  /** Omitido para los roles cliente y conductor (HS-61). */
  total?: number;
}

/** Q4 / F0b — espejo last_stamp_error en GET trip.invoicing. */
export interface ApiTripLastStampError {
  code: string;
  message: string;
  pac_code: string | null;
  hint: string | null;
  /** ADR-0113 F1 — MensajeIncidencia sanitizado (opcional). */
  sat_message_safe?: string | null;
  at: string;
  by: string | null;
  by_name: string | null;
  stop_id: string | null;
}

/** Q5 / F0b — fiscal_attention en GET trip. */
export interface ApiTripFiscalAttentionDetail {
  mutation_kind: string;
  flagged_at: string;
  flagged_by: string | null;
  flagged_by_name: string | null;
  reason: string;
  invoice_status: "stamped" | "cancellation_pending" | null;
}

export interface ApiTripInvoicingResponse {
  has_active_invoice?: boolean;
  has_active_primary_invoice?: boolean;
  has_active_principal_invoice?: boolean;
  /** Flete primary_transport no cancelado (banner ADR-0079). */
  primary_transport_invoice_id?: string | null;
  /** Se omiten para Cliente y Conductor y en una API anterior. */
  primary_transport_cancellation?:
    | "requesting"
    | "in_process"
    | "unconfirmed"
    | "rejected"
    | null;
  primary_transport_invoice_folio?: string | null;
  can_generate_invoice?: boolean;
  can_generate_accessory_invoice?: boolean;
  can_generate_false_trip_invoice?: boolean;
  /** ADR-0081 */
  has_active_split?: boolean;
  split_legs_invoiced?: number;
  split_legs_total?: number;
  can_generate_split_share_invoice?: boolean;
  carta_porte_attached?: boolean;
  invoice_id?: string | null;
  invoice_folio?: string | null;
  invoice_cfdi_uuid?: string | null;
  invoice_status?: "draft" | "stamping" | "stamped" | "cancellation_pending" | "cancelled" | null;
  accessory_invoices?: ApiTripAccessoryInvoice[];
  block_reason?: string | null;
  carta_porte_block_reason?: string | null;
  last_stamp_error?: ApiTripLastStampError | null;
}

/** ADR-0081 — respuesta GET/PUT/DELETE /trips/:id/revenue-split */
export interface ApiTripRevenueSplitLegResponse {
  id: string;
  client_id: string;
  client_legal_name: string | null;
  client_rfc: string | null;
  share_percent: number;
  sort_order: number;
  suggested_carta_porte: boolean;
  invoice_id: string | null;
}

export interface ApiTripRevenueSplitResponse {
  id: string;
  trip_id: string;
  status: "draft" | "active" | "cancelled";
  basis_amount: number;
  currency: string;
  notes: string | null;
  legs: ApiTripRevenueSplitLegResponse[];
  created_at: string;
  updated_at: string;
}

export interface ApiTripInternalStaffResponse {
  id: string;
  trip_id: string;
  employee_id: string;
  employee_full_name: string;
  employee_number: string | null;
  employee_status: string | null;
  /** Legacy: el front ya no persiste rol; el API puede seguir enviandolo. */
  internal_role?: string | null;
  is_payment_responsible: boolean;
  payment_notes: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// CARGO MOVEMENT RESPONSE
// ============================================================================

export interface ApiCargoMovementResponse {
  id: string;
  cargo_id: string;
  stop_id: string;
  stop_index: number;
  movement_type: CargoMovementTypeValue;
  weight: number | null;
  units: number | null;
  completed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// CARGO RESPONSE
// ============================================================================

export interface ApiCargoResponse {
  id: string;
  tenant_id: string;
  trip_id: string;
  client_id: string;
  client?: ApiClientRefResponse;

  // Información básica
  description: string;
  product_type: string | null;
  weight: number | null;
  volume: number | null;
  units: number | null;
  /** Omitido para el rol conductor (HS-61). */
  declared_value?: number | null;
  asegura_carga?: string | null;
  poliza_carga?: string | null;

  // Tarifa
  /** Omitida para los roles cliente y conductor (HS-61). */
  rate?: number;
  currency: string;

  // Movimientos
  movements: ApiCargoMovementResponse[];

  // Estado
  status: CargoStatusType;
  picked_up_at?: string | null;
  delivered_at?: string | null;
  notes: string | null;
  special_instructions: string | null;

  // Carta Porte 3.1
  sat_product_code: string | null;
  sat_product_description: string | null;
  sat_unit_code: string | null;
  sat_unit_name: string | null;
  weight_in_kg: number | null;
  dimensions: string | null;

  // Material peligroso
  hazardous_material: boolean | null;
  requires_hazmat?: boolean | null;
  hazardous_material_code: string | null;
  packaging_type: string | null;
  packaging_description: string | null;

  // Sectores regulados (Carta Porte 3.1 §6.4)
  sector_requirements?: Record<string, boolean> | null;
  sector_cofepris?: string | null;
  nombre_ingrediente_activo?: string | null;
  nom_quimico?: string | null;
  denominacion_generica_prod?: string | null;
  denominacion_distintiva_prod?: string | null;
  fabricante?: string | null;
  fecha_caducidad?: string | null;
  lote_medicamento?: string | null;
  forma_farmaceutica?: string | null;
  condiciones_esp_transp?: string | null;
  registro_sanitario_folio_autorizacion?: string | null;
  permiso_importacion?: string | null;
  folio_impo_vucem?: string | null;
  num_cas?: string | null;
  razon_social_emp_imp?: string | null;
  num_reg_san_plag_cofepris?: string | null;
  datos_fabricante?: string | null;
  datos_formulador?: string | null;
  datos_maquilador?: string | null;
  uso_autorizado?: string | null;

  // Comercio exterior
  fraccion_arancelaria: string | null;
  uuid_comercio_exterior: string | null;

  // Auditoría
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

// ============================================================================
// EXPENSE RESPONSE
// ============================================================================

export interface ApiExpenseResponse {
  id: string;
  tenant_id: string;
  trip_id: string;

  // Categorización
  category: ExpenseCategoryType;
  subcategory: string | null;

  // CFDI 4.0
  sat_product_code: string | null;
  sat_product_description: string | null;

  // Información del gasto
  description: string;
  quantity: number | null;
  unit_price: number | null;
  amount: number;
  currency: string;
  exchange_rate: number | null;

  // Forma de pago
  payment_method: string | null;

  // Fecha y ubicación
  expense_date: string;
  location: string | null;
  latitude: number | null;
  longitude: number | null;

  // Comprobante
  has_receipt: boolean;
  receipt_url: string | null;
  receipt_number: string | null;

  // CFDI
  cfdi_uuid: string | null;
  cfdi_folio: string | null;

  // Proveedor
  vendor_name: string | null;
  vendor_rfc: string | null;

  // Fuente de pago (0.35.0)
  payment_source?: string | null;

  /** Porción de combustible del regreso vacío. Ausente en respuestas anteriores a F2. */
  is_empty_return?: boolean;

  // Estado
  status: ExpenseStatusType;
  /** Legacy; API may omit or always send false. Not used by UI. */
  is_estimated?: boolean;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  self_segregated_approval?: boolean | null;
  approver_count_at_approve?: number | null;
  approval_revision?: string | null;
  approval?: ApiApprovalBlockRaw | null;
  approval_outcome?: string | null;

  // Notas
  notes: string | null;

  // Auditoría
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

// ============================================================================
// STOP RESPONSE
// ============================================================================

export interface ApiStopResponse {
  id: string;
  tenant_id: string;
  trip_id: string;
  sequence_order: number;
  stop_type: StopTypeValue[];
  address_id?: string | null;
  source_address_id?: string | null;

  /** Metadato UI: cliente para precargar direcciones */
  client_id?: string | null;
  /** Metadato UI: fila de client_addresses seleccionada */
  client_address_id?: string | null;

  // Dirección
  address: string;
  city: string;
  state: string | null;
  postal_code: string | null;

  // Coordenadas
  latitude: string | number | null;
  longitude: string | number | null;

  // Contacto
  location_name: string | null;
  contact_name: string | null;
  contact_phone: string | null;

  // Tiempos
  estimated_arrival: string | null;
  actual_arrival: string | null;
  estimated_departure: string | null;
  actual_departure: string | null;
  times?: ApiStopTimes | null;
  appointment_from?: string | null;
  appointment_to?: string | null;
  punctuality?: {
    status: StopPunctualityStatus;
    late_minutes: number | null;
    due_at: string | null;
  } | null;

  // Estado
  status: StopStatusValue;
  notes: string | null;

  // Carta Porte 3.1
  id_ubicacion: string | null;
  street: string | null;
  exterior_number: string | null;
  interior_number: string | null;
  colonia: string | null;
  reference: string | null;

  // Claves SAT
  sat_country_code?: string | null;
  sat_state_code?: string | null;
  sat_municipality_code?: string | null;
  sat_locality_code?: string | null;
  sat_neighborhood_code?: string | null;
  // Backward-compat aliases during rollout.
  sat_estado_code?: string | null;
  sat_municipio_code?: string | null;
  sat_localidad_code?: string | null;
  sat_colonia_code?: string | null;

  // Remitente/Destinatario
  rfc_remitente_destinatario: string | null;
  nombre_remitente_destinatario: string | null;
  destinatario_rfc?: string | null;
  destinatario_name?: string | null;

  /** @deprecated ADR-0055 — dual-read legacy */
  delivery_rfc_remitente_destinatario?: string | null;
  delivery_nombre_remitente_destinatario?: string | null;
  remitente_partner_id?: string | null;
  destinatario_partner_id?: string | null;

  // Distancia
  distance_from_previous_km: number | null;
  distance_source?: "manual" | "mapbox_matrix" | "haversine_fallback" | null;
  distance_provider?: "mapbox" | "stub" | null;
  distance_confidence?: "high" | "medium" | "low" | null;
  distance_computed_at?: string | null;

  // Auditoría
  created_at: string;
  updated_at: string;
}

// ============================================================================
// STATUS HISTORY RESPONSE
// ============================================================================

export interface ApiStatusHistoryResponse {
  id: string;
  trip_id: string;
  previous_status: TripStatusType | null;
  new_status: TripStatusType;
  changed_by: string | null;
  changed_by_name: string | null;
  changed_at: string;
  mileage: number | null;
  latitude: string | number | null;
  longitude: string | number | null;
  reason: string | null;
}

// ============================================================================
// TRIP RESPONSE (detalle completo)
// ============================================================================

export interface ApiTripResponse {
  id: string;
  tenant_id: string;
  trip_code: string;
  vehicle_id: string;
  driver_id: string;
  client_id: string | null;
  origin_branch_id?: string | null;

  // Fechas
  scheduled_departure: string;
  scheduled_arrival: string | null;
  actual_departure: string | null;
  actual_arrival: string | null;

  // Kilometraje
  start_mileage: number | null;
  end_mileage: number | null;

  // Ubicaciones (resumen operativo)
  origin_city: string;
  origin_state: string | null;
  destination_city: string;
  destination_state: string | null;

  // Carga (legacy)
  cargo_description: string | null;
  cargo_weight: string | number | null;
  cargo_volume: string | number | null;
  cargo_units: number | null;
  cargo_value: string | number | null;

  // Costos
  /** Omitidos para los roles cliente y conductor (HS-61). */
  base_rate?: string | number;
  fuel_cost?: string | number;
  toll_cost?: string | number;
  other_costs?: string | number;
  total_cost?: string | number;
  /**
   * SUM subtotal CFDI ingreso stamped vigentes (detail).
   * No es base_rate ni cobrado_viaje.
   */
  facturado_vigente?: string | number | null;
  /**
   * Suma de montos aplicados a CFDI ingreso stamped vigentes (detail).
   * No es base_rate.
   */
  cobrado_viaje?: string | number | null;

  // Estado
  status: TripStatusType;
  /** ADR-0086 — clase de ruta operativa */
  route_type?: "local" | "long_haul" | "transfer";
  operational_outcome?: "standard" | "false_trip";
  false_trip_declared_at?: string | null;
  false_trip_declared_by?: string | null;
  /** Nombre del declarante (API detail JOIN users). */
  false_trip_declared_by_name?: string | null;
  notes: string | null;
  cancellation_reason: string | null;
  invoicing?: ApiTripInvoicingResponse;
  requires_fiscal_attention?: boolean;
  requires_fiscal_attention_at?: string | null;
  fiscal_attention?: ApiTripFiscalAttentionDetail | null;
  fiscal_action_required?: ApiTripFiscalActionRequiredResponse | null;
  /** Desenlace origen (domain 0.53+): todas cancelled → falso o cancelar viaje. */
  origin_no_cargo_pending_outcome?: boolean;
  /** Desenlace retorno (domain 0.53+): returned sin replan posterior. */
  return_replan_required?: boolean;

  // Carta Porte 3.1 — distancia registrada / id complemento (cuando aplique)
  total_dist_rec: number | null;
  id_ccp: string | null;

  /** Ingreso vs traslado — metadato fiscal / UX */
  cfdi_document_intent?: "ingreso" | "traslado";

  /** ADR-0096 — liquidación sin CFDI vs emitir */
  cfdi_emission_intent?: "emitir_cfdi" | "sin_cfdi_efectivo";

  /** ADR-0096 — cobro operativo (proyección del ledger) */
  operational_cash_collected_at?: string | null;
  operational_cash_amount?: number | string | null;
  operational_cash_note?: string | null;
  /** ADR-0096 addendum — resumen derivado (detail) */
  operational_cash?: {
    status: "pending" | "partial" | "collected";
    collected_total: number | string;
    pending_amount: number | string;
    base_rate: number | string;
    receipt_count: number | string;
  } | null;
  /** Detail. Solicitud de excepción Sin factura. */
  settlement_exception?: {
    id: string;
    trip_id: string;
    status: "in_progress" | "approved" | "rejected" | "cancelled" | "superseded";
    reason: string;
    requested_by: string;
    /** Nombre del solicitante; null si el JOIN no trae nombre usable. */
    requested_by_name?: string | null;
    approval_instance_id: string | null;
    created_at: string;
    updated_at: string;
    closed_at: string | null;
    approval?: Record<string, unknown> | null;
  } | null;

  // Auditoría
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  created_by_name?: string | null;
  updated_by_name?: string | null;

  /**
   * M2 C.6 — política del motor. Solo con motor on + roles edit/corregir.
   * Su presencia indica a la web que el motor está encendido.
   */
  change_policy?: {
    invoice: {
      id: string | null;
      folio: string | null;
      state: string;
      stamping_state: "in_progress" | "unresponsive" | null;
    };
    types: Record<
      string,
      {
        mode: string;
        outcome: string;
        requires_reason: boolean;
        reason_code: string | null;
        action: string | null;
        stamping_state?: "in_progress" | "unresponsive" | null;
      }
    >;
  };

  // Relaciones (opcionales)
  vehicle?: ApiVehicleRefResponse;
  driver?: ApiDriverRefResponse;
  client?: ApiClientRefResponse | null;
  /** Asignación remolques + snapshot (ADR-0077). API puede enviar `trailers`. */
  trailers?: ApiTripTrailerResponse[];
  internal_staff?: ApiTripInternalStaffResponse[];
  stops?: ApiStopResponse[];
  cargos?: ApiCargoResponse[];
  expenses?: ApiExpenseResponse[];
  status_history?: ApiStatusHistoryResponse[];
}

/** ADR-0096 addendum — abono del ledger operativo. */
export interface ApiOperationalCashReceiptResponse {
  id: string;
  trip_id: string;
  amount: number | string;
  collected_at: string;
  note: string | null;
  payment_instrument?: string;
  reference?: string | null;
  batch_id?: string | null;
  created_by: string;
  created_at: string;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
}

// ============================================================================
// TRIP LIST ITEM RESPONSE
// ============================================================================

export interface ApiTripListItemResponse {
  id: string;
  trip_code: string;
  vehicle_id: string;
  vehicle_unit_number: string;
  vehicle_license_plate: string;
  driver_id: string;
  driver_full_name: string;
  client_id: string | null;
  client_legal_name: string | null;
  origin_city: string;
  origin_state: string | null;
  destination_city: string;
  destination_state: string | null;
  scheduled_departure: string;
  scheduled_arrival: string | null;
  status: TripStatusType;
  /** ADR-0086 — clase de ruta operativa */
  route_type?: "local" | "long_haul" | "transfer";
  operational_outcome?: "standard" | "false_trip";
  /** ADR-0096 — listado debe proyectarlo para prestamp / badge Factura. */
  cfdi_emission_intent?: "emitir_cfdi" | "sin_cfdi_efectivo";
  false_trip_declared_at?: string | null;
  false_trip_declared_by?: string | null;
  /** Nombre del declarante (API detail JOIN users). */
  false_trip_declared_by_name?: string | null;
  cargo_description: string | null;
  /** F11: omitido si el caller no tiene `finance.read`. */
  base_rate?: string | number | null;
  total_cost?: string | number;
  total_revenue?: string | number;
  estimated_profit?: string | number;
  cargo_count: number;
  client_count: number;
  internal_staff_count?: number;
  internal_staff_employee_ids?: string[];
  invoicing?: ApiTripInvoicingResponse;
  requires_fiscal_attention?: boolean;
  created_at: string;
}

// ============================================================================
// CREATE TRIP RESPONSE (transaccional)
// ============================================================================

export interface ApiCreateTripWarning {
  code: string;
  message: string;
  vehicle_id?: string;
  driver_id?: string;
  trailer_id?: string;
  conflicting_trip_id?: string;
  conflicting_trip_code?: string;
}

export interface ApiCreateTripResponse {
  message: string;
  data: {
    trip: ApiTripResponse;
    summary: {
      trip_id: string;
      trip_code: string;
      stops_created: number;
      cargos_created: number;
      expenses_created: number;
      final_status: string;
    };
  };
  /** Soft overlap (ADR-0071 reserve); top-level, snake_case from API. */
  warnings?: ApiCreateTripWarning[];
}

// ============================================================================
// EXPENSES SUMMARY RESPONSE
// ============================================================================

export interface ApiExpensesSummaryResponse {
  total: number;
  by_category: Record<string, number>;
  estimated_count: number;
  pending_count: number;
}

// ============================================================================
// PAGINATED RESPONSE
// ============================================================================

// export interface ApiPaginatedResponse<T> {
//   data: T[];
//   pagination: {
//     page: number;
//     limit: number;
//     total: number;
//     total_pages: number;
//   };
// }

// ============================================================================
// ACTION RESPONSE (para operaciones sin datos de retorno)
// ============================================================================

// export interface ApiActionResponse {
//   message: string;
//   success: boolean;
// }
