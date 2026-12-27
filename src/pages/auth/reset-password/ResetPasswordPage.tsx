import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import {
  FormValidationSummary,
  PasswordRequirementsList,
} from "@shared/ui/form";
import { apiClient } from "@shared/api";
import { useLinkToken } from "@shared/hooks/useLinkToken";
import {
  resetPasswordSchema,
  type ResetPasswordFormData,
} from "@features/auth";
import { cn } from "@shared/lib/utils/cn";
import { mapBackendError } from "@shared/utils/errorMapper";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelNewPasswordField } from "../AuthFunnelNewPasswordField";
import { AuthFunnelSignpost } from "../AuthFunnelSignpost";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { authFunnelCopy } from "../authFunnelCopy";
import { authFunnelErrorMessage } from "../authFunnelErrors";
import { authFunnelLink } from "../authFunnelStyles";
import { signTextWidth } from "../signTextFit";
import { useAuthFunnelError } from "../useAuthFunnelError";
import { resetPasswordCopy as copy } from "./resetPasswordCopy";
import { useVerifyResetToken } from "./useVerifyResetToken";

type PageState = "loading" | "valid" | "invalid" | "unavailable" | "success";

/** Enlace centrado bajo el botón de un estado. */
const statusLink =
  "-mt-3 inline-flex min-h-11 items-center self-center text-sm";

/** En celular la frase mide 18 px y la placa deja unos 260 px. */
const companyFitsOnPlate = (company: string) =>
  signTextWidth(company, "hanken") * 18 <= 260;

/** El enlace venció o se usó entre abrir la página y guardar. */
const DEAD_LINK_CODES: ReadonlySet<string> = new Set([
  "INVALID_RESET_TOKEN",
  "TOKEN_EXPIRED",
  "TOKEN_ALREADY_USED",
]);

/** Otro enlace en la misma pestaña empieza de cero. */
const ResetPasswordPage = () => {
  const token = useLinkToken();
  return <ResetPasswordContent key={token} token={token} />;
};

const ResetPasswordContent = ({ token }: { token: string | null }) => {
  const {
    isLoading: isVerifyingToken,
    isMissingToken,
    result: tokenResult,
    isError: isVerifyError,
    errorMessage: verifyErrorMessage,
    retry: retryVerify,
    isRetrying,
    retryFailed,
  } = useVerifyResetToken(token);

  const [isSuccess, setIsSuccess] = useState(false);
  const [isDeadLink, setIsDeadLink] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useAuthFunnelError();
  const [showFieldSummary, setShowFieldSummary] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
  });

  const watchPassword = watch("password") ?? "";

  const fieldSummaryMessages = [
    errors.password?.message,
    errors.confirmPassword?.message,
  ].filter((m): m is string => Boolean(m));

  const pageState: PageState = isSuccess
    ? "success"
    : isMissingToken || isDeadLink || Boolean(verifyErrorMessage)
      ? "invalid"
      : isVerifyError
        ? "unavailable"
        : !isVerifyingToken && tokenResult?.valid
          ? "valid"
          : "loading";

  const onSubmit = async (data: ResetPasswordFormData) => {
    setError(null);
    setShowFieldSummary(false);
    setIsSubmitting(true);

    try {
      await apiClient.post("/auth/reset-password", {
        token,
        password: data.password,
        confirmPassword: data.confirmPassword,
      });

      setIsSuccess(true);
    } catch (err: unknown) {
      const mapped = mapBackendError(err);
      if (DEAD_LINK_CODES.has(mapped.code)) {
        setIsDeadLink(true);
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
          <Button asChild size="lg" className="auth-funnel-cta">
            <Link to="/forgot-password">{copy.invalid.requestNew}</Link>
          </Button>
          <Link to="/login" className={cn(authFunnelLink, statusLink)}>
            {copy.invalid.backToLogin}
          </Link>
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
          <Link to="/login" className={cn(authFunnelLink, statusLink)}>
            {copy.unavailable.backToLogin}
          </Link>
          <p className="sr-only" aria-live="polite">
            {retryFailed ? copy.unavailable.stillFailing : null}
          </p>
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  if (pageState === "success") {
    const subdomain = tokenResult?.valid ? tokenResult.subdomain : undefined;
    const loginSearch = subdomain
      ? `?subdomain=${encodeURIComponent(subdomain)}`
      : "";
    return (
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check strokeWidth={2.5} aria-hidden />}
        title={copy.success.title}
        description={copy.success.body}
      >
        <div className="auth-funnel-form w-full">
          <Button asChild size="lg" className="auth-funnel-cta">
            <Link to={{ pathname: "/login", search: loginSearch }}>
              {copy.success.goLogin}
            </Link>
          </Button>
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  const company = tokenResult?.valid ? tokenResult.subdomain : undefined;

  return (
    <AuthFunnelSignpost
      screen="new-password"
      title={copy.title}
      plate={
        company ? (
          <p className="auth-sign-plate auth-sign-plate-phrase">
            <span>
              {copy.forCompanyBefore}
              <b data-short={companyFitsOnPlate(company) || undefined}>
                {company}
              </b>
              {copy.forCompanyAfter}
            </span>
          </p>
        ) : null
      }
      description={company ? undefined : copy.description}
    >
      <form
        onSubmit={handleSubmit(onSubmit, () => setShowFieldSummary(true))}
        className="auth-sign-form"
      >
        <AuthFunnelError error={error} plain className="auth-sign-alert" />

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

        <p className="auth-sign-note">
          <Link to="/login" className="auth-sign-link">
            {copy.backToLogin}
          </Link>
        </p>
      </form>
    </AuthFunnelSignpost>
  );
};

export default ResetPasswordPage;
