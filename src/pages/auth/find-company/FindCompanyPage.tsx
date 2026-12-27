import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { getRegisterFieldErrorProps } from "@shared/ui/form";
import { TurnstileWidget } from "@shared/ui/turnstile";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import { apiClient } from "@shared/api";
import { findCompanySchema, type FindCompanyFormData } from "@features/auth";
import { AuthFunnelCheckEmail } from "../AuthFunnelCheckEmail";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelSignField } from "../AuthFunnelSignField";
import { AuthFunnelSignpost } from "../AuthFunnelSignpost";
import {
  authFunnelCaptchaMessage,
  authFunnelErrorMessage,
} from "../authFunnelErrors";
import { useAuthFunnelError } from "../useAuthFunnelError";
import { findCompanyCopy as copy } from "./findCompanyCopy";

function requestCompanyReminder(email: string, captchaToken: string | null) {
  return apiClient.post("/auth/company-reminder", {
    email,
    ...(captchaToken ? { captchaToken } : {}),
  });
}

const FindCompanyPage = () => {
  const [error, setError] = useAuthFunnelError();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const captcha = useTurnstileToken();
  const focusEmail = useRef(false);

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FindCompanyFormData>({
    resolver: zodResolver(findCompanySchema),
    defaultValues: { email: "" },
  });

  // «Corregir correo»: el formulario vuelve con lo escrito.
  useEffect(() => {
    if (sentTo || !focusEmail.current) return;
    focusEmail.current = false;
    setFocus("email");
  }, [sentTo, setFocus]);

  const onSubmit = async ({ email }: FindCompanyFormData) => {
    setError(null);

    const verification = await captcha.requestToken();
    if (verification.problem) {
      setError(authFunnelCaptchaMessage(verification.problem));
      return;
    }

    try {
      await requestCompanyReminder(email, verification.token);
      setSentTo(email);
    } catch (err: unknown) {
      setError(authFunnelErrorMessage(err, copy.rateLimit));
      captcha.resetToken();
    }
  };

  if (sentTo) {
    return (
      <AuthFunnelCheckEmail
        email={sentTo}
        copy={copy.success}
        backToLogin={copy.backToLogin}
        rateLimit={copy.rateLimit}
        onResend={(token) => requestCompanyReminder(sentTo, token)}
        onCorrect={() => {
          focusEmail.current = true;
          setSentTo(null);
        }}
      >
        {copy.success.bodyAfterEmail}
      </AuthFunnelCheckEmail>
    );
  }

  return (
    <AuthFunnelSignpost
      screen="request"
      title={copy.title}
      description={copy.description}
      support={
        <>
          {copy.supportBeforeExample}
          <span className="auth-sign-nowrap">{copy.supportExample}</span>
          {copy.supportAfterExample}
        </>
      }
    >
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="auth-sign-form"
      >
        <AuthFunnelError error={error} plain className="auth-sign-alert" />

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

export default FindCompanyPage;
