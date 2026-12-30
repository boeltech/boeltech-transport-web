/** Pantallas comunes de los enlaces por correo que no se pudieron revisar. */
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Button } from "@shared/ui/button";
import { AuthFunnelStatusBlock } from "./AuthFunnelStatusBlock";
import { linkCopy as copy } from "./linkCopy";
import type { LinkCheck } from "./useLinkCheck";

/** La dirección llegó sin el token. */
export function AuthFunnelLinkIncomplete() {
  return (
    <AuthFunnelStatusBlock
      variant="dead"
      title={copy.incomplete.title}
      description={copy.incomplete.body}
      action={
        <Button asChild className="auth-sign-button">
          <Link to="/login">{copy.backToLogin}</Link>
        </Button>
      }
    />
  );
}

/** Sin red, límite o falla del servidor: el enlace puede seguir sirviendo. */
export function AuthFunnelLinkUnavailable({
  check,
  rateLimit = copy.rateLimit,
}: {
  check: LinkCheck;
  rateLimit?: string;
}) {
  const retryRef = useRef<HTMLButtonElement>(null);
  const { retryFailed } = check;

  // Deshabilitado mientras revisa, pierde el foco.
  useEffect(() => {
    if (retryFailed) retryRef.current?.focus();
  }, [retryFailed]);

  return (
    <AuthFunnelStatusBlock
      variant="unavailable"
      title={copy.unavailable.title}
      focusTitle
      description={
        check.failure === "limit" ? rateLimit : copy.unavailable.body
      }
      action={
        <>
          <Button
            ref={retryRef}
            className="auth-sign-button"
            isLoading={check.isRetrying}
            onClick={check.retry}
          >
            {copy.unavailable.retry}
          </Button>
          <p className="sr-only" aria-live="polite">
            {retryFailed ? copy.unavailable.stillFailing : null}
          </p>
        </>
      }
      links={
        <Link to="/login" className="auth-sign-link">
          {copy.backToLogin}
        </Link>
      }
    />
  );
}
