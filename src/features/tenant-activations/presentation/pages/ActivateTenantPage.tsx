/**
 * Página pública `/activate-tenant`, con el token en el enlace.
 * Verify → accept (sin set-password) → CTA a `/login` con subdomain.
 * No escribe erp_platform_* ni emite sesión tenant (ADR-0073 / T5).
 */
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLinkToken } from "@shared/hooks/useLinkToken";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { mapBackendError } from "@shared/utils/errorMapper";
import { AuthFunnelConfirm } from "@pages/auth/AuthFunnelConfirm";
import {
  AuthFunnelLinkIncomplete,
  AuthFunnelLinkUnavailable,
} from "@pages/auth/AuthFunnelLinkProblem";
import { AuthFunnelStatusBlock } from "@pages/auth/AuthFunnelStatusBlock";
import { authFunnelCopy } from "@pages/auth/authFunnelCopy";
import { linkFailure } from "@pages/auth/authFunnelErrors";
import { confirmFailureMessage, linkCopy } from "@pages/auth/linkCopy";
import { signTextWidth } from "@pages/auth/signTextFit";
import { useAuthFunnelError } from "@pages/auth/useAuthFunnelError";
import { useVerifyTenantActivation } from "../../application/hooks/useVerifyTenantActivation";
import { tenantActivationsApi } from "../../infrastructure/tenantActivationsApi";
import { tenantActivationCopy as copy } from "../copy/tenantActivationCopy";

/** La respuesta de confirmar, o el enlace que dejó de servir mientras tanto. */
type Outcome = { activated: string } | "used" | "dead";

const LINK_USED = "ACTIVATION_USED";

/** El correo mide 18 px y en celular el renglón deja unos 280 px. */
const emailFitsOnOneLine = (email: string) =>
  signTextWidth(email, "hanken") * 18 <= 280;

export function ActivateTenantPage() {
  const token = useLinkToken({ hide: true });
  // Otro enlace en la misma pestaña empieza de cero.
  return token ? (
    <ActivateTenantContent key={token} token={token} />
  ) : (
    <AuthFunnelLinkIncomplete />
  );
}

/** Entrar o crear otra contraseña; sin `company`, la pantalla pide la empresa. */
function nextSteps(company?: string) {
  const search = company ? `?subdomain=${encodeURIComponent(company)}` : "";
  return {
    action: (
      <Button asChild className="auth-sign-button">
        <Link to={{ pathname: "/login", search }}>{linkCopy.login}</Link>
      </Button>
    ),
    links: (
      <p>
        {copy.passwordPrompt}{" "}
        <Link
          to={{ pathname: "/forgot-password", search }}
          className="auth-sign-link"
        >
          {copy.createPassword}
        </Link>
      </p>
    ),
  };
}

function ActivateTenantContent({ token }: { token: string }) {
  const check = useVerifyTenantActivation(token);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [isSending, setIsSending] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useAuthFunnelError();

  const activate = async () => {
    // Dos clics seguidos llegan antes de que el botón se deshabilite.
    if (sending.current) return;
    sending.current = true;
    setError(null);
    setIsSending(true);
    try {
      const { data } = await tenantActivationsApi.accept({ token });
      setOutcome({ activated: data.subdomain });
    } catch (err: unknown) {
      const failure = linkFailure(err);
      if (failure === "dead") {
        setOutcome(mapBackendError(err).code === LINK_USED ? "used" : "dead");
      } else {
        setError(confirmFailureMessage(failure, authFunnelCopy.rateLimit));
      }
    } finally {
      sending.current = false;
      setIsSending(false);
    }
  };

  if (outcome && typeof outcome === "object") {
    return (
      <AuthFunnelStatusBlock
        variant="done"
        title={copy.success.title}
        focusTitle
        company={{ label: copy.success.company, value: outcome.activated }}
        description={copy.success.body}
        {...nextSteps(outcome.activated)}
      />
    );
  }

  if (outcome === "used" || check.code === LINK_USED) {
    return (
      <AuthFunnelStatusBlock
        variant="done"
        screen="activate-used"
        title={copy.used.title}
        focusTitle
        description={copy.used.body}
        {...nextSteps()}
      />
    );
  }

  if (outcome === "dead" || check.failure === "dead") {
    return (
      <AuthFunnelStatusBlock
        variant="dead"
        title={linkCopy.deadTitle}
        focusTitle
        description={copy.dead.body}
        action={
          <Button asChild className="auth-sign-button">
            <a href={authFunnelCopy.helpHref}>{linkCopy.contactSupport}</a>
          </Button>
        }
        links={
          <p>
            {copy.dead.loginPrompt}{" "}
            <Link to="/login" className="auth-sign-link">
              {linkCopy.login}
            </Link>
          </p>
        }
      />
    );
  }

  if (check.failure) {
    return (
      <AuthFunnelLinkUnavailable
        check={check}
        rateLimit={authFunnelCopy.rateLimit}
      />
    );
  }

  if (!check.data) {
    return (
      <AuthFunnelStatusBlock
        variant="loading"
        loadingLabel={linkCopy.loading}
        loadingFor="activate"
      />
    );
  }

  // Los asteriscos quedan altos y parecen error.
  const email = check.data.emailMasked.replaceAll("*", "•");

  return (
    <AuthFunnelStatusBlock
      variant="neutral"
      screen="activate"
      title={copy.title}
      name={check.data.companyName.trim() || copy.companyFallback}
      focusTitle
      description={
        <>
          {copy.bodyBeforeEmail}{" "}
          <span
            aria-hidden
            className={cn(emailFitsOnOneLine(email) && "auth-sign-nowrap")}
          >
            {email}
          </span>
          <span className="sr-only">{copy.emailForReader}</span>{" "}
          {copy.bodyAfterEmail}
        </>
      }
      details={
        <p>
          <b>{copy.noPassword}</b>
        </p>
      }
      action={
        <AuthFunnelConfirm
          error={error}
          isSending={isSending}
          label={copy.activate}
          sendingLabel={copy.activating}
          onConfirm={() => void activate()}
        />
      }
    />
  );
}
