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
import { TurnstileWidget } from "@shared/ui/turnstile";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";

import {
  authApi,
  tokenStorage,
  markFreshLoginSession,
  isMfaChallenge,
  type UserJSON,
} from "@features/auth";
import { loginSchema, type LoginFormData } from "@features/auth";
import { cn } from "@shared/lib/utils/cn";
import { mapBackendError } from "@shared/utils/errorMapper";
import { resolvePostLoginHref } from "@shared/utils/resolvePostLoginHref";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { AuthFunnelCompanyField } from "../AuthFunnelCompanyField";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelFormHeader } from "../AuthFunnelFormHeader";
import { PasswordVisibilityToggle } from "../PasswordVisibilityToggle";
import { authFunnelCopy } from "../authFunnelCopy";
import { authFunnelCaptchaMessage } from "../authFunnelErrors";
import {
  authFunnelField,
  authFunnelFieldError,
  authFunnelInlineLink,
  authFunnelLink,
} from "../authFunnelStyles";
import { resolveInitialCompany } from "../rememberedCompany";
import { useAuthFunnelError } from "../useAuthFunnelError";
import { loginCopy as copy } from "./loginCopy";
import { loginErrorMessage } from "./loginErrorMessage";
import { OpenSessionNotice } from "./OpenSessionNotice";
import {
  companyFromLink,
  findOpenSession,
  storedSessionCompany,
  type OpenSession,
} from "./openSession";

/**
 * LoginPage — auth multi-tenant fuera de AuthProvider.
 */
const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { open: registrationOpen } = usePublicSelfServeRegister();

  const [showPassword, setShowPassword] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [error, setError] = useAuthFunnelError();
  const [showFieldSummary, setShowFieldSummary] = useState(false);
  const captcha = useTurnstileToken();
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
  const linkCompany = companyFromLink(subdomainFromQuery);
  const [openSession, setOpenSession] = useState<OpenSession | null>(() =>
    linkCompany ? findOpenSession(linkCompany) : null,
  );
  const focusOnReturn = useRef(false);
  const [changingCompany, setChangingCompany] = useState(false);
  const rememberedCompany = changingCompany ? null : initialCompany.remembered;

  const {
    register,
    handleSubmit,
    getValues,
    reset,
    setFocus,
    setValue,
    formState: { errors, isSubmitting },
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
    if (linkCompany) {
      // Sin datos de la empresa abierta no hay qué preguntar: se inicia sesión.
      if (!storedSessionCompany()) return;
      const other = findOpenSession(linkCompany);
      if (other) {
        setOpenSession(other);
        return;
      }
    }
    const role = tokenStorage.getUser()?.role;
    navigate(resolvePostLoginHref(from, role), { replace: true });
  }, [navigate, from, linkCompany]);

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

  useEffect(() => {
    if (openSession || !focusOnReturn.current) return;
    focusOnReturn.current = false;
    setFocus(getValues("email") ? "password" : "email");
  }, [openSession, getValues, setFocus]);

  /** Vuelve a mirar la sesión guardada: pudo cambiar en otra pestaña. */
  const continueToCompany = (company: string) => {
    const other = findOpenSession(company);
    if (other) {
      setOpenSession(other);
      return;
    }
    if (tokenStorage.hasSession() && storedSessionCompany()) {
      navigate("/dashboard", { replace: true });
      return;
    }
    const email = getValues("email");
    reset({ email, password: "", subdomain: company });
    setChangingCompany(false);
    focusOnReturn.current = true;
    setOpenSession(null);
    // La empresa va en la dirección: se muestra como dato y aguanta recargar.
    navigate(`/login?subdomain=${encodeURIComponent(company)}`, {
      replace: true,
      state: { inviteEmail: email },
    });
  };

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

    // Otra pestaña pudo abrir sesión con esta página a la vista.
    const other = findOpenSession(data.subdomain);
    if (other) {
      setValue("password", "");
      captcha.resetToken();
      setOpenSession(other);
      return;
    }

    const verification = await captcha.requestToken();
    if (verification.problem) {
      setError(authFunnelCaptchaMessage(verification.problem));
      return;
    }

    try {
      const { subdomain } = data;
      const response = await authApi.login({
        email: data.email,
        password: data.password,
        subdomain,
        ...(verification.token ? { captchaToken: verification.token } : {}),
      });

      if (isMfaChallenge(response)) {
        setMfaChallengeToken(response.mfaChallengeToken);
        setPendingSubdomain(subdomain);
        setMfaCode("");
        return;
      }

      finishLogin(response, subdomain);
    } catch (err: unknown) {
      setError(loginErrorMessage(err));
      // Token Turnstile = un solo uso (también si el login falló por credenciales).
      captcha.resetToken();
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

    // Otra pestaña pudo abrir sesión mientras se escribía el código.
    const other = findOpenSession(pendingSubdomain);
    if (other) {
      setMfaChallengeToken(null);
      setMfaCode("");
      setValue("password", "");
      setOpenSession(other);
      return;
    }

    setIsVerifyingCode(true);
    try {
      const response = await authApi.verifyMfaLogin({
        mfaChallengeToken,
        code: mfaCode.trim(),
      });
      finishLogin(response, pendingSubdomain);
    } catch (err: unknown) {
      const mapped = mapBackendError(err);
      setError(loginErrorMessage(err));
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
      setIsVerifyingCode(false);
    }
  };

  if (openSession) {
    return (
      <OpenSessionNotice
        key={openSession.identity}
        session={openSession}
        onStay={() => navigate("/dashboard", { replace: true })}
        onContinue={() => continueToCompany(openSession.target)}
      />
    );
  }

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

      <AuthFunnelError error={error} className="mb-6" />

      {mfaChallengeToken ? (
        // Sin `key`, React reutilizaría los campos del otro formulario.
        <form key="mfa" onSubmit={onMfaSubmit} className="auth-funnel-form">
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {copy.mfa.stepAnnouncement}
          </p>
          <div className={authFunnelField}>
            <Label htmlFor="mfa-code">{copy.mfa.codeLabel}</Label>
            <Input
              id="mfa-code"
              ref={mfaCodeInputRef}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              spellCheck={false}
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
              className={authFunnelFieldError}
            />
          </div>
          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={isVerifyingCode}
            isLoading={isVerifyingCode}
          >
            {!isVerifyingCode && <ShieldCheck className="mr-2 h-4 w-4" />}
            {isVerifyingCode ? copy.mfa.submitting : copy.mfa.submit}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            disabled={isVerifyingCode}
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
          key="credentials"
          noValidate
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
          />

          <div className={authFunnelField}>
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
            <FieldInlineError
              fieldId="email"
              message={errors.email?.message}
              className={authFunnelFieldError}
            />
          </div>

          <div className={authFunnelField}>
            <div className="flex items-center justify-between">
              <Label htmlFor="password">{copy.fields.password}</Label>
              <Link
                to={{
                  pathname: "/forgot-password",
                  search: subdomainFromQuery
                    ? `?subdomain=${encodeURIComponent(subdomainFromQuery)}`
                    : "",
                }}
                className={cn(
                  authFunnelLink,
                  "-my-[15px] inline-flex min-h-11 items-center text-sm sm:-my-3 sm:min-h-0",
                )}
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
            <Link to="/register" className={authFunnelInlineLink}>
              {copy.registerLink}
            </Link>
          ) : (
            <Link
              to={authFunnelCopy.salesHref}
              className={authFunnelInlineLink}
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
