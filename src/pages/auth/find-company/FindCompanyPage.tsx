import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { FieldInlineError, getRegisterFieldErrorProps } from "@shared/ui/form";
import { TurnstileWidget } from "@shared/ui/turnstile";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import { apiClient } from "@shared/api";
import { findCompanySchema, type FindCompanyFormData } from "@features/auth";
import { cn } from "@shared/lib/utils/cn";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelFormHeader } from "../AuthFunnelFormHeader";
import { AuthFunnelResendLink } from "../AuthFunnelResendLink";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import {
  authFunnelCaptchaMessage,
  authFunnelErrorMessage,
} from "../authFunnelErrors";
import {
  authFunnelField,
  authFunnelFieldError,
  authFunnelLink,
} from "../authFunnelStyles";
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
    <div className="w-full">
      <AuthFunnelFormHeader title={copy.title} description={copy.description} />

      <AuthFunnelError error={error} className="mb-6" />

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="auth-funnel-form"
      >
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

export default FindCompanyPage;
