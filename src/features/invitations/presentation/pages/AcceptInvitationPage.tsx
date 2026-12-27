import { useEffect, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import {
  FormValidationSummary,
  getRegisterFieldErrorProps,
  PasswordRequirementsList,
} from "@shared/ui/form";
import { useLinkToken } from "@shared/hooks/useLinkToken";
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
import { AuthFunnelError } from "@pages/auth/AuthFunnelError";
import { AuthFunnelNewPasswordField } from "@pages/auth/AuthFunnelNewPasswordField";
import { AuthFunnelSignField } from "@pages/auth/AuthFunnelSignField";
import { AuthFunnelSignpost } from "@pages/auth/AuthFunnelSignpost";
import { AuthFunnelStatusBlock } from "@pages/auth/AuthFunnelStatusBlock";
import { authFunnelCopy } from "@pages/auth/authFunnelCopy";
import { authFunnelErrorMessage } from "@pages/auth/authFunnelErrors";
import { authFunnelInlineLink } from "@pages/auth/authFunnelStyles";
import { useAuthFunnelError } from "@pages/auth/useAuthFunnelError";

type PageState = "loading" | "valid" | "invalid" | "unavailable" | "success";

/** La invitación dejó de servir entre abrir la página y crear la cuenta. */
const DEAD_INVITATION_CODES: ReadonlySet<string> = new Set([
  "INVALID_INVITATION_TOKEN",
  "INVITATION_REVOKED",
  "INVITATION_USED",
  "INVITATION_EXPIRED",
]);

/**
 * Aceptar invitación: token en el enlace (mismo patrón que reset-password).
 * StatusBlock en loading/error/success; sin auto-redirect a login. Al crear la
 * cuenta se guarda la empresa en el dispositivo (LA9).
 */
export function AcceptInvitationPage() {
  const token = useLinkToken();
  // Otro enlace en la misma pestaña empieza de cero.
  return <AcceptInvitationContent key={token} token={token} />;
}

function AcceptInvitationContent({ token }: { token: string | null }) {
  const {
    isLoading: isVerifying,
    isMissingToken,
    isValid,
    data: verifyData,
    isError: isVerifyError,
    errorMessage: verifyErrorMessage,
    retry: retryVerify,
    isRetrying,
    retryFailed,
  } = useVerifyInvitation(token);

  const [isSuccess, setIsSuccess] = useState(false);
  const [isDeadInvitation, setIsDeadInvitation] = useState(false);
  const [acceptedSubdomain, setAcceptedSubdomain] = useState<string | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useAuthFunnelError();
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
        firstName: form.firstName,
        lastName: form.lastName,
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
      setError(authFunnelErrorMessage(err));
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
          <p className="text-muted-foreground text-center text-sm">
            {copy.unavailable.loginPrompt}{" "}
            <Link to="/login" className={authFunnelInlineLink}>
              {copy.unavailable.loginLink}
            </Link>
          </p>
          <p className="sr-only" aria-live="polite">
            {retryFailed ? copy.unavailable.stillFailing : null}
          </p>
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
        icon={<Check strokeWidth={2.5} aria-hidden />}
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

  const tenantName = verifyData?.tenantName?.trim() || copy.companyFallback;
  const email = verifyData?.email;
  const role = verifyData?.role as UserRole | undefined;

  return (
    <AuthFunnelSignpost
      screen="invite"
      title={copy.title(tenantName)}
      name={tenantName}
      description={copy.description}
      support={copy.support}
    >
      <form
        onSubmit={handleSubmit(onSubmit, () => setShowFieldSummary(true))}
        className="auth-sign-form"
      >
        <AuthFunnelError
          error={error}
          title={copy.submitErrorTitle}
          plain
          className="auth-sign-alert"
        />

        {email ? (
          <>
            <AuthFunnelDataBox
              label={
                role
                  ? copy.fields.emailWithRole(ROLE_LABELS[role] ?? role)
                  : copy.fields.email
              }
              value={email}
            />
            {/* Para que el gestor guarde la contraseña con su correo. */}
            <input
              type="email"
              autoComplete="username"
              value={email}
              readOnly
              hidden
            />
          </>
        ) : null}

        <div className="auth-sign-pair">
          <AuthFunnelSignField
            id="firstName"
            label={copy.fields.firstName}
            errorMessage={errors.firstName?.message}
          >
            <Input
              id="firstName"
              autoComplete="given-name"
              placeholder={copy.fields.firstNamePlaceholder}
              className="auth-sign-input"
              {...register("firstName")}
              {...getRegisterFieldErrorProps(
                "firstName",
                errors.firstName?.message,
              )}
            />
          </AuthFunnelSignField>
          <AuthFunnelSignField
            id="lastName"
            label={copy.fields.lastName}
            errorMessage={errors.lastName?.message}
          >
            <Input
              id="lastName"
              autoComplete="family-name"
              placeholder={copy.fields.lastNamePlaceholder}
              className="auth-sign-input"
              {...register("lastName")}
              {...getRegisterFieldErrorProps(
                "lastName",
                errors.lastName?.message,
              )}
            />
          </AuthFunnelSignField>
        </div>

        <AuthFunnelNewPasswordField
          id="password"
          label={copy.fields.password}
          placeholder={copy.fields.passwordPlaceholder}
          registration={register("password")}
          errorMessage={errors.password?.message}
          requirements={
            <PasswordRequirementsList
              password={watchPassword}
              className="auth-sign-requirements"
            />
          }
        />

        <AuthFunnelNewPasswordField
          id="confirmPassword"
          label={copy.fields.confirmPassword}
          placeholder={copy.fields.confirmPasswordPlaceholder}
          registration={register("confirmPassword")}
          errorMessage={errors.confirmPassword?.message}
        />

        {/* Solo para el lector de pantalla: cada campo ya muestra su mensaje. */}
        {showFieldSummary && fieldSummaryMessages.length > 1 ? (
          <div className="sr-only">
            <FormValidationSummary
              title={authFunnelCopy.validationSummaryTitle}
              messages={fieldSummaryMessages}
            />
          </div>
        ) : null}

        <Button
          type="submit"
          className="auth-sign-button"
          disabled={isSubmitting}
          isLoading={isSubmitting}
        >
          {isSubmitting ? copy.submitting : copy.submit}
        </Button>
      </form>
    </AuthFunnelSignpost>
  );
}
