/**
 * Panel propio del sello digital (DF3 / DF6).
 * Carga vía Sheet «Cargar sello»; se aplica al momento (no Guardar cambios).
 */

import { memo, useCallback, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileKey,
  Loader2,
  Upload,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { FieldInlineError } from "@shared/ui/form";
import { InfoRow } from "@shared/ui/data-display";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { formatDate } from "@shared/utils/dateUtils";

import { useUploadCertificate } from "../../application/hooks";
import type { BillingSettings } from "../../domain";
import { billingSettingsCopy } from "../copy/billingSettingsCopy";
import type { CertificateReadiness } from "../utils/billingReadiness";
import { BILLING_ANCHORS } from "./BillingReadinessCard";
import {
  SETTINGS_SHEET_BODY_CLASS,
  SETTINGS_SHEET_CONTENT_CLASS,
  SETTINGS_SHEET_FOOTER_CLASS,
  SETTINGS_SHEET_HEADER_CLASS,
  SETTINGS_SHEET_PRIMARY_BUTTON_CLASS,
} from "./settingsSheetLayout";

const copy = billingSettingsCopy.certificate;

export interface BillingCertificateCardProps {
  settings: BillingSettings;
  readiness: CertificateReadiness;
  /** RFC de la empresa (identidad) para el sheet. */
  companyRfc?: string | null;
  /** Solo ROLES.ADMIN puede cargar o renovar el sello. */
  canUpload: boolean;
  /**
   * Explica por qué no aparece la carga. Se omite en modo consulta,
   * donde el aviso general de solo lectura ya lo cubre.
   */
  showRestrictionNotice: boolean;
}

export const BillingCertificateCard = memo(function BillingCertificateCard({
  settings,
  readiness,
  companyRfc = null,
  canUpload,
  showRestrictionNotice,
}: BillingCertificateCardProps) {
  const uploadMutation = useUploadCertificate();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [certificate, setCertificate] = useState<File | null>(null);
  const [privateKey, setPrivateKey] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    certificate?: string;
    privateKey?: string;
    password?: string;
  }>({});

  const resetForm = useCallback(() => {
    setCertificate(null);
    setPrivateKey(null);
    setPassword("");
    setFieldErrors({});
  }, []);

  const handleSheetOpenChange = useCallback(
    (open: boolean) => {
      setSheetOpen(open);
      if (!open) resetForm();
    },
    [resetForm],
  );

  const handleUpload = useCallback(() => {
    if (!canUpload) return;

    const nextErrors: typeof fieldErrors = {};
    if (!certificate) {
      nextErrors.certificate = copy.validation.certificateRequired;
    } else if (!certificate.name.toLowerCase().endsWith(".cer")) {
      nextErrors.certificate = copy.validation.extensionCer;
    }
    if (!privateKey) {
      nextErrors.privateKey = copy.validation.privateKeyRequired;
    } else if (!privateKey.name.toLowerCase().endsWith(".key")) {
      nextErrors.privateKey = copy.validation.extensionKey;
    }
    if (!password.trim()) {
      nextErrors.password = copy.validation.passwordRequired;
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !certificate || !privateKey) {
      return;
    }

    uploadMutation.mutate(
      { certificate, privateKey, password },
      {
        onSuccess: () => {
          resetForm();
          setSheetOpen(false);
        },
      },
    );
  }, [canUpload, certificate, privateKey, password, uploadMutation, resetForm]);

  const kindIssue = readiness.kindIssue;
  const isKindBlocked =
    kindIssue === "not_csd" || kindIssue === "unverified";
  const isExpired =
    readiness.status === "pending" &&
    Boolean(readiness.expiresAt) &&
    !isKindBlocked;
  // 5b: CSD sin vigencia conocida → «Sin verificar» en ámbar (no bloquea).
  const isExpiryUnverified = Boolean(readiness.expiryUnverified);
  const isExpiring = readiness.status === "warning" && !isExpiryUnverified;
  const isMissing = !settings.certificateConfigured;

  const statusBadge = (() => {
    if (isMissing) {
      return {
        variant: "warning" as const,
        label: copy.statusMissing,
        warnIcon: true,
      };
    }
    if (kindIssue === "not_csd") {
      return {
        variant: "destructive" as const,
        label: copy.statusNotCsd,
        warnIcon: true,
      };
    }
    if (kindIssue === "unverified") {
      return {
        variant: "warning" as const,
        label: copy.statusUnverified,
        warnIcon: true,
      };
    }
    if (isExpired) {
      return {
        variant: "destructive" as const,
        label: copy.statusExpired,
        warnIcon: true,
      };
    }
    if (isExpiring) {
      return {
        variant: "warning" as const,
        label: copy.statusExpiring,
        warnIcon: true,
      };
    }
    if (isExpiryUnverified) {
      return {
        variant: "warning" as const,
        label: copy.statusExpiryUnverified,
        warnIcon: true,
      };
    }
    return {
      variant: "success" as const,
      label: copy.statusConfigured,
      warnIcon: false,
    };
  })();

  const primaryLabel = isExpired
    ? copy.uploadExpired
    : settings.certificateConfigured
      ? copy.replace
      : copy.upload;

  return (
    <section
      id={BILLING_ANCHORS.certificate}
      className="scroll-mt-24 rounded-xl border bg-card text-card-foreground shadow-sm"
      style={
        isMissing || isExpired || isKindBlocked
          ? { borderColor: "var(--warning)" }
          : undefined
      }
    >
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">{copy.title}</h2>
              <Badge
                variant={statusBadge.variant}
                tone="soft"
                className="shrink-0"
              >
                {statusBadge.warnIcon ? (
                  <AlertTriangle className="mr-1 h-3 w-3" />
                ) : (
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                )}
                {statusBadge.label}
              </Badge>
            </div>
            {!isMissing ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {copy.description}
              </p>
            ) : null}
          </div>
          {canUpload ? (
            <Button
              type="button"
              size="sm"
              variant={isMissing || isExpired ? "default" : "outline"}
              onClick={() => setSheetOpen(true)}
            >
              {primaryLabel}
            </Button>
          ) : null}
        </div>

        {isMissing ? (
          <p className="text-sm text-muted-foreground">{copy.missingHint}</p>
        ) : (
          <div className="space-y-1">
            {companyRfc ? (
              <InfoRow
                variant="inline"
                label={copy.rfcLabel}
                value={
                  <span className="font-mono text-sm">{companyRfc}</span>
                }
              />
            ) : null}
            <InfoRow
              variant="inline"
              label={copy.expiryLabel}
              value={
                isExpiryUnverified
                  ? copy.expiryUnverifiedValue
                  : settings.certificateExpiry
                    ? copy.expiryValue(formatDate(settings.certificateExpiry))
                    : copy.expiryMissing
              }
              alert={
                isExpired
                  ? "expired"
                  : isExpiring || isExpiryUnverified
                    ? "warning"
                    : undefined
              }
            />
            {(settings.certificateNumber ?? settings.certificateSerial) ? (
              <InfoRow
                variant="inline"
                label={copy.serialLabel}
                value={
                  <span className="font-mono text-sm">
                    {settings.certificateNumber ?? settings.certificateSerial}
                  </span>
                }
              />
            ) : null}
            <InfoRow
              variant="inline"
              label={copy.loadedLabel}
              value={
                settings.certificateClassifiedAt
                  ? copy.loadedValue(
                      formatDate(settings.certificateClassifiedAt),
                    )
                  : copy.loadedMissing
              }
            />
          </div>
        )}

        {isKindBlocked ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              {kindIssue === "not_csd"
                ? copy.notCsdWarning
                : copy.unverifiedWarning}
            </AlertDescription>
          </Alert>
        ) : null}

        {isExpired ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              {settings.certificateExpiry
                ? `Venció el ${formatDate(settings.certificateExpiry)}. ${copy.expiredWarning}`
                : copy.expiredWarning}
            </AlertDescription>
          </Alert>
        ) : null}

        {isExpiryUnverified && !isKindBlocked ? (
          <Alert variant="warning">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{copy.expiryUnverifiedWarning}</AlertDescription>
          </Alert>
        ) : null}

        {isExpiring && settings.certificateExpiry ? (
          <Alert variant="warning">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              {`Vence el ${formatDate(settings.certificateExpiry)}. ${copy.expiringWarning}`}
            </AlertDescription>
          </Alert>
        ) : null}

        <p className="text-sm text-muted-foreground">{copy.uploadHelper}</p>

        {!canUpload && showRestrictionNotice ? (
          <Alert>
            <AlertTitle>{copy.restrictedTitle}</AlertTitle>
            <AlertDescription>{copy.restrictedDescription}</AlertDescription>
          </Alert>
        ) : null}
      </div>

      <Sheet open={sheetOpen} onOpenChange={handleSheetOpenChange}>
        <SheetContent className={SETTINGS_SHEET_CONTENT_CLASS}>
          <SheetHeader className={SETTINGS_SHEET_HEADER_CLASS}>
            <SheetTitle>{copy.sheetTitle}</SheetTitle>
            <SheetDescription>
              {copy.sheetDescription(companyRfc ?? "")}
            </SheetDescription>
          </SheetHeader>
          <div className={SETTINGS_SHEET_BODY_CLASS}>
            <CertificateFileField
              inputId="certificate-file"
              label={copy.certificateFile}
              accept=".cer"
              icon={<Upload className="mr-2 h-4 w-4" />}
              fileName={certificate?.name}
              errorMessage={fieldErrors.certificate}
              onChange={(file) => {
                setCertificate(file);
                setFieldErrors((prev) => ({
                  ...prev,
                  certificate: undefined,
                }));
              }}
            />
            <CertificateFileField
              inputId="privatekey-file"
              label={copy.privateKeyFile}
              accept=".key"
              icon={<FileKey className="mr-2 h-4 w-4" />}
              fileName={privateKey?.name}
              errorMessage={fieldErrors.privateKey}
              onChange={(file) => {
                setPrivateKey(file);
                setFieldErrors((prev) => ({
                  ...prev,
                  privateKey: undefined,
                }));
              }}
            />
            <div className="space-y-1.5">
              <Label htmlFor="cert-password">{copy.password}</Label>
              <Input
                id="cert-password"
                type="password"
                autoComplete="off"
                value={password}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? "cert-password-error" : undefined
                }
                onChange={(event) => {
                  setPassword(event.target.value);
                  setFieldErrors((prev) => ({
                    ...prev,
                    password: undefined,
                  }));
                }}
                placeholder={copy.passwordPlaceholder}
              />
              <FieldInlineError
                fieldId="cert-password"
                message={fieldErrors.password}
              />
            </div>
            <p className="text-xs text-muted-foreground">{copy.sheetNote}</p>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-sm font-medium">{copy.sheetEffectsTitle}</p>
              <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                {copy.sheetEffects.map((effect) => (
                  <li key={effect} className="flex gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success"
                      aria-hidden
                    />
                    <span>{effect}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <SheetFooter className={SETTINGS_SHEET_FOOTER_CLASS}>
            <Button
              type="button"
              variant="outline"
              className={SETTINGS_SHEET_PRIMARY_BUTTON_CLASS}
              onClick={() => handleSheetOpenChange(false)}
            >
              {copy.sheetCancel}
            </Button>
            <Button
              type="button"
              className={SETTINGS_SHEET_PRIMARY_BUTTON_CLASS}
              onClick={handleUpload}
              disabled={uploadMutation.isPending}
            >
              {uploadMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {uploadMutation.isPending ? copy.uploading : copy.uploadValid}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  );
});

// ============================================================================
// FILE FIELD
// ============================================================================

interface CertificateFileFieldProps {
  inputId: string;
  label: string;
  accept: string;
  icon: ReactNode;
  fileName?: string;
  errorMessage?: string;
  onChange: (file: File | null) => void;
}

function CertificateFileField({
  inputId,
  label,
  accept,
  icon,
  fileName,
  errorMessage,
  onChange,
}: CertificateFileFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <div>
        <input
          type="file"
          accept={accept}
          id={inputId}
          className="sr-only"
          aria-invalid={Boolean(errorMessage)}
          aria-describedby={errorMessage ? `${inputId}-error` : undefined}
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
        <Button
          type="button"
          variant="outline"
          className="w-full justify-start"
          asChild
        >
          <label htmlFor={inputId} className="cursor-pointer">
            {icon}
            {fileName ?? copy.chooseFile}
          </label>
        </Button>
      </div>
      <FieldInlineError fieldId={inputId} message={errorMessage} />
    </div>
  );
}
