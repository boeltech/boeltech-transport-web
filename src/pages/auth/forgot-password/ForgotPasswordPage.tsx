import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router-dom";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import {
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
import {
  AuthFunnelCompanyInput,
  AuthFunnelCompanyPlate,
} from "../AuthFunnelCompanyField";
import { AuthFunnelCheckEmail } from "../AuthFunnelCheckEmail";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelSignField } from "../AuthFunnelSignField";
import { AuthFunnelSignpost } from "../AuthFunnelSignpost";
import { authFunnelCopy } from "../authFunnelCopy";
import {
  authFunnelCaptchaMessage,
  authFunnelErrorMessage,
} from "../authFunnelErrors";
import {
  companyFitsOnOneLine,
  resolveInitialCompany,
} from "../rememberedCompany";
import { useAuthFunnelError } from "../useAuthFunnelError";
import { forgotPasswordCopy as copy } from "./forgotPasswordCopy";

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
  const focusCompany = useRef(false);
  const focusEmail = useRef(false);

  const {
    register,
    handleSubmit,
    setFocus,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
      subdomain: initialCompany.value,
    },
  });

  // «Cambiar»: la placa se quita y el foco pasa al campo que la reemplaza.
  useEffect(() => {
    if (rememberedCompany || !focusCompany.current) return;
    focusCompany.current = false;
    setFocus("subdomain");
  }, [rememberedCompany, setFocus]);

  // «Corregir correo»: el formulario vuelve con lo escrito.
  useEffect(() => {
    if (sentRequest || !focusEmail.current) return;
    focusEmail.current = false;
    setFocus("email");
  }, [sentRequest, setFocus]);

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
      <AuthFunnelCheckEmail
        email={sentRequest.email}
        copy={copy.success}
        backToLogin={copy.backToLogin}
        devHint={import.meta.env.DEV ? copy.success.devHint : undefined}
        onResend={(token) => requestResetLink(sentRequest, token)}
        onCorrect={() => {
          focusEmail.current = true;
          setSentRequest(null);
        }}
      >
        {copy.success.bodyBeforeCompany}
        <b
          className={cn(
            companyFitsOnOneLine(sentRequest.subdomain) && "auth-sign-nowrap",
          )}
        >
          {sentRequest.subdomain}
        </b>
        {copy.success.bodyAfterCompany}
      </AuthFunnelCheckEmail>
    );
  }

  return (
    <AuthFunnelSignpost
      screen={rememberedCompany ? "request" : "request-company"}
      title={copy.title}
      plate={
        rememberedCompany ? (
          <AuthFunnelCompanyPlate
            company={rememberedCompany}
            onChangeCompany={() => {
              setValue("subdomain", "");
              focusCompany.current = true;
              setRememberedCompany(null);
            }}
          />
        ) : null
      }
      description={copy.description}
      support={copy.support}
    >
      <form
        noValidate
        onSubmit={handleSubmit(onSubmit, () => setShowFieldSummary(true))}
        className="auth-sign-form"
      >
        <AuthFunnelError error={error} plain className="auth-sign-alert" />

        {rememberedCompany ? null : (
          <AuthFunnelCompanyInput
            registration={register("subdomain")}
            errorMessage={errors.subdomain?.message}
          />
        )}

        <AuthFunnelSignField
          id="email"
          label={copy.fields.email}
          errorMessage={errors.email?.message}
        >
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={copy.fields.emailPlaceholder}
            className="auth-sign-input"
            {...register("email")}
            {...getRegisterFieldErrorProps("email", errors.email?.message)}
          />
        </AuthFunnelSignField>

        <TurnstileWidget
          {...captcha.widgetProps}
          className="auth-sign-captcha"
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

export default ForgotPasswordPage;
