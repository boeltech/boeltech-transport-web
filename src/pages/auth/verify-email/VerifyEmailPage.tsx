import { Link } from "react-router-dom";

import { useLinkToken } from "@shared/hooks/useLinkToken";
import { Button } from "@shared/ui/button";
import { tokenStorage } from "@features/auth/infrastructure";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { useVerifyEmail } from "./useVerifyEmail";
import { verifyEmailCopy as copy } from "./verifyEmailCopy";

const VerifyEmailPage = () => {
  const token = useLinkToken();
  const {
    isMissingToken,
    isLoading,
    isSuccess,
    isError,
    isDeadLink,
    errorMessage,
  } = useVerifyEmail(token);

  if (isSuccess) {
    const hasLocalSession = tokenStorage.hasSession();
    return (
      <AuthFunnelStatusBlock
        variant="done"
        title={copy.success.title}
        description={copy.success.body}
        action={
          <>
            <Button asChild className="auth-sign-button">
              <Link to="/login">{copy.success.goLogin}</Link>
            </Button>
            {hasLocalSession ? (
              <Button
                asChild
                variant="outline"
                className="auth-sign-button auth-sign-button-outline"
              >
                <Link to="/dashboard">{copy.success.goDashboard}</Link>
              </Button>
            ) : null}
          </>
        }
      />
    );
  }

  if ((isError || isMissingToken) && !isLoading) {
    return (
      <AuthFunnelStatusBlock
        variant={isDeadLink ? "dead" : "unavailable"}
        title={copy.error.title}
        description={errorMessage || copy.error.fallback}
        action={
          <Button asChild className="auth-sign-button">
            <Link to="/login">{copy.error.goLogin}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <AuthFunnelStatusBlock variant="loading" loadingLabel={copy.loading} />
  );
};

export default VerifyEmailPage;
