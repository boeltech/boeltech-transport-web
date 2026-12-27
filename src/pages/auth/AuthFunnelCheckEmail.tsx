/**
 * «Revisa tu correo», después de recuperar contraseña y de encontrar empresa.
 * Es igual exista o no la cuenta: no usa tono de éxito ni lo confirma (LA7).
 */
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@shared/ui/button";
import { authFunnelCopy } from "./authFunnelCopy";
import { AuthFunnelResendLink } from "./AuthFunnelResendLink";
import { AuthFunnelStatusBlock } from "./AuthFunnelStatusBlock";

type AuthFunnelCheckEmailProps = {
  email: string;
  copy: {
    title: string;
    bodyBeforeEmail: string;
    spam: string;
    resend: string;
    resending: string;
    resent: string;
  };
  /** Resto de la frase, después del correo. */
  children: ReactNode;
  backToLogin: string;
  /** Solo en desarrollo. */
  devHint?: string;
  rateLimit?: string;
  onResend: (captchaToken: string | null) => Promise<unknown>;
  /** Vuelve al formulario con lo escrito. No envía nada. */
  onCorrect: () => void;
};

export function AuthFunnelCheckEmail({
  email,
  copy,
  children,
  backToLogin,
  devHint,
  rateLimit,
  onResend,
  onCorrect,
}: AuthFunnelCheckEmailProps) {
  return (
    <AuthFunnelStatusBlock
      variant="neutral"
      screen="check-email"
      title={copy.title}
      focusTitle
      email={email}
      board={
        <p role="status">
          {copy.bodyBeforeEmail}{" "}
          <b className="auth-sign-email">
            {/* Si no cabe, se parte antes de la arroba. */}
            {email.split(/(?=@)/).map((part, index) => (
              <Fragment key={part}>
                {index > 0 ? <wbr /> : null}
                {part}
              </Fragment>
            ))}
          </b>{" "}
          <span className="auth-sign-phrase-rest">{children}</span>
        </p>
      }
      description={copy.spam}
      details={devHint ? <p>{devHint}</p> : null}
      action={
        <Button asChild className="auth-sign-button">
          <Link to="/login">{backToLogin}</Link>
        </Button>
      }
      links={
        <>
          <AuthFunnelResendLink
            onSend={onResend}
            copy={copy}
            rateLimit={rateLimit}
          />
          <p>
            {authFunnelCopy.wrongEmail}{" "}
            <button
              type="button"
              className="auth-sign-link"
              onClick={onCorrect}
            >
              {authFunnelCopy.correctEmail}
            </button>
          </p>
        </>
      }
    />
  );
}
