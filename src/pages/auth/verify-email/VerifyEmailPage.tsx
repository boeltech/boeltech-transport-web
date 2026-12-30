import { Link } from "react-router-dom";

import { useLinkToken } from "@shared/hooks/useLinkToken";
import { Button } from "@shared/ui/button";
import { tokenStorage } from "@features/auth/infrastructure";
import {
  AuthFunnelLinkIncomplete,
  AuthFunnelLinkUnavailable,
} from "../AuthFunnelLinkProblem";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { linkCopy } from "../linkCopy";
import { useVerifyEmail } from "./useVerifyEmail";
import { verifyEmailCopy as copy } from "./verifyEmailCopy";

const VerifyEmailPage = () => {
  const token = useLinkToken({ hide: true });
  // Otro enlace en la misma pestaña empieza de cero.
  return token ? (
    <VerifyEmailContent key={token} token={token} />
  ) : (
    <AuthFunnelLinkIncomplete />
  );
};

const VerifyEmailContent = ({ token }: { token: string }) => {
  const check = useVerifyEmail(token);
  const hasSession = tokenStorage.hasSession();

  if (check.data) {
    return (
      <AuthFunnelStatusBlock
        variant="done"
        screen="verified"
        title={copy.success.title}
        focusTitle
        description={copy.success.body}
        action={
          <Button asChild className="auth-sign-button">
            {hasSession ? (
              <Link to="/dashboard">{copy.success.goDashboard}</Link>
            ) : (
              <Link to="/login">{linkCopy.login}</Link>
            )}
          </Button>
        }
      />
    );
  }

  if (check.failure === "dead") {
    return (
      <AuthFunnelStatusBlock
        variant="dead"
        title={linkCopy.deadTitle}
        focusTitle
        description={copy.dead}
        action={
          <Button asChild className="auth-sign-button">
            <Link to="/account">{linkCopy.goAccount}</Link>
          </Button>
        }
        links={
          hasSession ? null : (
            <Link to="/login" className="auth-sign-link">
              {linkCopy.backToLogin}
            </Link>
          )
        }
      />
    );
  }

  if (check.failure) return <AuthFunnelLinkUnavailable check={check} />;

  return (
    <AuthFunnelStatusBlock
      variant="loading"
      loadingLabel={linkCopy.loading}
      loadingFor="verified"
    />
  );
};

export default VerifyEmailPage;
