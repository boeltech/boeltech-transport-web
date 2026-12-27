import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import { useLinkToken } from "@shared/hooks/useLinkToken";
import { Button } from "@shared/ui/button";
import { tokenStorage } from "@features/auth/infrastructure";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { useVerifyEmail } from "./useVerifyEmail";
import { verifyEmailCopy as copy } from "./verifyEmailCopy";

const VerifyEmailPage = () => {
  const token = useLinkToken();
  const { isMissingToken, isLoading, isSuccess, isError, errorMessage } =
    useVerifyEmail(token);

  if (isSuccess) {
    const hasLocalSession = tokenStorage.hasSession();
    return (
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check strokeWidth={2.5} aria-hidden />}
        title={copy.success.title}
        description={copy.success.body}
      >
        <div className="auth-funnel-form w-full">
          <div className="flex flex-col gap-3">
            <Button asChild size="lg" className="auth-funnel-cta">
              <Link to="/login">{copy.success.goLogin}</Link>
            </Button>
            {hasLocalSession ? (
              <Button
                asChild
                variant="outline"
                size="lg"
                className="auth-funnel-cta"
              >
                <Link to="/dashboard">{copy.success.goDashboard}</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  if ((isError || isMissingToken) && !isLoading) {
    return (
      <AuthFunnelStatusBlock
        variant="error"
        title={copy.error.title}
        description={errorMessage || copy.error.fallback}
      >
        <div className="auth-funnel-form w-full">
          <Button
            asChild
            variant="outline"
            size="lg"
            className="auth-funnel-cta"
          >
            <Link to="/login">{copy.error.goLogin}</Link>
          </Button>
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  return (
    <AuthFunnelStatusBlock variant="loading" loadingLabel={copy.loading} />
  );
};

export default VerifyEmailPage;
