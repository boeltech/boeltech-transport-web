/**
 * Página pública `/activate-tenant`, con el token en el enlace.
 * Verify → accept (sin set-password) → CTA a `/login` con subdomain.
 * No escribe erp_platform_* ni emite sesión tenant (ADR-0073 / T5).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useLinkToken } from "@shared/hooks/useLinkToken";
import { Button } from "@shared/ui/button";
import { AuthFunnelDataBox } from "@pages/auth/AuthFunnelDataBox";
import { AuthFunnelError } from "@pages/auth/AuthFunnelError";
import { AuthFunnelStatusBlock } from "@pages/auth/AuthFunnelStatusBlock";
import { useAuthFunnelError } from "@pages/auth/useAuthFunnelError";
import { mapBackendError } from "@shared/utils/errorMapper";
import { formatDateTime } from "@shared/utils/dateUtils";
import { useVerifyTenantActivation } from "../../application/hooks/useVerifyTenantActivation";
import { tenantActivationsApi } from "../../infrastructure/tenantActivationsApi";
import { tenantActivationCopy as copy } from "../copy/tenantActivationCopy";

type PageState = "loading" | "valid" | "invalid" | "success";

export function ActivateTenantPage() {
  const token = useLinkToken();
  // Otro enlace en la misma pestaña empieza de cero.
  return <ActivateTenantContent key={token} token={token} />;
}

function ActivateTenantContent({ token }: { token: string | null }) {
  const {
    isLoading: isVerifying,
    isMissingToken,
    isValid,
    data: verifyData,
    isDeadLink,
    errorMessage: verifyErrorMessage,
  } = useVerifyTenantActivation(token);

  const [isSuccess, setIsSuccess] = useState(false);
  const [acceptedSubdomain, setAcceptedSubdomain] = useState<string | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useAuthFunnelError();

  const pageState: PageState = isSuccess
    ? "success"
    : isMissingToken || Boolean(verifyErrorMessage)
      ? "invalid"
      : isVerifying
        ? "loading"
        : isValid
          ? "valid"
          : "loading";

  const tokenError = verifyErrorMessage || "No se proporcionó un enlace válido";

  const handleAccept = async () => {
    if (!token) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await tenantActivationsApi.accept({ token });
      setAcceptedSubdomain(result.data.subdomain);
      setIsSuccess(true);
    } catch (err: unknown) {
      setError(mapBackendError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (pageState === "loading") {
    return (
      <AuthFunnelStatusBlock variant="loading" loadingLabel={copy.verifying} />
    );
  }

  if (pageState === "invalid") {
    return (
      <AuthFunnelStatusBlock
        variant={isDeadLink ? "dead" : "unavailable"}
        title={copy.invalidTitle}
        description={tokenError}
        action={
          <Button asChild className="auth-sign-button">
            <Link to="/login">{copy.invalidCta}</Link>
          </Button>
        }
      />
    );
  }

  if (pageState === "success") {
    const sub = acceptedSubdomain ?? verifyData?.subdomain ?? "";
    const loginSearch = sub ? `?subdomain=${encodeURIComponent(sub)}` : "";
    return (
      <AuthFunnelStatusBlock
        variant="done"
        title={copy.successTitle}
        focusTitle
        description={copy.successDescription(sub)}
        action={
          <Button asChild className="auth-sign-button">
            <Link to={{ pathname: "/login", search: loginSearch }}>
              {copy.successCta}
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <AuthFunnelStatusBlock
      variant="neutral"
      screen="activate"
      title={copy.validTitle}
      board={<p>{copy.validDescription}</p>}
      details={
        <>
          <div className="auth-sign-facts">
            <AuthFunnelDataBox
              label={copy.companyLabel}
              value={verifyData?.companyName ?? "—"}
            />
            <AuthFunnelDataBox
              label={copy.emailLabel}
              value={verifyData?.emailMasked ?? "—"}
            />
            <AuthFunnelDataBox
              label={copy.subdomainLabel}
              value={verifyData?.subdomain ?? "—"}
            />
            {verifyData?.expiresAt ? (
              <AuthFunnelDataBox
                label={copy.expiresLabel}
                value={formatDateTime(verifyData.expiresAt)}
              />
            ) : null}
          </div>
          <p>{copy.passwordHint}</p>
        </>
      }
      action={
        <>
          <AuthFunnelError
            error={error}
            title={copy.submitErrorTitle}
            plain
            className="auth-sign-alert"
          />
          <Button
            type="button"
            className="auth-sign-button"
            disabled={isSubmitting}
            isLoading={isSubmitting}
            onClick={() => void handleAccept()}
          >
            {isSubmitting ? copy.activating : copy.activate}
          </Button>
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
