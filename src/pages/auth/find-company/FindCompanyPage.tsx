import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { AlertWithIcon } from "@shared/ui/alert";
import { FieldInlineError, getRegisterFieldErrorProps } from "@shared/ui/form";
import {
  isTurnstileConfigured,
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@shared/ui/turnstile";
import { apiClient } from "@shared/api";
import { findCompanySchema, type FindCompanyFormData } from "@features/auth";
import { mapBackendError } from "@shared/utils/errorMapper";
import { AuthFunnelFormHeader } from "../AuthFunnelFormHeader";
import { AuthFunnelResendLink } from "../AuthFunnelResendLink";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { authFunnelCopy } from "../authFunnelCopy";
import { findCompanyCopy as copy } from "./findCompanyCopy";

function requestCompanyReminder(email: string, captchaToken: string | null) {
  return apiClient.post("/auth/company-reminder", {
    email,
    ...(captchaToken ? { captchaToken } : {}),
  });
}

const FindCompanyPage = () => {
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);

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

    if (isTurnstileConfigured() && !captchaToken) {
      setError(authFunnelCopy.captchaRequired);
      return;
    }

    try {
      await requestCompanyReminder(email, captchaToken);
      setSentTo(email);
    } catch (err: unknown) {
      setError(mapBackendError(err).message);
      turnstileRef.current?.reset();
    }
  };

  if (sentTo) {
    return (
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check aria-hidden />}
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
          />
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  return (
    <div className="w-full">
      <AuthFunnelFormHeader title={copy.title} description={copy.description} />

      {error ? (
        <AlertWithIcon variant="destructive" className="mb-6">
          {error}
        </AlertWithIcon>
      ) : null}

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="auth-funnel-form"
      >
        <div className="space-y-1.5">
          <Label htmlFor="email">{copy.fields.email}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={copy.fields.emailPlaceholder}
            {...register("email")}
            {...getRegisterFieldErrorProps("email", errors.email?.message)}
          />
          <FieldInlineError fieldId="email" message={errors.email?.message} />
        </div>

        <TurnstileWidget
          ref={turnstileRef}
          onToken={setCaptchaToken}
          className="flex justify-center"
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
          className="text-primary inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline"
        >
          {copy.backToLogin}
        </Link>
      </div>
    </div>
  );
};

export default FindCompanyPage;
