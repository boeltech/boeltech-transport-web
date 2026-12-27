import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import { useLinkToken } from "@shared/hooks/useLinkToken";
import { Button } from "@shared/ui/button";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { useConfirmEmailChange } from "./useConfirmEmailChange";
import { verifyEmailChangeCopy as copy } from "./verifyEmailChangeCopy";

const VerifyEmailChangePage = () => {
  const token = useLinkToken();
  const { isMissingToken, isLoading, isSuccess, isError, errorMessage } =
    useConfirmEmailChange(token);

  if (isSuccess) {
    return (
      <AuthFunnelStatusBlock
        variant="success"
        icon={<Check strokeWidth={2.5} aria-hidden />}
        title={copy.success.title}
        description={copy.success.body}
      >
        <div className="auth-funnel-form w-full">
          <Button asChild size="lg" className="auth-funnel-cta">
            <Link to="/login">{copy.success.goLogin}</Link>
          </Button>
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
          <div className="flex flex-col gap-3">
            <Button asChild size="lg" className="auth-funnel-cta">
              <Link to="/account">{copy.error.requestAnother}</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="auth-funnel-cta"
            >
              <Link to="/login">{copy.error.goLogin}</Link>
            </Button>
          </div>
        </div>
      </AuthFunnelStatusBlock>
    );
  }

  return (
    <AuthFunnelStatusBlock variant="loading" loadingLabel={copy.loading} />
  );
};

export default VerifyEmailChangePage;
