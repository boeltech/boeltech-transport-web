import { useEffect, useRef, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Link,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { ShieldCheck } from "lucide-react";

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

import {
  authApi,
  tokenStorage,
  markFreshLoginSession,
  isMfaChallenge,
  type UserJSON,
} from "@features/auth";
import { loginSchema, type LoginFormData } from "@features/auth";
import { mapBackendError } from "@shared/utils/errorMapper";
import { resolvePostLoginHref } from "@shared/utils/resolvePostLoginHref";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { AuthFunnelCompanyField } from "../AuthFunnelCompanyField";
import { AuthFunnelFormHeader } from "../AuthFunnelFormHeader";
import { PasswordVisibilityToggle } from "../PasswordVisibilityToggle";
import { authFunnelCopy } from "../authFunnelCopy";
import { resolveInitialCompany } from "../rememberedCompany";
import { loginCopy as copy } from "./loginCopy";

/**
 * LoginPage — auth multi-tenant fuera de AuthProvider.
 */
const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { open: registrationOpen } = usePublicSelfServeRegister();

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFieldSummary, setShowFieldSummary] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(
    null,
  );
  const [mfaCode, setMfaCode] = useState("");
  const [mfaFieldError, setMfaFieldError] = useState<string | null>(null);
  const [pendingSubdomain, setPendingSubdomain] = useState("");
  const mfaCodeInputRef = useRef<HTMLInputElement>(null);

  const locationState = location.state as {
    from?: { pathname: string };
    sessionExpired?: boolean;
  } | null;

  const from = locationState?.from?.pathname || "/dashboard";
  const sessionExpired = locationState?.sessionExpired === true;
  const inviteEmail =
    (location.state as { inviteEmail?: string } | null)?.inviteEmail ?? "";

  const subdomainFromQuery = searchParams.get("subdomain");
  const initialCompany = resolveInitialCompany(
    subdomainFromQuery,
    tokenStorage.getSubdomain(),
  );
  const [changingCompany, setChangingCompany] = useState(false);
  const rememberedCompany = changingCompany ? null : initialCompany.remembered;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<LoginFormData, unknown, LoginFormData>({
    resolver: zodResolver(loginSchema) as Resolver<LoginFormData>,
    defaultValues: {
      email: "",
      password: "",
      subdomain: initialCompany.value,
    },
  });

  // Ola 9: bounce si ya hay sesión ERP (paridad platform login; sin loop con PrivateRoute).
  useEffect(() => {
    if (!tokenStorage.hasSession()) return;
    const role = tokenStorage.getUser()?.role;
    navigate(resolvePostLoginHref(from, role), { replace: true });
  }, [navigate, from]);

  useEffect(() => {
    reset({
      email: inviteEmail,
      password: "",
      subdomain: initialCompany.value,
    });
    setChangingCompany(false);
  }, [inviteEmail, initialCompany.value, reset]);

  // F3: al pasar al paso MFA, anunciar (aria-live) y enfocar el código.
  useEffect(() => {
    if (!mfaChallengeToken) return;
    mfaCodeInputRef.current?.focus();
  }, [mfaChallengeToken]);

  const fieldSummaryMessages = [
    errors.subdomain?.message,
    errors.email?.message,
    errors.password?.message,
  ].filter((m): m is string => Boolean(m));

  const finishLogin = (
    response: {
      accessToken?: string;
      refreshToken?: string;
      user: Pick<UserJSON, "role" | "onboardingCompletedAt"> &
        Parameters<typeof tokenStorage.setUser>[0];
    },
    subdomain: string,
  ) => {
    if (response.accessToken && response.refreshToken) {
      tokenStorage.setToken(response.accessToken);
      tokenStorage.setRefreshToken(response.refreshToken);
    } else {
      tokenStorage.removeToken();
      tokenStorage.removeRefreshToken();
    }
    tokenStorage.setUser(response.user);
    tokenStorage.setSubdomain(subdomain);
    markFreshLoginSession();

    if (response.user.onboardingCompletedAt == null) {
      navigate("/onboarding", { replace: true });
      return;
    }

    navigate(resolvePostLoginHref(from, response.user.role), { replace: true });
  };

  const onSubmit = async (data: LoginFormData) => {
    setError(null);
    setShowFieldSummary(false);

    if (isTurnstileConfigured() && !captchaToken) {
      setError(authFunnelCopy.captchaRequired);
      return;
    }

    setIsSubmitting(true);

    try {
      const subdomain = data.subdomain.toLowerCase();
      const response = await authApi.login({
        email: data.email,
        password: data.password,
        subdomain,
        ...(captchaToken ? { captchaToken } : {}),
      });

      if (isMfaChallenge(response)) {
        setMfaChallengeToken(response.mfaChallengeToken);
        setPendingSubdomain(subdomain);
        setMfaCode("");
        return;
      }

      finishLogin(response, subdomain);
    } catch (err: unknown) {
      const mapped = mapBackendError(err);
      let message =
        mapped.code === "INVALID_CREDENTIALS"
          ? copy.invalidCredentials
          : mapped.message;
      if (!navigator.onLine) {
        message = copy.offline;
      }
      setError(message);
      // Token Turnstile = un solo uso (también si el login falló por credenciales).
      turnstileRef.current?.reset();
    } finally {
      setIsSubmitting(false);
    }
  };

  const onMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    if (mfaCode.trim().length < 6) {
      setMfaFieldError(copy.mfa.codeRequired);
      return;
    }
    setMfaFieldError(null);
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await authApi.verifyMfaLogin({
        mfaChallengeToken,
        code: mfaCode.trim(),
      });
      finishLogin(response, pendingSubdomain);
    } catch (err: unknown) {
      const mapped = mapBackendError(err);
      setError(!navigator.onLine ? copy.offline : mapped.message);
      if (
        mapped.code === "MFA_CHALLENGE_EXPIRED" ||
        mapped.code === "ACCOUNT_LOCKED"
      ) {
        setMfaChallengeToken(null);
        setMfaCode("");
        setMfaFieldError(null);
      } else if (mapped.code === "MFA_INVALID") {
        setMfaCode("");
        setMfaFieldError(null);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full">
      <AuthFunnelFormHeader
        title={mfaChallengeToken ? copy.mfa.title : copy.title}
        description={
          mfaChallengeToken
            ? copy.mfa.description
            : rememberedCompany
              ? undefined
              : copy.description
        }
      />

      {sessionExpired && !mfaChallengeToken && (
        <AlertWithIcon variant="default" className="mb-6">
          {copy.sessionExpired}
        </AlertWithIcon>
      )}

      {error && (
        <AlertWithIcon variant="destructive" className="mb-6">
          {error}
        </AlertWithIcon>
      )}

      {mfaChallengeToken ? (
        <form onSubmit={onMfaSubmit} className="auth-funnel-form">
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {copy.mfa.stepAnnouncement}
          </p>
          <div className="space-y-2">
            <Label htmlFor="mfa-code">{copy.mfa.codeLabel}</Label>
            <Input
              id="mfa-code"
              ref={mfaCodeInputRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder={copy.mfa.codePlaceholder}
              value={mfaCode}
              onChange={(ev) => {
                setMfaCode(ev.target.value);
                if (mfaFieldError) setMfaFieldError(null);
              }}
              error={Boolean(mfaFieldError)}
              aria-invalid={Boolean(mfaFieldError)}
              aria-describedby={mfaFieldError ? "mfa-code-error" : undefined}
            />
            <FieldInlineError
              fieldId="mfa-code"
              message={mfaFieldError ?? undefined}
            />
          </div>
          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={isSubmitting}
            isLoading={isSubmitting}
          >
            {!isSubmitting && <ShieldCheck className="mr-2 h-4 w-4" />}
            {isSubmitting ? copy.mfa.submitting : copy.mfa.submit}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            disabled={isSubmitting}
            onClick={() => {
              setMfaChallengeToken(null);
              setMfaCode("");
              setError(null);
              setMfaFieldError(null);
            }}
          >
            {copy.mfa.back}
          </Button>
        </form>
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit, () => setShowFieldSummary(true))}
          className="auth-funnel-form"
          data-testid="login-form"
        >
          <AuthFunnelCompanyField
            remembered={rememberedCompany}
            onChangeCompany={() => {
              setValue("subdomain", "");
              setChangingCompany(true);
            }}
            registration={register("subdomain")}
            errorMessage={errors.subdomain?.message}
            hint={
              <>
                {copy.fields.subdomainHint}{" "}
                <Link
                  to="/login/find-company"
                  className="text-primary font-medium underline-offset-4 hover:underline"
                >
                  {copy.fields.findCompany}
                </Link>
              </>
            }
          />

          <div className="space-y-1.5">
            <Label htmlFor="email">{copy.fields.email}</Label>
            <Input
              id="email"
              type="email"
              placeholder={copy.fields.emailPlaceholder}
              autoComplete="email"
              data-testid="login-email"
              {...register("email")}
              {...getRegisterFieldErrorProps("email", errors.email?.message)}
            />
            <FieldInlineError fieldId="email" message={errors.email?.message} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">{copy.fields.password}</Label>
              <Link
                to={{
                  pathname: "/forgot-password",
                  search: subdomainFromQuery
                    ? `?subdomain=${encodeURIComponent(subdomainFromQuery)}`
                    : "",
                }}
                className="text-primary -my-3 inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline sm:min-h-0"
              >
                {copy.fields.forgotPassword}
              </Link>
            </div>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder={copy.fields.passwordPlaceholder}
                autoComplete="current-password"
                className="pr-11"
                data-testid="login-password"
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
          </div>

          {/* Con un solo error basta el mensaje del campo (láminas). */}
          {showFieldSummary && fieldSummaryMessages.length > 1 ? (
            <FormValidationSummary
              title={copy.validationSummaryTitle}
              messages={fieldSummaryMessages}
            />
          ) : null}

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
            data-testid="login-submit"
          >
            {isSubmitting ? copy.submitting : copy.submit}
          </Button>
        </form>
      )}

      {!mfaChallengeToken && (
        <p className="text-muted-foreground mt-[18px] text-center text-sm">
          {copy.registerPrompt}{" "}
          {registrationOpen ? (
            <Link
              to="/register"
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              {copy.registerLink}
            </Link>
          ) : (
            <Link
              to={authFunnelCopy.salesHref}
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              {copy.contactSales}
            </Link>
          )}
        </p>
      )}
    </div>
  );
};

export default LoginPage;
