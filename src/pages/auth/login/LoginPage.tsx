import { useEffect, useRef, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Link,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";

import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Alert } from "@shared/ui/alert";
import {
  FormValidationSummary,
  getFieldErrorAriaProps,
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
import {
  AuthFunnelCompanyInput,
  AuthFunnelCompanyPlate,
} from "../AuthFunnelCompanyField";
import { AuthFunnelError } from "../AuthFunnelError";
import { AuthFunnelSignField } from "../AuthFunnelSignField";
import { AuthFunnelSignpost } from "../AuthFunnelSignpost";
import { PasswordVisibilityToggle } from "../PasswordVisibilityToggle";
import { authFunnelCopy } from "../authFunnelCopy";
import { authFunnelCaptchaMessage } from "../authFunnelErrors";
import { resolveInitialCompany } from "../rememberedCompany";
import { growSign } from "../signMotion";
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

/** Lo que se espera la respuesta del registro antes de mostrar el pie. */
const REGISTRATION_WAIT_MS = 2_000;

/**
 * LoginPage — auth multi-tenant fuera de AuthProvider.
 */
const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const {
    open: registrationOpen,
    resolved: registrationResolved,
    failed: registrationFailed,
  } = usePublicSelfServeRegister();
  const registrationPending = registrationResolved === false;
  const [registrationLate, setRegistrationLate] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [error, setError] = useAuthFunnelError();
  /** Con el primer error el aviso ya no vuelve: cada envío limpia el error. */
  const [expiredDismissed, setExpiredDismissed] = useState(false);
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
  const focusCompany = useRef(false);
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

  useEffect(() => {
    if (!registrationPending) return;
    const timer = setTimeout(
      () => setRegistrationLate(true),
      REGISTRATION_WAIT_MS,
    );
    return () => clearTimeout(timer);
  }, [registrationPending]);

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

  useEffect(() => {
    if (error) setExpiredDismissed(true);
  }, [error]);

  // F3: al pasar al paso MFA, anunciar (aria-live) y enfocar el código.
  useEffect(() => {
    if (!mfaChallengeToken) return;
    mfaCodeInputRef.current?.focus();
  }, [mfaChallengeToken]);

  // «Cambiar»: la placa se quita y el foco pasa al campo que la reemplaza.
  useEffect(() => {
    if (!changingCompany || !focusCompany.current) return;
    focusCompany.current = false;
    setFocus("subdomain");
  }, [changingCompany, setFocus]);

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

    navigate(
      response.user.onboardingCompletedAt == null
        ? "/onboarding"
        : resolvePostLoginHref(from, response.user.role),
      { replace: true },
    );
    growSign();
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
      if (mapBackendError(err).code === "ACCOUNT_LOCKED") {
        setValue("password", "");
      }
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
        if (mapped.code === "ACCOUNT_LOCKED") setValue("password", "");
      } else {
        if (mapped.code === "MFA_INVALID") {
          setMfaCode("");
          setMfaFieldError(null);
        }
        // «Verificar» se deshabilitó al enviar y perdió el foco.
        mfaCodeInputRef.current?.focus();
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

  const errorAlert = (
    <AuthFunnelError error={error} plain className="auth-sign-alert" />
  );

  if (mfaChallengeToken) {
    return (
      <AuthFunnelSignpost
        key="two-step"
        screen="two-step"
        title={copy.mfa.title}
      >
        {/* Sin `key`, React reutilizaría los campos del otro formulario. */}
        <form key="mfa" onSubmit={onMfaSubmit} className="auth-sign-form">
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {copy.mfa.stepAnnouncement}
          </p>
          {errorAlert}
          <p className="auth-sign-text">{copy.mfa.description}</p>
          <AuthFunnelSignField
            id="mfa-code"
            label={copy.mfa.codeLabel}
            errorMessage={mfaFieldError ?? undefined}
          >
            <Input
              id="mfa-code"
              ref={mfaCodeInputRef}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              spellCheck={false}
              autoComplete="one-time-code"
              placeholder={copy.mfa.codePlaceholder}
              className="auth-sign-input"
              value={mfaCode}
              onChange={(ev) => {
                setMfaCode(ev.target.value);
                if (mfaFieldError) setMfaFieldError(null);
              }}
              {...getFieldErrorAriaProps(
                "mfa-code",
                mfaFieldError ?? undefined,
              )}
            />
          </AuthFunnelSignField>
          <Button
            type="submit"
            className="auth-sign-button"
            isLoading={isVerifyingCode}
          >
            {isVerifyingCode ? copy.mfa.submitting : copy.mfa.submit}
          </Button>
          <p className="auth-sign-note">
            <button
              type="button"
              className="auth-sign-link"
              disabled={isVerifyingCode}
              onClick={() => {
                setMfaChallengeToken(null);
                setMfaCode("");
                setError(null);
                setMfaFieldError(null);
              }}
            >
              {copy.mfa.back}
            </button>
          </p>
        </form>
      </AuthFunnelSignpost>
    );
  }

  return (
    <AuthFunnelSignpost
      screen={rememberedCompany ? "enter" : "enter-company"}
      title={copy.title}
      plate={
        rememberedCompany ? (
          <AuthFunnelCompanyPlate
            company={rememberedCompany}
            onChangeCompany={() => {
              setValue("subdomain", "");
              focusCompany.current = true;
              setChangingCompany(true);
            }}
          />
        ) : null
      }
      support={rememberedCompany ? undefined : copy.invitedHint}
    >
      <form
        key="credentials"
        noValidate
        onSubmit={handleSubmit(onSubmit, () => setShowFieldSummary(true))}
        className="auth-sign-form"
        data-testid="login-form"
      >
        {sessionExpired && !error && !expiredDismissed ? (
          <Alert className="auth-sign-alert auth-sign-alert-info">
            {copy.sessionExpired}
          </Alert>
        ) : null}
        {errorAlert}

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
            placeholder={copy.fields.emailPlaceholder}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            className="auth-sign-input"
            data-testid="login-email"
            {...register("email")}
            {...getRegisterFieldErrorProps("email", errors.email?.message)}
          />
        </AuthFunnelSignField>

        <AuthFunnelSignField
          id="password"
          label={copy.fields.password}
          labelAction={
            <Link
              to={{
                pathname: "/forgot-password",
                search: subdomainFromQuery
                  ? `?subdomain=${encodeURIComponent(subdomainFromQuery)}`
                  : "",
              }}
              className="auth-sign-link"
            >
              {copy.fields.forgotPassword}
            </Link>
          }
          errorMessage={errors.password?.message}
        >
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder={copy.fields.passwordPlaceholder}
            autoComplete="current-password"
            autoCapitalize="none"
            spellCheck={false}
            className="auth-sign-input"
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
            className="auth-sign-eye"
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
          isLoading={isSubmitting}
          data-testid="login-submit"
        >
          {isSubmitting ? copy.submitting : copy.submit}
        </Button>

        {/* Guarda su lugar sin verse hasta saber si el registro está abierto.
            Si la consulta falla o tarda, se muestra como registro cerrado. */}
        <p
          className={cn(
            "auth-sign-note",
            registrationPending && !registrationLate && "invisible",
          )}
        >
          {copy.registerPrompt}{" "}
          {registrationOpen && !registrationPending && !registrationFailed ? (
            <Link to="/register" className="auth-sign-link">
              {copy.registerLink}
            </Link>
          ) : (
            <Link to={authFunnelCopy.salesHref} className="auth-sign-link">
              {copy.contactSales}
            </Link>
          )}
        </p>
      </form>
    </AuthFunnelSignpost>
  );
};

export default LoginPage;
