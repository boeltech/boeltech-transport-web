import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { getRegisterFieldErrorProps } from "@shared/ui/form";
import { TurnstileWidget } from "@shared/ui/turnstile";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import { apiClient } from "@shared/api";
import { findCompanySchema, type FindCompanyFormData } from "@features/auth";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelResendLink } from "../AuthFunnelResendLink";
import { AuthFunnelSignField } from "../AuthFunnelSignField";
import { AuthFunnelSignpost } from "../AuthFunnelSignpost";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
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

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FindCompanyFormData>({
    resolver: zodResolver(findCompanySchema),
    defaultValues: { email: "" },
  });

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
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check strokeWidth={2.5} aria-hidden />}
        title={copy.success.title}
        description={copy.success.body(sentTo)}
      >
        <div className="auth-funnel-form w-full">
          <p className="text-sm">{copy.success.spam}</p>
          <Button asChild size="lg" className="auth-funnel-cta">
            <Link to="/login">{copy.backToLogin}</Link>
          </Button>
          <AuthFunnelResendLink
            onSend={(token) => requestCompanyReminder(sentTo, token)}
            copy={copy.success}
            rateLimit={copy.rateLimit}
          />
        </div>
      </AuthFunnelStatusBlock>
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
