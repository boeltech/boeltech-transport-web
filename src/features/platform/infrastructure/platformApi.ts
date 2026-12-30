import {
  apiClient,
  type ApiPaginatedResponse,
  type ApiSingleResponse,
  type MappedPaginatedResult,
  type MappedSingleResult,
} from "@shared/api";
import type {
  CreatePlatformTenantPayload,
  CreatePlatformTenantResult,
  PlatformAdminActivation,
  PlatformBillingPlan,
  PlatformMetrics,
  PlatformPulse,
  PlatformTenantDetail,
  PlatformTenantHealth,
  PlatformTenantListItem,
  PlatformTenantsQueryParams,
  PlatformUserJSON,
  UpdateDeclaredFleetPayload,
  UpdatePlatformTenantStatusPayload,
  RotateAdminCredentialsPayload,
  PlatformAuditLogItem,
  PlatformAuditLogQueryParams,
  PlatformTenantSubscription,
  PlatformTenantStampUsage,
  PlatformTenantEntitlements,
  PlatformModuleCatalogItem,
  PlatformStampPackCatalogItem,
  PlatformTenantStampPackBalance,
  UpsertPlatformTenantSubscriptionPayload,
  MutatePlatformEntitlementPayload,
  GrantPlatformStampPackPayload,
  PlatformArListQueryParams,
  PlatformChargeRun,
  PlatformChargeRunQueryParams,
  PlatformCloseRun,
  PlatformCloseRunQueryParams,
  PlatformSaasArRow,
  PlatformSaasInvoice,
  PlatformSaasInvoiceDetail,
  PlatformVoidedSaasInvoice,
  PlatformSaasInvoiceEvent,
  PlatformReconciliationPreview,
  PlatformPlanChangePreview,
  PlatformEntitlementMutationPreview,
  PlatformEntitlementPreviewAction,
  PlatformSubscriptionUpsertPreview,
  AssignPlatformPlanPayload,
  AssignPlatformPlanResult,
  IssuePlatformSaasInvoicePayload,
  IssuePlatformSaasInvoiceDraftPayload,
  ChangeSaasInvoiceDueDatePayload,
  VoidPlatformSaasInvoicePayload,
  PlatformLoginResult,
  PlatformMfaStatus,
} from "../domain/entities";
import type {
  BillingPaymentMethod,
  SaasInvoicePayResult,
} from "@features/billing/domain/entities";
import {
  mapPlatformBillingPlan,
  mapPlatformMetrics,
  mapPlatformPulse,
  mapPlatformTenantDetail,
  mapPlatformTenantHealth,
  mapPlatformTenantListItem,
  mapPlatformUser,
  mapPlatformAuditLogItem,
  mapPlatformTenantSubscription,
  mapPlatformTenantStampUsage,
  mapPlatformTenantEntitlements,
  mapPlatformModuleCatalogItem,
  mapPlatformStampPackCatalogItem,
  mapPlatformTenantStampPackBalance,
  mapPlatformSaasArRow,
  mapPlatformSaasInvoice,
  mapPlatformSaasInvoiceDetail,
  mapPlatformVoidedSaasInvoice,
  mapPlatformCloseRun,
  mapPlatformChargeRun,
  mapPlatformReconciliationPreview,
  mapPlatformPlanChangePreview,
  mapPlatformSubscriptionUpsertPreview,
  mapPlatformEntitlementMutationPreview,
  mapAssignPlatformPlanResult,
  mapAdminActivation,
  mapCreatePlatformTenantResult,
  toApiCreatePlatformTenant,
  toApiUpdateDeclaredFleet,
  toApiUpdatePlatformTenantStatus,
  isApiPlatformMfaChallenge,
  type ApiPlatformBillingPlan,
  type ApiPlatformMetrics,
  type ApiPlatformPulse,
  type ApiPlatformTenantHealth,
  type ApiPlatformTenantListItem,
  type ApiPlatformTenantDetail,
  type ApiCreatePlatformTenantData,
  type ApiPlatformAdminActivation,
  type ApiPlatformUser,
  type ApiPlatformAuditLogItem,
  type ApiPlatformSaasArRow,
  type ApiPlatformSaasInvoice,
  type ApiPlatformSaasInvoiceDetail,
  type ApiPlatformVoidedSaasInvoice,
  type ApiPlatformCloseRun,
  type ApiPlatformChargeRun,
  type ApiPlatformReconciliationRow,
  type ApiPlatformPlanChangePreview,
  type ApiPlatformSubscriptionUpsertPreview,
  type ApiPlatformEntitlementMutationPreview,
  type ApiAssignPlatformPlanResult,
  type ApiPlatformLoginData,
  mapBillingPaymentMethod,
  mapSaasInvoicePayResult,
  type ApiBillingPaymentMethod,
  type ApiSaasInvoicePayResult,
} from "./mappers";
import type {
  ApiBillingEntitlements,
  ApiBillingSubscription,
  ApiBillingUsage,
} from "@features/billing/infrastructure/mappers";

const BASE = "/platform";

export const platformApi = {
  login: async (credentials: {
    email: string;
    password: string;
  }): Promise<PlatformLoginResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformLoginData>
    >(`${BASE}/auth/login`, credentials);

    const data = response.data;
    if (isApiPlatformMfaChallenge(data)) {
      return {
        needsMfa: true,
        mfaChallengeToken: data.mfa_challenge_token,
        mfaChallengeExpiresAt: data.mfa_challenge_expires_at,
      };
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      user: mapPlatformUser(data.user),
    };
  },

  verifyMfaLogin: async (payload: {
    mfaChallengeToken: string;
    code: string;
  }): Promise<{
    accessToken: string;
    refreshToken: string;
    user: PlatformUserJSON;
  }> => {
    const response = await apiClient.post<
      ApiSingleResponse<{
        access_token: string;
        refresh_token: string;
        user: ApiPlatformUser;
      }>
    >(
      `${BASE}/auth/mfa/verify`,
      {
        mfa_challenge_token: payload.mfaChallengeToken,
        code: payload.code,
      },
      { authScope: "platform" },
    );

    return {
      accessToken: response.data.access_token,
      refreshToken: response.data.refresh_token,
      user: mapPlatformUser(response.data.user),
    };
  },

  logout: async (refreshToken?: string | null): Promise<void> => {
    await apiClient.post(
      `${BASE}/auth/logout`,
      refreshToken ? { refresh_token: refreshToken } : {},
      { authScope: "platform" },
    );
  },

  getMfaStatus: async (): Promise<PlatformMfaStatus> => {
    const response = await apiClient.get<
      ApiSingleResponse<{ enabled: boolean; enabled_at: string | null }>
    >(`${BASE}/auth/mfa/status`, { authScope: "platform" });
    return {
      enabled: response.data.enabled,
      enabledAt: response.data.enabled_at,
    };
  },

  setupMfa: async (): Promise<{ otpauthUrl: string; secret: string }> => {
    const response = await apiClient.post<
      ApiSingleResponse<{ otpauth_url: string; secret: string }>
    >(`${BASE}/auth/mfa/setup`, {}, { authScope: "platform" });
    return {
      otpauthUrl: response.data.otpauth_url,
      secret: response.data.secret,
    };
  },

  confirmMfa: async (
    code: string,
  ): Promise<{ recoveryCodes: string[] }> => {
    const response = await apiClient.post<
      ApiSingleResponse<{ recovery_codes: string[] }>
    >(`${BASE}/auth/mfa/confirm`, { code }, { authScope: "platform" });
    return { recoveryCodes: response.data.recovery_codes };
  },

  disableMfa: async (payload: {
    password: string;
    code: string;
  }): Promise<void> => {
    await apiClient.post(`${BASE}/auth/mfa/disable`, payload, {
      authScope: "platform",
    });
  },

  refresh: async (
    refreshToken: string,
  ): Promise<{ accessToken: string; refreshToken: string }> => {
    const response = await apiClient.post<
      ApiSingleResponse<{
        access_token: string;
        refresh_token: string;
      }>
    >(`${BASE}/auth/refresh`, { refreshToken }, { authScope: "platform" });

    return {
      accessToken: response.data.access_token,
      refreshToken: response.data.refresh_token,
    };
  },

  getProfile: async (): Promise<PlatformUserJSON> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformUser>>(
      `${BASE}/auth/profile`,
      { authScope: "platform" },
    );
    return mapPlatformUser(response.data);
  },

  getMetrics: async (): Promise<PlatformMetrics> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformMetrics>>(
      `${BASE}/metrics`,
      { authScope: "platform" },
    );
    return mapPlatformMetrics(response.data);
  },

  getPulse: async (): Promise<PlatformPulse> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformPulse>>(
      `${BASE}/pulse`,
      { authScope: "platform" },
    );
    return mapPlatformPulse(response.data);
  },

  listPlans: async (): Promise<PlatformBillingPlan[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformBillingPlan[]>
    >(`${BASE}/plans`, { authScope: "platform" });
    return response.data.map(mapPlatformBillingPlan);
  },

  listTenants: async (
    params?: PlatformTenantsQueryParams,
  ): Promise<MappedPaginatedResult<PlatformTenantListItem>> => {
    const queryParams: Record<string, unknown> = {
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
    };
    if (params?.status) queryParams.status = params.status;
    if (params?.subscriptionStatus) {
      queryParams.subscription_status = params.subscriptionStatus;
    }
    if (params?.planCode) queryParams.plan_code = params.planCode;
    if (params?.search) queryParams.search = params.search;
    if (params?.lifecycleStage) {
      queryParams.lifecycle_stage = params.lifecycleStage;
    }
    if (params?.healthMin != null) queryParams.health_min = params.healthMin;
    if (params?.healthMax != null) queryParams.health_max = params.healthMax;
    if (params?.atRisk === true) queryParams.at_risk = true;
    if (params?.atRisk === false) queryParams.at_risk = false;
    if (params?.moduleCode) queryParams.module_code = params.moduleCode;

    const response = await apiClient.get<
      ApiPaginatedResponse<ApiPlatformTenantListItem>
    >(`${BASE}/tenants`, {
      params: queryParams,
      authScope: "platform",
    });

    return {
      data: response.data.map(mapPlatformTenantListItem),
      pagination: {
        page: response.pagination.page,
        limit: response.pagination.limit,
        total: response.pagination.total,
        totalPages: response.pagination.total_pages,
      },
    };
  },

  getTenantById: async (
    id: string,
  ): Promise<MappedSingleResult<PlatformTenantDetail>> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformTenantDetail>
    >(`${BASE}/tenants/${id}`, { authScope: "platform" });
    return {
      data: mapPlatformTenantDetail(response.data),
      message: response.message,
    };
  },

  getTenantHealth: async (id: string): Promise<PlatformTenantHealth> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformTenantHealth>
    >(`${BASE}/tenants/${id}/health`, { authScope: "platform" });
    return mapPlatformTenantHealth(response.data);
  },

  createTenant: async (
    payload: CreatePlatformTenantPayload,
  ): Promise<MappedSingleResult<CreatePlatformTenantResult>> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiCreatePlatformTenantData>
    >(`${BASE}/tenants`, toApiCreatePlatformTenant(payload), {
      authScope: "platform",
    });
    return {
      data: mapCreatePlatformTenantResult(response.data),
      message: response.message,
    };
  },

  resendAdminActivation: async (
    id: string,
  ): Promise<MappedSingleResult<PlatformAdminActivation>> => {
    const response = await apiClient.post<
      ApiSingleResponse<{ admin_activation: ApiPlatformAdminActivation }>
    >(`${BASE}/tenants/${id}/admin-activation/resend`, {}, {
      authScope: "platform",
    });
    return {
      data: mapAdminActivation(response.data.admin_activation),
      message: response.message,
    };
  },

  rotateAdminCredentials: async (
    id: string,
    payload: RotateAdminCredentialsPayload,
  ): Promise<MappedSingleResult<PlatformAdminActivation>> => {
    const response = await apiClient.post<
      ApiSingleResponse<{ admin_activation: ApiPlatformAdminActivation }>
    >(
      `${BASE}/tenants/${id}/admin-activation/rotate-credentials`,
      {
        password: payload.password,
        resendActivation: payload.resendActivation ?? true,
      },
      { authScope: "platform" },
    );
    return {
      data: mapAdminActivation(response.data.admin_activation),
      message: response.message,
    };
  },

  updateTenantStatus: async (
    id: string,
    payload: UpdatePlatformTenantStatusPayload,
  ): Promise<MappedSingleResult<PlatformTenantListItem>> => {
    const response = await apiClient.patch<
      ApiSingleResponse<ApiPlatformTenantListItem>
    >(
      `${BASE}/tenants/${id}/status`,
      toApiUpdatePlatformTenantStatus(payload),
      { authScope: "platform" },
    );
    return {
      data: mapPlatformTenantListItem(response.data),
      message: response.message,
    };
  },

  updateDeclaredFleet: async (
    id: string,
    payload: UpdateDeclaredFleetPayload,
  ): Promise<
    MappedSingleResult<{
      id: string;
      declaredFleetBand: string | null;
      declaredFleetUnits: number | null;
      planCode: string | null;
    }>
  > => {
    const response = await apiClient.patch<
      ApiSingleResponse<{
        id: string;
        declared_fleet_band: string | null;
        declared_fleet_units: number | null;
        plan_code: string | null;
      }>
    >(`${BASE}/tenants/${id}/declared-fleet`, toApiUpdateDeclaredFleet(payload), {
      authScope: "platform",
    });
    return {
      data: {
        id: response.data.id,
        declaredFleetBand: response.data.declared_fleet_band,
        declaredFleetUnits: response.data.declared_fleet_units,
        planCode: response.data.plan_code,
      },
      message: response.message,
    };
  },

  previewTenantPlan: async (
    tenantId: string,
    planCode: string,
  ): Promise<PlatformPlanChangePreview> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformPlanChangePreview>
    >(
      `${BASE}/tenants/${tenantId}/plan:preview`,
      { plan_code: planCode },
      { authScope: "platform" },
    );
    return mapPlatformPlanChangePreview(response.data);
  },

  assignTenantPlan: async (
    tenantId: string,
    payload: AssignPlatformPlanPayload,
  ): Promise<MappedSingleResult<AssignPlatformPlanResult>> => {
    const response = await apiClient.patch<
      ApiSingleResponse<ApiAssignPlatformPlanResult>
    >(
      `${BASE}/tenants/${tenantId}/plan`,
      {
        plan_code: payload.planCode,
        reason: payload.reason,
      },
      { authScope: "platform" },
    );
    return {
      data: mapAssignPlatformPlanResult(response.data),
      message: response.message,
    };
  },

  previewTenantEntitlement: async (
    tenantId: string,
    payload: {
      moduleCode: string;
      action: PlatformEntitlementPreviewAction;
    },
  ): Promise<PlatformEntitlementMutationPreview> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformEntitlementMutationPreview>
    >(
      `${BASE}/tenants/${tenantId}/entitlements:preview`,
      {
        module_code: payload.moduleCode,
        action: payload.action,
      },
      { authScope: "platform" },
    );
    return mapPlatformEntitlementMutationPreview(response.data);
  },

  listBillingReconciliation: async (
    periodKey: string,
  ): Promise<PlatformReconciliationPreview[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformReconciliationRow[]>
    >(`${BASE}/billing/reconciliation`, {
      params: {
        period_key: periodKey,
        format: "json",
      },
      authScope: "platform",
    });
    return (response.data ?? []).map(mapPlatformReconciliationPreview);
  },

  listAuditLog: async (
    params?: PlatformAuditLogQueryParams,
  ): Promise<MappedPaginatedResult<PlatformAuditLogItem>> => {
    const queryParams: Record<string, unknown> = {
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
    };
    if (params?.action) queryParams.action = params.action;
    if (params?.targetTenantId) {
      queryParams.target_tenant_id = params.targetTenantId;
    }
    if (params?.createdFrom) queryParams.created_from = params.createdFrom;
    if (params?.createdTo) queryParams.created_to = params.createdTo;

    const response = await apiClient.get<
      ApiPaginatedResponse<ApiPlatformAuditLogItem>
    >(`${BASE}/audit-log`, {
      params: queryParams,
      authScope: "platform",
    });

    return {
      data: response.data.map(mapPlatformAuditLogItem),
      pagination: {
        page: response.pagination.page,
        limit: response.pagination.limit,
        total: response.pagination.total,
        totalPages: response.pagination.total_pages,
      },
    };
  },

  getTenantSubscription: async (
    tenantId: string,
  ): Promise<PlatformTenantSubscription> => {
    const response = await apiClient.get<ApiSingleResponse<ApiBillingSubscription>>(
      `${BASE}/tenants/${tenantId}/subscription`,
      { authScope: "platform" },
    );
    return mapPlatformTenantSubscription(response.data);
  },

  previewTenantSubscription: async (
    tenantId: string,
    payload: UpsertPlatformTenantSubscriptionPayload,
  ): Promise<PlatformSubscriptionUpsertPreview> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformSubscriptionUpsertPreview>
    >(
      `${BASE}/tenants/${tenantId}/subscription:preview`,
      {
        plan_code: payload.planCode,
        status: payload.status,
        billing_cycle: payload.billingCycle,
        trial_ends_at: payload.trialEndsAt,
        notes: payload.notes,
      },
      { authScope: "platform" },
    );
    return mapPlatformSubscriptionUpsertPreview(response.data);
  },

  upsertTenantSubscription: async (
    tenantId: string,
    payload: UpsertPlatformTenantSubscriptionPayload,
  ): Promise<PlatformTenantSubscription> => {
    const response = await apiClient.post<ApiSingleResponse<ApiBillingSubscription>>(
      `${BASE}/tenants/${tenantId}/subscription`,
      {
        plan_code: payload.planCode,
        status: payload.status,
        billing_cycle: payload.billingCycle,
        trial_ends_at: payload.trialEndsAt,
        notes: payload.notes,
      },
      { authScope: "platform" },
    );
    return mapPlatformTenantSubscription(response.data);
  },

  getTenantStampUsage: async (
    tenantId: string,
  ): Promise<PlatformTenantStampUsage> => {
    const response = await apiClient.get<ApiSingleResponse<ApiBillingUsage>>(
      `${BASE}/tenants/${tenantId}/usage`,
      { authScope: "platform" },
    );
    return mapPlatformTenantStampUsage(response.data);
  },

  getTenantEntitlements: async (
    tenantId: string,
  ): Promise<PlatformTenantEntitlements> => {
    const response = await apiClient.get<ApiSingleResponse<ApiBillingEntitlements>>(
      `${BASE}/tenants/${tenantId}/entitlements`,
      { authScope: "platform" },
    );
    return mapPlatformTenantEntitlements(response.data);
  },

  mutateTenantEntitlement: async (
    tenantId: string,
    payload: MutatePlatformEntitlementPayload,
  ): Promise<PlatformTenantEntitlements> => {
    const response = await apiClient.post<ApiSingleResponse<ApiBillingEntitlements>>(
      `${BASE}/tenants/${tenantId}/entitlements`,
      {
        module_code: payload.moduleCode,
        action: payload.action === "activate" ? "activate" : "deactivate",
      },
      { authScope: "platform" },
    );
    return mapPlatformTenantEntitlements(response.data);
  },

  listModules: async (): Promise<PlatformModuleCatalogItem[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<
        Array<{
          code: string;
          name: string;
          kind: string;
          price_ea_cents: number | null;
          price_ga_cents: number | null;
          member_codes: string[];
          active_tenant_count?: number | null;
        }>
      >
    >(`${BASE}/modules`, { authScope: "platform" });
    return response.data.map(mapPlatformModuleCatalogItem);
  },

  listStampPackCatalog: async (): Promise<PlatformStampPackCatalogItem[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<
        Array<{
          code: string;
          name: string;
          stamps: number;
          price_cents: number;
          is_active: boolean;
          sort_order: number;
        }>
      >
    >(`${BASE}/stamp-packs`, { authScope: "platform" });
    return response.data.map(mapPlatformStampPackCatalogItem);
  },

  getTenantStampPacks: async (
    tenantId: string,
  ): Promise<PlatformTenantStampPackBalance> => {
    const response = await apiClient.get<
      ApiSingleResponse<{
        prepaid_remaining: number;
        prepaid_purchased: number;
        prepaid_consumed: number;
        packs: Array<{
          id: string;
          tenant_id: string;
          catalog_code: string;
          stamps_purchased: number;
          stamps_remaining: number;
          price_cents: number;
          expires_at: string | null;
          notes: string | null;
          created_at: string;
        }>;
      }>
    >(`${BASE}/tenants/${tenantId}/stamp-packs`, { authScope: "platform" });
    return mapPlatformTenantStampPackBalance(response.data);
  },

  grantTenantStampPack: async (
    tenantId: string,
    payload: GrantPlatformStampPackPayload,
  ): Promise<PlatformTenantStampPackBalance> => {
    const response = await apiClient.post<
      ApiSingleResponse<{
        prepaid_remaining: number;
        prepaid_purchased: number;
        prepaid_consumed: number;
        packs: Array<{
          id: string;
          tenant_id: string;
          catalog_code: string;
          stamps_purchased: number;
          stamps_remaining: number;
          price_cents: number;
          expires_at: string | null;
          notes: string | null;
          created_at: string;
        }>;
      }>
    >(
      `${BASE}/tenants/${tenantId}/stamp-packs`,
      {
        catalog_code: payload.catalogCode,
        notes: payload.notes ?? null,
        ...(payload.idempotencyKey
          ? { idempotency_key: payload.idempotencyKey }
          : {}),
      },
      { authScope: "platform" },
    );
    return mapPlatformTenantStampPackBalance(response.data);
  },

  downloadTenantReconciliationCsv: async (
    tenantId: string,
    periodKey: string,
  ): Promise<void> => {
    const params = new URLSearchParams({
      format: "csv",
      tenant_id: tenantId,
      period_key: periodKey,
    });
    const filename = `billing-reconciliation-${tenantId.slice(0, 8)}-${periodKey}.csv`;
    await apiClient.downloadFile(
      `${BASE}/billing/reconciliation?${params.toString()}`,
      filename,
      { authScope: "platform" },
    );
  },

  getArCloseRun: async (
    params?: PlatformCloseRunQueryParams,
  ): Promise<{
    data: PlatformCloseRun;
    pagination: MappedPaginatedResult<unknown>["pagination"];
  }> => {
    const queryParams: Record<string, unknown> = {
      page: params?.page ?? 1,
      page_size: params?.pageSize ?? 25,
    };
    if (params?.periodKey) queryParams.period_key = params.periodKey;
    if (params?.tenantId) queryParams.tenant_id = params.tenantId;
    if (params?.include) queryParams.include = params.include;

    const response = await apiClient.get<{
      data: ApiPlatformCloseRun;
      pagination: { page: number; page_size: number; total: number };
    }>(`${BASE}/billing/ar/close-run`, {
      params: queryParams,
      authScope: "platform",
    });

    const pageSize = response.pagination.page_size;
    const total = response.pagination.total;
    return {
      data: mapPlatformCloseRun(response.data),
      pagination: {
        page: response.pagination.page,
        limit: pageSize,
        total,
        totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
      },
    };
  },

  getArChargeRun: async (
    params?: PlatformChargeRunQueryParams,
  ): Promise<{
    data: PlatformChargeRun;
    pagination: MappedPaginatedResult<unknown>["pagination"];
  }> => {
    const queryParams: Record<string, unknown> = {
      page: params?.page ?? 1,
      page_size: params?.pageSize ?? 25,
    };
    if (params?.runId) queryParams.run_id = params.runId;
    if (params?.periodKey) queryParams.period_key = params.periodKey;
    if (params?.tenantId) queryParams.tenant_id = params.tenantId;

    const response = await apiClient.get<{
      data: ApiPlatformChargeRun;
      pagination: { page: number; page_size: number; total: number };
    }>(`${BASE}/billing/ar/charge-run`, {
      params: queryParams,
      authScope: "platform",
    });

    const pageSize = response.pagination.page_size;
    const total = response.pagination.total;
    return {
      data: mapPlatformChargeRun(response.data),
      pagination: {
        page: response.pagination.page,
        limit: pageSize,
        total,
        totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
      },
    };
  },

  listAr: async (
    params?: PlatformArListQueryParams,
  ): Promise<MappedPaginatedResult<PlatformSaasArRow>> => {
    const queryParams: Record<string, unknown> = {
      page: params?.page ?? 1,
      page_size: params?.pageSize ?? 25,
    };
    if (params?.status) queryParams.status = params.status;
    if (params?.periodKey) queryParams.period_key = params.periodKey;
    if (params?.tenantId) queryParams.tenant_id = params.tenantId;
    if (params?.minDaysOverdue != null) {
      queryParams.min_days_overdue = params.minDaysOverdue;
    }

    const response = await apiClient.get<{
      data: ApiPlatformSaasArRow[];
      pagination: { page: number; page_size: number; total: number };
    }>(`${BASE}/billing/ar`, {
      params: queryParams,
      authScope: "platform",
    });

    const pageSize = response.pagination.page_size;
    const total = response.pagination.total;
    return {
      data: response.data.map(mapPlatformSaasArRow),
      pagination: {
        page: response.pagination.page,
        limit: pageSize,
        total,
        totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
      },
    };
  },

  listTenantSaasInvoices: async (
    tenantId: string,
  ): Promise<PlatformSaasInvoice[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformSaasInvoice[]>
    >(`${BASE}/tenants/${tenantId}/saas-invoices`, {
      authScope: "platform",
    });
    return response.data.map(mapPlatformSaasInvoice);
  },

  getTenantSaasInvoice: async (
    tenantId: string,
    invoiceId: string,
  ): Promise<PlatformSaasInvoiceDetail> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformSaasInvoiceDetail>
    >(`${BASE}/tenants/${tenantId}/saas-invoices/${invoiceId}`, {
      authScope: "platform",
    });
    return mapPlatformSaasInvoiceDetail(response.data);
  },

  getTenantSaasInvoiceTimeline: async (
    tenantId: string,
    invoiceId: string,
  ): Promise<PlatformSaasInvoiceEvent[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<{ events: PlatformSaasInvoiceEvent[] }>
    >(`${BASE}/tenants/${tenantId}/saas-invoices/${invoiceId}/timeline`, {
      authScope: "platform",
    });
    return (response.data.events ?? []).map((e) => ({
      type: e.type,
      at: e.at,
      actor: e.actor ?? null,
      data: e.data ?? {},
    }));
  },

  issueSaasInvoice: async (
    tenantId: string,
    payload: IssuePlatformSaasInvoicePayload,
  ): Promise<PlatformSaasInvoiceDetail> => {
    const { adjustment } = payload;
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformSaasInvoiceDetail>
    >(
      `${BASE}/tenants/${tenantId}/saas-invoices`,
      {
        period_key: payload.periodKey,
        status: payload.status ?? "open",
        notes: payload.notes ?? null,
        due_days: payload.dueDays ?? 14,
        ...(adjustment
          ? {
              adjustment: {
                ...(adjustment.billedMotrices != null
                  ? { billed_motrices: adjustment.billedMotrices }
                  : {}),
                ...(adjustment.discountPercent != null
                  ? { discount_percent: adjustment.discountPercent }
                  : {}),
                reason: adjustment.reason,
                expected_total_cents: adjustment.expectedTotalCents,
              },
            }
          : {}),
      },
      { authScope: "platform" },
    );
    return mapPlatformSaasInvoiceDetail(response.data);
  },

  /**
   * POST /platform/tenants/:id/saas-invoices/:invoiceId/issue
   * Promote draft → open (optional due_days, default 14).
   */
  issueSaasInvoiceDraft: async (
    tenantId: string,
    invoiceId: string,
    payload?: IssuePlatformSaasInvoiceDraftPayload,
  ): Promise<PlatformSaasInvoiceDetail> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformSaasInvoiceDetail>
    >(
      `${BASE}/tenants/${tenantId}/saas-invoices/${invoiceId}/issue`,
      { due_days: payload?.dueDays ?? 14 },
      { authScope: "platform" },
    );
    return mapPlatformSaasInvoiceDetail(response.data);
  },

  /** Solo mueve la fecha. `notified: false` = no salió el correo (o no se pidió). */
  changeSaasInvoiceDueDate: async (
    tenantId: string,
    invoiceId: string,
    payload: ChangeSaasInvoiceDueDatePayload,
  ): Promise<{ invoice: PlatformSaasInvoiceDetail; notified: boolean }> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformSaasInvoiceDetail & { notified?: boolean }>
    >(
      `${BASE}/tenants/${tenantId}/saas-invoices/${invoiceId}/due-date`,
      { due_date: payload.dueDate, reason: payload.reason, notify: payload.notify },
      { authScope: "platform" },
    );
    return {
      invoice: mapPlatformSaasInvoiceDetail(response.data),
      notified: response.data.notified === true,
    };
  },

  voidSaasInvoice: async (
    tenantId: string,
    invoiceId: string,
    payload: VoidPlatformSaasInvoicePayload,
  ): Promise<PlatformVoidedSaasInvoice> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiPlatformVoidedSaasInvoice>
    >(
      `${BASE}/tenants/${tenantId}/saas-invoices/${invoiceId}/void`,
      {
        void_reason_code: payload.voidReasonCode,
        void_reason: payload.voidReason?.trim() || null,
        ...(payload.replacement?.items?.length
          ? {
              replacement: {
                expected_total_cents: payload.replacement.expectedTotalCents,
                items: payload.replacement.items.map((item) => ({
                  kind: item.kind,
                  code: item.code ?? null,
                  description: item.description,
                  quantity: item.quantity,
                  unit_price_cents: item.unitPriceCents,
                  ...(item.totalCents != null
                    ? { total_cents: item.totalCents }
                    : {}),
                })),
              },
            }
          : {}),
      },
      { authScope: "platform" },
    );
    return mapPlatformVoidedSaasInvoice(response.data);
  },

  /** GET /platform/tenants/:id/payment-methods (owner + support RO). */
  listTenantPaymentMethods: async (
    tenantId: string,
  ): Promise<BillingPaymentMethod[]> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiBillingPaymentMethod[]>
    >(`${BASE}/tenants/${tenantId}/payment-methods`, {
      authScope: "platform",
    });
    return (response.data ?? []).map(mapBillingPaymentMethod);
  },

  /**
   * POST /platform/tenants/:id/saas-invoices/:invoiceId/charge-stripe (owner).
   * Cargo SaaS AR — ADR-0076 (no CFDI de flete).
   */
  chargeSaasInvoiceStripe: async (
    tenantId: string,
    invoiceId: string,
  ): Promise<SaasInvoicePayResult> => {
    const response = await apiClient.post<
      ApiSingleResponse<ApiSaasInvoicePayResult>
    >(
      `${BASE}/tenants/${tenantId}/saas-invoices/${invoiceId}/charge-stripe`,
      {},
      { authScope: "platform" },
    );
    return mapSaasInvoicePayResult(response.data);
  },

  getTenantReconciliationJson: async (
    tenantId: string,
    periodKey: string,
  ): Promise<PlatformReconciliationPreview | null> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformReconciliationRow[]>
    >(`${BASE}/billing/reconciliation`, {
      params: {
        tenant_id: tenantId,
        period_key: periodKey,
        format: "json",
      },
      authScope: "platform",
    });
    const row = response.data[0];
    return row ? mapPlatformReconciliationPreview(row) : null;
  },

  /** GET /platform/tenants/:id/fiscal-policy — solo lectura. */
  getTenantFiscalPolicy: async (
    tenantId: string,
  ): Promise<{ sinCfdiMode: string }> => {
    const response = await apiClient.get<{
      data: { sin_cfdi_mode: string };
    }>(`${BASE}/tenants/${tenantId}/fiscal-policy`, {
      authScope: "platform",
    });
    return { sinCfdiMode: response.data.sin_cfdi_mode };
  },
};
