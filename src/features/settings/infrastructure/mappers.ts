/**
 * Settings API Mappers
 * Clean Architecture - Infrastructure Layer
 *
 * Transforma los datos entre el formato de la API (snake_case)
 * y el formato del dominio (camelCase).
 *
 * Ubicación: src/features/settings/infrastructure/mappers.ts
 */

import {
  FinkokEmitterStatuses,
  type CompanySettings,
  type CompanyAddress,
  type BillingSettings,
  type CertificateKind,
  type FinkokEmitter,
  type FinkokEmitterStatus,
  type NotificationSettings,
  type PacProvider,
  type UpdateCompanySettingsDTO,
  type UpdateBillingSettingsDTO,
  type UpdateNotificationSettingsDTO,
  type TestPacConnectionPayload,
  type TestPacConnectionResult,
  type PacTestErrorType,
} from "../domain";
import { config } from "@shared/config";
import type { ClientAddress } from "@features/clients/domain";
import type { ClientAddressApiResponse } from "@features/clients/domain";
import {
  mapClientAddressFromApi,
  toApiCreateClientAddress,
} from "@features/clients/infrastructure/mappers";

// ============================================================================
// API RESPONSE TYPES (snake_case from backend)
// ============================================================================

export interface ApiCompanyAddressResponse {
  street: string;
  exterior_number: string;
  interior_number: string | null;
  neighborhood: string;
  city: string;
  municipality: string;
  state: string;
  state_code: string;
  postal_code: string;
  country: string;
}

export interface ApiCompanySettingsResponse {
  id: string;
  tenant_id: string;
  legal_name: string;
  trade_name: string | null;
  rfc: string;
  regimen_fiscal: string;
  regimen_fiscal_descripcion: string | null;
  email: string;
  phone: string | null;
  website: string | null;
  logo_url: string | null;
  /** Legacy (texto libre); opcional si el API ya migró a `addresses` */
  address?: ApiCompanyAddressResponse | null;
  /** Domicilio fiscal unificado embebido (si el API lo incluye) */
  company_address?: ClientAddressApiResponse | null;
  lugar_expedicion: string;
  created_at: string;
  updated_at: string;
}

function resolvePublicAssetUrl(url: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (!url.startsWith("/")) return url;

  const base = new URL(config.api.baseUrl, window.location.origin);
  return `${base.origin}${url}`;
}

export interface ApiFinkokEmitterResponse {
  status: string;
  detail: string | null;
  checked_at: string | null;
  taxpayer_id: string | null;
  registration_enabled?: boolean;
}

export interface ApiBillingSettingsResponse {
  id: string;
  tenant_id: string;
  pac_provider: string;
  pac_username: string;
  pac_password_configured: boolean;
  certificate_configured: boolean;
  certificate_expiry: string | null;
  /** F4: `csd` | `fiel` | `unknown` | null (legado no verificado). */
  certificate_kind?: string | null;
  certificate_serial?: string | null;
  /** A7: número de certificado SAT (20 dígitos). */
  certificate_number?: string | null;
  certificate_fingerprint_sha256?: string | null;
  certificate_classified_at?: string | null;
  default_uso_cfdi: string;
  default_forma_pago: string;
  default_metodo_pago: string;
  serie_factura: string;
  folio_inicial: number;
  test_mode: boolean;
  clave_producto_servicio: string;
  clave_unidad: string;
  moneda: string;
  tasa_iva: number | string;
  /** Consecutivo real de `serie_factura`, calculado sobre las facturas emitidas. */
  next_folio?: number;
  /** True cuando ya hay facturas en la serie configurada. */
  has_issued_invoices?: boolean;
  /** Kill-switch FINKOK_REGISTRATION_ENABLED (pedido registro clientes). */
  finkok_registration_enabled?: boolean;
  /** Cache RFC emisor ante Finkok (embed). */
  finkok_emitter?: ApiFinkokEmitterResponse | null;
  created_at: string;
  updated_at: string;
}

const FINKOK_EMITTER_STATUS_SET = new Set<string>(
  Object.values(FinkokEmitterStatuses),
);

function normalizeFinkokEmitterStatus(raw: string): FinkokEmitterStatus {
  if (FINKOK_EMITTER_STATUS_SET.has(raw)) {
    return raw as FinkokEmitterStatus;
  }
  return FinkokEmitterStatuses.ERROR;
}

export function mapFinkokEmitter(
  api: ApiFinkokEmitterResponse,
  registrationEnabledFallback = false,
): FinkokEmitter {
  return {
    status: normalizeFinkokEmitterStatus(api.status),
    detail: api.detail ?? null,
    checkedAt: api.checked_at ?? null,
    taxpayerId: api.taxpayer_id ?? null,
    registrationEnabled:
      typeof api.registration_enabled === "boolean"
        ? api.registration_enabled
        : registrationEnabledFallback,
  };
}

export interface ApiNotificationSettingsResponse {
  id: string;
  tenant_id: string;
  email_notifications: boolean;
  sms_notifications: boolean;
  push_notifications: boolean;
  trip_reminders: boolean;
  trip_reminder_hours: number;
  maintenance_alerts: boolean;
  maintenance_alert_days: number;
  document_expiry_alerts: boolean;
  document_expiry_days: number;
  daily_digest: boolean;
  digest_time: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// MAPPERS: API → Domain
// ============================================================================

export function mapCompanyAddress(
  api: ApiCompanyAddressResponse,
): CompanyAddress {
  return {
    street: api.street,
    exteriorNumber: api.exterior_number,
    interiorNumber: api.interior_number,
    neighborhood: api.neighborhood,
    city: api.city,
    municipality: api.municipality,
    state: api.state,
    stateCode: api.state_code,
    postalCode: api.postal_code,
    country: api.country,
  };
}

export function mapCompanySettings(
  api: ApiCompanySettingsResponse,
  fiscalAddress: ClientAddress | null,
): CompanySettings {
  const legacyCompanyAddress =
    api.address != null ? mapCompanyAddress(api.address) : null;

  return {
    id: api.id,
    tenantId: api.tenant_id,
    legalName: api.legal_name,
    tradeName: api.trade_name,
    rfc: api.rfc,
    regimenFiscal: api.regimen_fiscal,
    regimenFiscalDescripcion: api.regimen_fiscal_descripcion,
    email: api.email,
    phone: api.phone,
    website: api.website,
    logoUrl: resolvePublicAssetUrl(api.logo_url),
    fiscalAddress,
    legacyCompanyAddress,
    lugarExpedicion: api.lugar_expedicion,
    createdAt: new Date(api.created_at),
    updatedAt: new Date(api.updated_at),
  };
}

/** Si el API devuelve `company_address` embebido, mapearlo a dominio */
export function mapEmbeddedCompanyAddress(
  api: ApiCompanySettingsResponse,
): ClientAddress | null {
  if (!api.company_address) return null;
  return mapClientAddressFromApi(api.company_address);
}

function normalizeCertificateKind(raw: unknown): CertificateKind | null {
  if (raw === "csd" || raw === "fiel" || raw === "unknown") {
    return raw;
  }
  return null;
}

export function mapBillingSettings(
  api: ApiBillingSettingsResponse,
): BillingSettings {
  const normalizedMoneda = String(api.moneda ?? "")
    .trim()
    .toUpperCase();
  const rawTasaIva =
    typeof api.tasa_iva === "number" ? api.tasa_iva : Number.parseFloat(api.tasa_iva);
  const finkokRegistrationEnabled = Boolean(api.finkok_registration_enabled);
  const finkokEmitter = api.finkok_emitter
    ? mapFinkokEmitter(api.finkok_emitter, finkokRegistrationEnabled)
    : null;

  return {
    id: api.id,
    tenantId: api.tenant_id,
    pacProvider: api.pac_provider as PacProvider,
    pacUsername: api.pac_username,
    pacPasswordConfigured: api.pac_password_configured,
    certificateConfigured: api.certificate_configured,
    certificateExpiry: api.certificate_expiry,
    certificateKind: normalizeCertificateKind(api.certificate_kind),
    certificateSerial:
      typeof api.certificate_serial === "string" && api.certificate_serial.trim()
        ? api.certificate_serial.trim()
        : null,
    // A7 PUNTO DE MAPEO: `certificate_number`; ausente → null (UI cae a serial hex).
    certificateNumber:
      typeof api.certificate_number === "string" && api.certificate_number.trim()
        ? api.certificate_number.trim()
        : null,
    certificateFingerprintSha256:
      typeof api.certificate_fingerprint_sha256 === "string" &&
      api.certificate_fingerprint_sha256.trim()
        ? api.certificate_fingerprint_sha256.trim()
        : null,
    certificateClassifiedAt:
      typeof api.certificate_classified_at === "string" &&
      api.certificate_classified_at.trim()
        ? api.certificate_classified_at.trim()
        : null,
    defaultUsoCfdi: api.default_uso_cfdi,
    defaultFormaPago: api.default_forma_pago,
    defaultMetodoPago: api.default_metodo_pago,
    serieFactura: api.serie_factura,
    folioInicial: api.folio_inicial,
    testMode: api.test_mode,
    claveProductoServicio: api.clave_producto_servicio,
    claveUnidad: api.clave_unidad,
    moneda: normalizedMoneda,
    tasaIva: Number.isFinite(rawTasaIva) ? rawTasaIva : 0.16,
    nextFolio:
      typeof api.next_folio === "number" && api.next_folio > 0
        ? api.next_folio
        : null,
    hasIssuedInvoices: Boolean(api.has_issued_invoices),
    finkokRegistrationEnabled,
    finkokEmitter,
    createdAt: new Date(api.created_at),
    updatedAt: new Date(api.updated_at),
  };
}

export function mapNotificationSettings(
  api: ApiNotificationSettingsResponse,
): NotificationSettings {
  return {
    id: api.id,
    tenantId: api.tenant_id,
    emailNotifications: api.email_notifications,
    smsNotifications: api.sms_notifications,
    pushNotifications: api.push_notifications,
    tripReminders: api.trip_reminders,
    tripReminderHours: api.trip_reminder_hours,
    maintenanceAlerts: api.maintenance_alerts,
    maintenanceAlertDays: api.maintenance_alert_days,
    documentExpiryAlerts: api.document_expiry_alerts,
    documentExpiryDays: api.document_expiry_days,
    dailyDigest: api.daily_digest,
    digestTime: api.digest_time,
    createdAt: new Date(api.created_at),
    updatedAt: new Date(api.updated_at),
  };
}

// ============================================================================
// MAPPERS: Domain → API (for requests)
// ============================================================================

export function toApiUpdateCompanySettings(
  dto: UpdateCompanySettingsDTO,
): Record<string, unknown> {
  const apiData: Record<string, unknown> = {};

  if (dto.legalName !== undefined) apiData.legal_name = dto.legalName;
  if (dto.tradeName !== undefined) apiData.trade_name = dto.tradeName;
  if (dto.rfc !== undefined) apiData.rfc = dto.rfc;
  if (dto.regimenFiscal !== undefined)
    apiData.regimen_fiscal = dto.regimenFiscal;
  if (dto.email !== undefined) apiData.email = dto.email;
  if (dto.phone !== undefined) apiData.phone = dto.phone;
  if (dto.website !== undefined) apiData.website = dto.website;

  if (dto.lugarExpedicion !== undefined)
    apiData.lugar_expedicion = dto.lugarExpedicion;

  if (dto.fiscalAddress !== undefined) {
    const { id, ...fiscalFields } = dto.fiscalAddress;
    apiData.fiscal_address = {
      ...(id ? { id } : {}),
      ...toApiCreateClientAddress(fiscalFields),
    };
  }

  return apiData;
}

export function toApiUpdateBillingSettings(
  dto: UpdateBillingSettingsDTO,
): Record<string, unknown> {
  const apiData: Record<string, unknown> = {};

  if (dto.pacProvider !== undefined) apiData.pac_provider = dto.pacProvider;
  if (dto.pacUsername !== undefined) apiData.pac_username = dto.pacUsername;
  if (dto.pacPassword !== undefined) apiData.pac_password = dto.pacPassword;
  if (dto.defaultUsoCfdi !== undefined)
    apiData.default_uso_cfdi = dto.defaultUsoCfdi;
  if (dto.defaultFormaPago !== undefined)
    apiData.default_forma_pago = dto.defaultFormaPago;
  if (dto.defaultMetodoPago !== undefined)
    apiData.default_metodo_pago = dto.defaultMetodoPago;
  if (dto.serieFactura !== undefined) apiData.serie_factura = dto.serieFactura;
  if (dto.folioInicial !== undefined) apiData.folio_inicial = dto.folioInicial;
  if (dto.testMode !== undefined) apiData.test_mode = dto.testMode;
  if (dto.claveProductoServicio !== undefined)
    apiData.clave_producto_servicio = dto.claveProductoServicio;
  if (dto.claveUnidad !== undefined) apiData.clave_unidad = dto.claveUnidad;
  if (dto.moneda !== undefined) apiData.moneda = dto.moneda;
  if (dto.tasaIva !== undefined) apiData.tasa_iva = dto.tasaIva;

  return apiData;
}

// ============================================================================
// TEST PAC CONNECTION
// ============================================================================

export interface ApiTestPacConnectionResponse {
  success: boolean;
  message: string;
  provider: string | null;
  environment: "production" | "sandbox" | null;
  error_type: PacTestErrorType | null;
}

/** Convierte el payload camelCase del formulario a snake_case para la API */
export function toApiTestPacConnection(
  payload: TestPacConnectionPayload,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (payload.pacProvider !== undefined) body.pac_provider = payload.pacProvider;
  if (payload.pacUsername !== undefined) body.pac_username = payload.pacUsername;
  if (payload.pacPassword !== undefined) body.pac_password = payload.pacPassword;
  return body;
}

/** Convierte la respuesta snake_case de la API a camelCase del dominio */
export function mapTestPacConnection(
  api: ApiTestPacConnectionResponse,
): TestPacConnectionResult {
  return {
    success: api.success,
    message: api.message,
    provider: (api.provider as PacProvider) ?? null,
    environment: api.environment,
    errorType: api.error_type,
  };
}

export function toApiUpdateNotificationSettings(
  dto: UpdateNotificationSettingsDTO,
): Record<string, unknown> {
  const apiData: Record<string, unknown> = {};

  if (dto.emailNotifications !== undefined)
    apiData.email_notifications = dto.emailNotifications;
  if (dto.smsNotifications !== undefined)
    apiData.sms_notifications = dto.smsNotifications;
  if (dto.pushNotifications !== undefined)
    apiData.push_notifications = dto.pushNotifications;
  if (dto.tripReminders !== undefined)
    apiData.trip_reminders = dto.tripReminders;
  if (dto.tripReminderHours !== undefined)
    apiData.trip_reminder_hours = dto.tripReminderHours;
  if (dto.maintenanceAlerts !== undefined)
    apiData.maintenance_alerts = dto.maintenanceAlerts;
  if (dto.maintenanceAlertDays !== undefined)
    apiData.maintenance_alert_days = dto.maintenanceAlertDays;
  if (dto.documentExpiryAlerts !== undefined)
    apiData.document_expiry_alerts = dto.documentExpiryAlerts;
  if (dto.documentExpiryDays !== undefined)
    apiData.document_expiry_days = dto.documentExpiryDays;
  if (dto.dailyDigest !== undefined) apiData.daily_digest = dto.dailyDigest;
  if (dto.digestTime !== undefined) apiData.digest_time = dto.digestTime;

  return apiData;
}
