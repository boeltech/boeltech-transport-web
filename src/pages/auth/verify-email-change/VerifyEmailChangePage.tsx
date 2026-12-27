import { Link } from "react-router-dom";

import { useLinkToken } from "@shared/hooks/useLinkToken";
import { Button } from "@shared/ui/button";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { useConfirmEmailChange } from "./useConfirmEmailChange";
import { verifyEmailChangeCopy as copy } from "./verifyEmailChangeCopy";

const VerifyEmailChangePage = () => {
  const token = useLinkToken();
  const {
    isMissingToken,
    isLoading,
    isSuccess,
    isError,
    isDeadLink,
    errorMessage,
  } = useConfirmEmailChange(token);

  if (isSuccess) {
    return (
      <AuthFunnelStatusBlock
        variant="done"
        title={copy.success.title}
        description={copy.success.body}
        action={
          <Button asChild className="auth-sign-button">
            <Link to="/login">{copy.success.goLogin}</Link>
          </Button>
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
          <>
            <Button asChild className="auth-sign-button">
              <Link to="/account">{copy.error.requestAnother}</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="auth-sign-button auth-sign-button-outline"
            >
              <Link to="/login">{copy.error.goLogin}</Link>
            </Button>
          </>
        }
      />
    );
  }

  return (
    <AuthFunnelStatusBlock variant="loading" loadingLabel={copy.loading} />
  );
};

export default VerifyEmailChangePage;
