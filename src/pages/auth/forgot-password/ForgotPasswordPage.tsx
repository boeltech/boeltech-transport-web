import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  FieldInlineError,
  FormValidationSummary,
  getRegisterFieldErrorProps,
} from "@shared/ui/form";
import { TurnstileWidget } from "@shared/ui/turnstile";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import { apiClient } from "@shared/api";
import { tokenStorage } from "@features/auth/infrastructure";
import {
  forgotPasswordSchema,
  type ForgotPasswordFormData,
} from "@features/auth";
import { cn } from "@shared/lib/utils/cn";
import { AuthFunnelCompanyField } from "../AuthFunnelCompanyField";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelFormHeader } from "../AuthFunnelFormHeader";
import { AuthFunnelResendLink } from "../AuthFunnelResendLink";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { authFunnelCopy } from "../authFunnelCopy";
import {
  authFunnelCaptchaMessage,
  authFunnelErrorMessage,
} from "../authFunnelErrors";
import {
  authFunnelField,
  authFunnelFieldError,
  authFunnelLink,
} from "../authFunnelStyles";
import { resolveInitialCompany } from "../rememberedCompany";
import { useAuthFunnelError } from "../useAuthFunnelError";
import { forgotPasswordCopy as copy } from "./forgotPasswordCopy";

/** Hasta aquí el identificador cabe entero en 320 px; más largo, se parte. */
const COMPANY_ON_ONE_LINE_MAX = 22;

type ForgotPasswordRequest = { email: string; subdomain: string };

function requestResetLink(
  data: ForgotPasswordRequest,
  captchaToken: string | null,
) {
  return apiClient.post("/auth/forgot-password", {
    email: data.email,
    subdomain: data.subdomain,
    ...(captchaToken ? { captchaToken } : {}),
  });
}

const ForgotPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const [error, setError] = useAuthFunnelError();
  const [sentRequest, setSentRequest] = useState<ForgotPasswordRequest | null>(
    null,
  );
  const captcha = useTurnstileToken();
  const [showFieldSummary, setShowFieldSummary] = useState(false);

  const [initialCompany] = useState(() =>
    resolveInitialCompany(
      searchParams.get("subdomain"),
      tokenStorage.getSubdomain(),
    ),
  );
  const [rememberedCompany, setRememberedCompany] = useState(
    initialCompany.remembered,
  );

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
      subdomain: initialCompany.value,
    },
  });

  const fieldSummaryMessages = [
    errors.subdomain?.message,
    errors.email?.message,
  ].filter((m): m is string => Boolean(m));

  const onSubmit = async (data: ForgotPasswordFormData) => {
    setError(null);
    setShowFieldSummary(false);

    const verification = await captcha.requestToken();
    if (verification.problem) {
      setError(authFunnelCaptchaMessage(verification.problem));
      return;
    }

    try {
      await requestResetLink(data, verification.token);
      setSentRequest(data);
    } catch (err: unknown) {
      setError(authFunnelErrorMessage(err));
      captcha.resetToken();
    }
  };

  if (sentRequest) {
    return (
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check strokeWidth={2.5} aria-hidden />}
        title={copy.success.title}
        description={
          <>
            {copy.success.bodyBeforeCompany(sentRequest.email)}
            <span
              className={cn(
                sentRequest.subdomain.length <= COMPANY_ON_ONE_LINE_MAX &&
                  "whitespace-nowrap",
              )}
            >
              {sentRequest.subdomain}
            </span>
            {copy.success.bodyAfterCompany}
          </>
        }
      >
        <div className="auth-funnel-form w-full">
          <Button asChild size="lg" className="auth-funnel-cta">
            <Link to="/login">{copy.backToLogin}</Link>
          </Button>
          <p className="text-sm">{copy.success.spam}</p>
          {import.meta.env.DEV ? (
            <p className="text-muted-foreground text-sm">
              {copy.success.devHint}
            </p>
          ) : null}
          <AuthFunnelResendLink
            onSend={(token) => requestResetLink(sentRequest, token)}
            copy={copy.success}
          />
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  return (
    <div className="w-full">
      <AuthFunnelFormHeader title={copy.title} description={copy.description} />

      <AuthFunnelError error={error} className="mb-6" />

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit, () => setShowFieldSummary(true))}
        className="auth-funnel-form"
      >
        <AuthFunnelCompanyField
          remembered={rememberedCompany}
          onChangeCompany={() => {
            setValue("subdomain", "");
            setRememberedCompany(null);
          }}
          registration={register("subdomain")}
          errorMessage={errors.subdomain?.message}
        />

        <div className={authFunnelField}>
          <Label htmlFor="email">{copy.fields.email}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={copy.fields.emailPlaceholder}
            {...register("email")}
            {...getRegisterFieldErrorProps("email", errors.email?.message)}
          />
          <FieldInlineError
            fieldId="email"
            message={errors.email?.message}
            className={authFunnelFieldError}
          />
        </div>

        <TurnstileWidget
          {...captcha.widgetProps}
          size="flexible"
          className="auth-funnel-captcha"
        />

        {/* Con un solo error basta el mensaje del campo (láminas). */}
        {showFieldSummary && fieldSummaryMessages.length > 1 ? (
          <FormValidationSummary
            title={authFunnelCopy.validationSummaryTitle}
            messages={fieldSummaryMessages}
            className="mb-0"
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

      <div className="mt-1.5 text-center">
        <Link
          to="/login"
          className={cn(
            authFunnelLink,
            "inline-flex min-h-11 items-center text-sm",
          )}
        >
          {copy.backToLogin}
        </Link>
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
