import { useEffect, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { AlertWithIcon } from "@shared/ui/alert";
import {
  FieldInlineError,
  FormValidationSummary,
  getRegisterFieldErrorProps,
  PasswordRequirementsList,
} from "@shared/ui/form";
import { tokenStorage } from "@features/auth/infrastructure";
import { invitationsApi } from "../../infrastructure/invitationsApi";
import { useVerifyInvitation } from "../../application/hooks/useVerifyInvitation";
import {
  acceptInvitationFormSchema,
  type AcceptInvitationFormData,
} from "../validation/acceptInvitationSchema";
import { acceptInvitationCopy as copy } from "../copy/acceptInvitationCopy";
import { mapBackendError } from "@shared/utils/errorMapper";
import { ROLE_LABELS } from "@shared/constants/roles";
import type { UserRole } from "@shared/constants/roles";
import { AuthFunnelDataBox } from "@pages/auth/AuthFunnelDataBox";
import { AuthFunnelFormHeader } from "@pages/auth/AuthFunnelFormHeader";
import { AuthFunnelStatusBlock } from "@pages/auth/AuthFunnelStatusBlock";
import { PasswordVisibilityToggle } from "@pages/auth/PasswordVisibilityToggle";
import { authFunnelCopy } from "@pages/auth/authFunnelCopy";

type PageState = "loading" | "valid" | "invalid" | "unavailable" | "success";

/** La invitación dejó de servir entre abrir la página y crear la cuenta. */
const DEAD_INVITATION_CODES: ReadonlySet<string> = new Set([
  "INVALID_INVITATION_TOKEN",
  "INVITATION_REVOKED",
  "INVITATION_USED",
  "INVITATION_EXPIRED",
]);

/**
 * Aceptar invitación: token en query `?token=` (mismo patrón que reset-password).
 * StatusBlock en loading/error/success; sin auto-redirect a login. Al crear la
 * cuenta se guarda la empresa en el dispositivo (LA9).
 */
export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const {
    isLoading: isVerifying,
    isMissingToken,
    isValid,
    data: verifyData,
    isError: isVerifyError,
    errorMessage: verifyErrorMessage,
    retry: retryVerify,
    isRetrying,
  } = useVerifyInvitation(token);

  const [isSuccess, setIsSuccess] = useState(false);
  const [isDeadInvitation, setIsDeadInvitation] = useState(false);
  const [acceptedSubdomain, setAcceptedSubdomain] = useState<string | null>(
    null,
  );
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFieldSummary, setShowFieldSummary] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<AcceptInvitationFormData, unknown, AcceptInvitationFormData>({
    resolver: zodResolver(
      acceptInvitationFormSchema,
    ) as Resolver<AcceptInvitationFormData>,
  });

  const watchPassword = watch("password") ?? "";

  const fieldSummaryMessages = [
    errors.firstName?.message,
    errors.lastName?.message,
    errors.password?.message,
    errors.confirmPassword?.message,
  ].filter((m): m is string => Boolean(m));

  useEffect(() => {
    if (!verifyData?.valid) return;
    reset({
      password: "",
      confirmPassword: "",
      firstName: verifyData.firstName?.trim() || "",
      lastName: verifyData.lastName?.trim() || "",
    });
  }, [verifyData, reset]);

  const pageState: PageState = isSuccess
    ? "success"
    : isMissingToken || isDeadInvitation || Boolean(verifyErrorMessage)
      ? "invalid"
      : isVerifyError
        ? "unavailable"
        : !isVerifying && isValid
          ? "valid"
          : "loading";

  const onSubmit = async (form: AcceptInvitationFormData) => {
    if (!token) return;
    setError(null);
    setShowFieldSummary(false);
    setIsSubmitting(true);

    try {
      const acceptResult = await invitationsApi.accept({
        token,
        password: form.password,
        confirmPassword: form.confirmPassword,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
      });

      const subdomain = acceptResult.data.tenantSubdomain?.trim() || null;
      if (subdomain) tokenStorage.setSubdomain(subdomain);
      setAcceptedSubdomain(subdomain);
      setIsSuccess(true);
    } catch (err: unknown) {
      const mapped = mapBackendError(err);
      if (DEAD_INVITATION_CODES.has(mapped.code)) {
        setIsDeadInvitation(true);
        return;
      }
      setError(mapped.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (pageState === "loading") {
    return (
      <AuthFunnelStatusBlock variant="loading" loadingLabel={copy.loading} />
    );
  }

  if (pageState === "invalid") {
    return (
      <AuthFunnelStatusBlock
        variant="error"
        icon={<AlertCircle aria-hidden />}
        title={copy.invalid.title}
        description={copy.invalid.body}
      >
        <div className="auth-funnel-form w-full">
          <Button
            asChild
            variant="outline"
            size="lg"
            className="auth-funnel-cta"
          >
            <Link to="/login">{copy.invalid.goLogin}</Link>
          </Button>
          <p className="text-sm">{copy.invalid.alreadyUsed}</p>
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  if (pageState === "unavailable") {
    return (
      <AuthFunnelStatusBlock
        variant="error"
        icon={<AlertCircle aria-hidden />}
        title={copy.unavailable.title}
        description={copy.unavailable.body}
      >
        <div className="auth-funnel-form w-full">
          <Button
            size="lg"
            className="auth-funnel-cta"
            isLoading={isRetrying}
            onClick={retryVerify}
          >
            {copy.unavailable.retry}
          </Button>
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  if (pageState === "success") {
    const loginSearch = acceptedSubdomain
      ? `?subdomain=${encodeURIComponent(acceptedSubdomain)}`
      : "";
    return (
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check aria-hidden />}
        title={copy.success.title}
        description={copy.success.body}
      >
        <div className="auth-funnel-form w-full">
          {acceptedSubdomain ? (
            <AuthFunnelDataBox
              label={copy.success.company}
              value={acceptedSubdomain}
            />
          ) : null}
          <Button asChild size="lg" className="auth-funnel-cta">
            <Link to={{ pathname: "/login", search: loginSearch }}>
              {copy.success.goLogin}
            </Link>
          </Button>
          {acceptedSubdomain ? (
            <p className="text-sm">{copy.success.remembered}</p>
          ) : null}
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  const tenantName = verifyData?.tenantName;
  const email = verifyData?.email;
  const role = verifyData?.role as UserRole | undefined;

  return (
    <div className="w-full">
      <AuthFunnelFormHeader
        title={tenantName ? copy.title(tenantName) : copy.titleFallback}
        description={copy.description}
      />

      {error ? (
        <AlertWithIcon
          variant="destructive"
          title={copy.submitErrorTitle}
          className="mb-6"
        >
          {error}
        </AlertWithIcon>
      ) : null}

      <form
        onSubmit={handleSubmit(onSubmit, () => setShowFieldSummary(true))}
        className="auth-funnel-form"
      >
        {email ? (
          <AuthFunnelDataBox
            label={
              role
                ? copy.fields.emailWithRole(ROLE_LABELS[role] ?? role)
                : copy.fields.email
            }
            value={email}
          />
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="firstName">{copy.fields.firstName}</Label>
            <Input
              id="firstName"
              autoComplete="given-name"
              placeholder={copy.fields.firstNamePlaceholder}
              {...register("firstName")}
              {...getRegisterFieldErrorProps(
                "firstName",
                errors.firstName?.message,
              )}
            />
            <FieldInlineError
              fieldId="firstName"
              message={errors.firstName?.message}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lastName">{copy.fields.lastName}</Label>
            <Input
              id="lastName"
              autoComplete="family-name"
              placeholder={copy.fields.lastNamePlaceholder}
              {...register("lastName")}
              {...getRegisterFieldErrorProps(
                "lastName",
                errors.lastName?.message,
              )}
            />
            <FieldInlineError
              fieldId="lastName"
              message={errors.lastName?.message}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">{copy.fields.password}</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder={copy.fields.passwordPlaceholder}
              className="pr-11"
              {...register("password")}
              {...getRegisterFieldErrorProps(
                "password",
                errors.password?.message,
              )}
            />
            <PasswordVisibilityToggle
              visible={showPassword}
              onToggle={() => setShowPassword((v) => !v)}
              showLabel={authFunnelCopy.showPassword}
              hideLabel={authFunnelCopy.hidePassword}
            />
          </div>
          <FieldInlineError
            fieldId="password"
            message={errors.password?.message}
          />
          <PasswordRequirementsList password={watchPassword} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">{copy.fields.confirmPassword}</Label>
          <div className="relative">
            <Input
              id="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              placeholder={copy.fields.confirmPasswordPlaceholder}
              className="pr-11"
              {...register("confirmPassword")}
              {...getRegisterFieldErrorProps(
                "confirmPassword",
                errors.confirmPassword?.message,
              )}
            />
            <PasswordVisibilityToggle
              visible={showConfirm}
              onToggle={() => setShowConfirm((v) => !v)}
              showLabel={authFunnelCopy.showPassword}
              hideLabel={authFunnelCopy.hidePassword}
            />
          </div>
          <FieldInlineError
            fieldId="confirmPassword"
            message={errors.confirmPassword?.message}
          />
        </div>

        {/* Con un solo error basta el mensaje del campo (láminas). */}
        {showFieldSummary && fieldSummaryMessages.length > 1 ? (
          <FormValidationSummary
            title={copy.validationSummaryTitle}
            messages={fieldSummaryMessages}
          />
        ) : null}

        <Button
          type="submit"
          className="w-full"
          size="lg"
          disabled={isSubmitting}
          isLoading={isSubmitting}
        >
          {isSubmitting ? copy.submitting : copy.submit}
        </Button>
      </form>
    </div>
  );
}
