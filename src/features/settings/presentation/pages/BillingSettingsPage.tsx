/**
 * BillingSettingsPage — hub «Datos para facturar» (F5 · DF1–DF6).
 *
 * Franja de 5 requisitos · sello en panel · precargas duales · Timbrado visible.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Info, Loader2 } from "lucide-react";
import { validateInvoicePaymentTerms } from "@boeltech/cfdi-domain";

import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import {
  FormStickyActions,
  FormValidationSummary,
  UnsavedChangesDialog,
} from "@shared/ui/form";
import { Skeleton } from "@shared/ui/skeleton";
import { useUnsavedChangesGuard } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { ROLES } from "@shared/constants/roles";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";

import { SettingsPageShell } from "@shared/ui/page-shells";
import { useStampingReadiness } from "@features/invoicing/application";
import { BillingCertificateCard } from "../components/BillingCertificateCard";
import { BillingDefaultsCard } from "../components/BillingDefaultsCard";
import { BillingMoreConfigCard } from "../components/BillingMoreConfigCard";
import { BillingNumberingCard } from "../components/BillingNumberingCard";
import { BillingReadinessCard } from "../components/BillingReadinessCard";
import { BillingStampingCard } from "../components/BillingStampingCard";
import {
  useBillingSettings,
  useCompanySettings,
  useUpdateBillingSettings,
  useTestPacConnection,
  useVerifyFinkokEmitter,
  useRegisterFinkokEmitter,
} from "../../application/hooks";
import {
  resolveSelectablePacProvider,
  PacProviders,
  type UpdateBillingSettingsDTO,
} from "../../domain";
import { billingSettingsCopy } from "../copy/billingSettingsCopy";
import {
  resolveCertificateReadiness,
  resolveFinkokEmitterReadiness,
  resolveIdentityReadiness,
  resolveNumberingReadiness,
  type BillingRequirementStatus,
} from "../utils/billingReadiness";
import {
  billingSettingsSchema,
  mapSettingsToForm,
  type BillingSettingsFormData,
} from "../validation/billingSettingsSchema";
import {
  billingSettingsHydrationKey,
  shouldHydrateBillingSettings,
} from "./billingSettingsHydration";

const copy = billingSettingsCopy;

export const BillingSettingsPage = memo(function BillingSettingsPage() {
  const { hasPermission, hasRole } = usePermissions();
  const { data: settings, isLoading, isError, refetch } = useBillingSettings();
  const { data: companySettings, isSuccess: companyReady } =
    useCompanySettings();
  const updateMutation = useUpdateBillingSettings();
  const testConnectionMutation = useTestPacConnection();
  /** A7: la conexión sale de `stamping-readiness.preparation.pac_ping`. */
  const { data: stampingReadiness } = useStampingReadiness();
  const verifyFinkokMutation = useVerifyFinkokEmitter();
  const registerFinkokMutation = useRegisterFinkokEmitter();

  const canUpdateSettings = hasPermission("settings", "update");
  const canUploadCertificate = hasRole(ROLES.ADMIN);
  /** Mutaciones finkok-emitter: solo admin (D-PRD-R10). */
  const canMutateFinkokEmitter = canUploadCertificate;
  const [showValidationSummary, setShowValidationSummary] = useState(false);
  const hydratedKeyRef = useRef<string | null>(null);
  const wasSubmittingRef = useRef(false);

  const form = useForm<BillingSettingsFormData>({
    resolver: zodResolver(billingSettingsSchema),
    mode: "onChange",
    defaultValues: { pacProvider: PacProviders.FINKOK },
  });
  const { handleSubmit, reset, setError, formState } = form;
  // Se leen al pintar: RHF solo mantiene al día lo que el render usa.
  const { isDirty, errors } = formState;
  const { blocker, allowLeave, resetAllowLeave } = useUnsavedChangesGuard({
    isDirty,
    enabled: canUpdateSettings,
  });

  useEffect(() => {
    if (!settings) return;
    if (!shouldHydrateBillingSettings(hydratedKeyRef.current, settings.id)) {
      return;
    }
    const next = mapSettingsToForm(settings);
    reset(next);
    hydratedKeyRef.current = billingSettingsHydrationKey(settings.id);
  }, [settings, reset]);

  useEffect(() => {
    if (updateMutation.isPending) {
      wasSubmittingRef.current = true;
      return;
    }
    if (wasSubmittingRef.current) {
      wasSubmittingRef.current = false;
      resetAllowLeave();
    }
  }, [updateMutation.isPending, resetAllowLeave]);

  const onInvalid = useCallback(() => {
    setShowValidationSummary(true);
  }, []);

  const onSubmit = useCallback(
    (data: BillingSettingsFormData) => {
      if (!canUpdateSettings || !settings) return;
      // Omitirla conserva la guardada: solo vale si ya se veía vacía.
      if (
        !data.defaultFormaPago &&
        mapSettingsToForm(settings).defaultFormaPago
      ) {
        const terms = validateInvoicePaymentTerms(data.defaultMetodoPago, "");
        if (!terms.ok) {
          setError("defaultFormaPago", {
            type: "custom",
            message: terms.error.message,
          });
        }
        setShowValidationSummary(true);
        return;
      }
      setShowValidationSummary(false);

      const dto: UpdateBillingSettingsDTO = {
        pacProvider: resolveSelectablePacProvider(data.pacProvider),
        defaultUsoCfdi: data.defaultUsoCfdi,
        defaultFormaPago: data.defaultFormaPago || undefined,
        defaultMetodoPago: data.defaultMetodoPago,
        serieFactura: data.serieFactura,
        folioInicial: data.folioInicial,
        claveProductoServicio: data.claveProductoServicio,
        claveUnidad: data.claveUnidad,
        moneda: "MXN",
        tasaIva: data.tasaIva,
      };

      allowLeave();
      updateMutation.mutate(dto, {
        onSuccess: (result) => {
          reset(mapSettingsToForm(result.data));
        },
      });
    },
    [allowLeave, canUpdateSettings, reset, setError, settings, updateMutation],
  );

  const handleTestConnection = useCallback(() => {
    if (!canUpdateSettings || !settings) return;
    testConnectionMutation.mutate({
      pacProvider: resolveSelectablePacProvider(settings.pacProvider),
    });
  }, [canUpdateSettings, settings, testConnectionMutation]);

  const isFinkokEmitterMutating =
    verifyFinkokMutation.isPending || registerFinkokMutation.isPending;

  const handleVerifyFinkokEmitter = useCallback(() => {
    if (!canMutateFinkokEmitter) return;
    verifyFinkokMutation.mutate();
  }, [canMutateFinkokEmitter, verifyFinkokMutation]);

  const handleRegisterFinkokEmitter = useCallback(() => {
    if (!canMutateFinkokEmitter) return;
    registerFinkokMutation.mutate();
  }, [canMutateFinkokEmitter, registerFinkokMutation]);

  const identityReadiness = useMemo(
    () =>
      resolveIdentityReadiness(companySettings, { known: companyReady }),
    [companySettings, companyReady],
  );

  const certificateReadiness = useMemo(
    () =>
      resolveCertificateReadiness(
        settings ?? {
          certificateConfigured: false,
          certificateExpiry: null,
          certificateKind: null,
        },
      ),
    [settings],
  );

  const numberingReadiness = useMemo(
    () =>
      resolveNumberingReadiness(
        settings ?? { serieFactura: "", folioInicial: 0 },
      ),
    [settings],
  );

  const finkokEmitterReadiness = useMemo(
    () =>
      resolveFinkokEmitterReadiness(
        settings ?? {
          finkokRegistrationEnabled: false,
          finkokEmitter: null,
        },
        { isMutating: isFinkokEmitterMutating },
      ),
    [settings, isFinkokEmitterMutating],
  );

  const nextFolioLabel = useMemo(() => {
    if (!settings?.serieFactura || settings.nextFolio == null) return null;
    return `${settings.serieFactura}-${settings.nextFolio}`;
  }, [settings]);

  if (isLoading) {
    return (
      <SettingsPageShell
        sectionTitle={copy.page.sectionTitle}
        title={copy.page.title}
        description={copy.page.description}
      >
        <BillingSettingsPageSkeleton />
      </SettingsPageShell>
    );
  }

  if (isError || !settings) {
    return (
      <SettingsPageShell
        sectionTitle={copy.page.sectionTitle}
        title={copy.page.title}
        description={copy.page.description}
      >
        <DetailAlertCard
          severity="critical"
          icon={<AlertCircle className="h-5 w-5" aria-hidden />}
          title={copy.state.loadErrorTitle}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
            >
              {copy.state.retry}
            </Button>
          }
        >
          <p>{copy.state.loadErrorDescription}</p>
        </DetailAlertCard>
      </SettingsPageShell>
    );
  }

  const validationMessages = showValidationSummary
    ? collectFieldErrorMessages(errors)
    : [];

  const provider = resolveSelectablePacProvider(settings.pacProvider);
  const connectionStatus = resolveConnectionStatus(
    testConnectionMutation.data?.success,
    stampingReadiness?.preparation.pacPing,
  );

  return (
    <SettingsPageShell
      sectionTitle={copy.page.sectionTitle}
      title={copy.page.title}
      description={copy.page.description}
    >
      <div className="space-y-6">
        {!canUpdateSettings && (
          <Alert>
            <Info className="h-4 w-4" />
            <AlertTitle>{copy.state.readOnlyTitle}</AlertTitle>
            <AlertDescription>{copy.state.readOnlyDescription}</AlertDescription>
          </Alert>
        )}

        <BillingReadinessCard
          identity={identityReadiness}
          certificate={certificateReadiness}
          numbering={numberingReadiness}
          nextFolioLabel={nextFolioLabel}
          connection={connectionStatus}
          isCheckingConnection={testConnectionMutation.isPending}
          certificateUploadRestricted={
            canUpdateSettings && !canUploadCertificate
          }
          finkokEmitter={finkokEmitterReadiness}
          isFinkokEmitterMutating={isFinkokEmitterMutating}
          canMutateFinkokEmitter={canMutateFinkokEmitter}
          onVerifyFinkokEmitter={handleVerifyFinkokEmitter}
          onRegisterFinkokEmitter={handleRegisterFinkokEmitter}
          provider={provider}
          canRunDiagnostics={canUpdateSettings}
          connectionResult={testConnectionMutation.data}
          onTestConnection={handleTestConnection}
        />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <BillingCertificateCard
              settings={settings}
              readiness={certificateReadiness}
              companyRfc={companySettings?.rfc ?? null}
              canUpload={canUploadCertificate}
              showRestrictionNotice={
                canUpdateSettings && !canUploadCertificate
              }
            />

            <form
              onSubmit={handleSubmit(onSubmit, onInvalid)}
              className="space-y-6"
              noValidate
            >
              <BillingNumberingCard
                form={form}
                settings={settings}
                canEdit={canUpdateSettings}
              />

              <BillingDefaultsCard
                form={form}
                settings={settings}
                canEdit={canUpdateSettings}
              />

              {canUpdateSettings && (
                <div className="space-y-4">
                  <FormValidationSummary
                    messages={validationMessages}
                    title={copy.validation.summaryTitle}
                    className="mb-0"
                  />
                  <FormStickyActions sticky>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setShowValidationSummary(false);
                        reset();
                      }}
                      disabled={!isDirty || updateMutation.isPending}
                    >
                      {copy.action.cancel}
                    </Button>
                    <Button
                      type="submit"
                      disabled={!isDirty || updateMutation.isPending}
                    >
                      {updateMutation.isPending && (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      )}
                      {updateMutation.isPending
                        ? copy.action.saving
                        : copy.action.save}
                    </Button>
                  </FormStickyActions>
                </div>
              )}
            </form>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
            <BillingStampingCard
              provider={provider}
              connection={connectionStatus}
              isCheckingConnection={testConnectionMutation.isPending}
              canRunDiagnostics={canUpdateSettings}
              connectionResult={testConnectionMutation.data}
              connectionCheckedAt={
                testConnectionMutation.data != null &&
                testConnectionMutation.submittedAt > 0
                  ? new Date(
                      testConnectionMutation.submittedAt,
                    ).toISOString()
                  : null
              }
              onTestConnection={handleTestConnection}
              finkokEmitter={finkokEmitterReadiness}
              isFinkokEmitterMutating={isFinkokEmitterMutating}
              canMutateFinkokEmitter={canMutateFinkokEmitter}
              onVerifyFinkokEmitter={handleVerifyFinkokEmitter}
              onRegisterFinkokEmitter={handleRegisterFinkokEmitter}
              testMode={settings.testMode}
            />
            <BillingMoreConfigCard />
          </aside>
        </div>
      </div>
      <UnsavedChangesDialog blocker={blocker} />
    </SettingsPageShell>
  );
});

/**
 * A7: la prueba manual manda si se corrió; si no, `preparation.pac_ping`
 * (ok|fail) de `GET /invoices/stamping-readiness`.
 */
export function resolveConnectionStatus(
  manualSuccess: boolean | undefined,
  pacPing: string | undefined,
): BillingRequirementStatus {
  if (manualSuccess !== undefined) return manualSuccess ? "ready" : "pending";
  if (pacPing === "ok") return "ready";
  if (pacPing === "fail") return "pending";
  return "unknown";
}

function BillingSettingsPageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-20 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="space-y-4 rounded-xl border p-6">
              <Skeleton className="h-6 w-48" />
              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((__, field) => (
                  <div key={field} className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
