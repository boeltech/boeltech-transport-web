import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { AlertWithIcon } from "@shared/ui/alert";
import {
  FieldInlineError,
  FormValidationSummary,
  getRegisterFieldErrorProps,
} from "@shared/ui/form";
import {
  isTurnstileConfigured,
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@shared/ui/turnstile";
import { apiClient } from "@shared/api";
import { tokenStorage } from "@features/auth/infrastructure";
import {
  forgotPasswordSchema,
  type ForgotPasswordFormData,
} from "@features/auth";
import { mapBackendError } from "@shared/utils/errorMapper";
import { AuthFunnelCompanyField } from "../AuthFunnelCompanyField";
import { AuthFunnelFormHeader } from "../AuthFunnelFormHeader";
import { AuthFunnelResendLink } from "../AuthFunnelResendLink";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { authFunnelCopy } from "../authFunnelCopy";
import { resolveInitialCompany } from "../rememberedCompany";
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentRequest, setSentRequest] = useState<ForgotPasswordRequest | null>(
    null,
  );
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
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
    formState: { errors },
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

    if (isTurnstileConfigured() && !captchaToken) {
      setError(authFunnelCopy.captchaRequired);
      return;
    }

    setIsSubmitting(true);

    try {
      const request = {
        email: data.email,
        subdomain: data.subdomain.trim().toLowerCase(),
      };
      await requestResetLink(request, captchaToken);
      setSentRequest(request);
    } catch (err: unknown) {
      setError(mapBackendError(err).message);
      turnstileRef.current?.reset();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (sentRequest) {
    return (
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check aria-hidden />}
        title={copy.success.title}
        description={copy.success.body(
          sentRequest.email,
          sentRequest.subdomain,
        )}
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

      {error && (
        <AlertWithIcon variant="destructive" className="mb-6">
          {error}
        </AlertWithIcon>
      )}

      <form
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

export default ForgotPasswordPage;
