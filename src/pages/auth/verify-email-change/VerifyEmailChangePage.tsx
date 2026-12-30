import { Link } from "react-router-dom";

import { useLinkToken } from "@shared/hooks/useLinkToken";
import { Button } from "@shared/ui/button";
import { AuthFunnelConfirm } from "../AuthFunnelConfirm";
import { AuthFunnelLinkIncomplete } from "../AuthFunnelLinkProblem";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { confirmFailureMessage, linkCopy } from "../linkCopy";
import { useConfirmEmailChange } from "./useConfirmEmailChange";
import { verifyEmailChangeCopy as copy } from "./verifyEmailChangeCopy";

const VerifyEmailChangePage = () => {
  const token = useLinkToken({ hide: true });
  // Otro enlace en la misma pestaña empieza de cero.
  return token ? (
    <VerifyEmailChangeContent key={token} token={token} />
  ) : (
    <AuthFunnelLinkIncomplete />
  );
};

const VerifyEmailChangeContent = ({ token }: { token: string }) => {
  const { confirm, isSending, newEmail, failure, isEmailTaken, attempt } =
    useConfirmEmailChange(token);

  if (newEmail) {
    return (
      <AuthFunnelStatusBlock
        variant="done"
        title={copy.success.title}
        focusTitle
        newEmail={{ label: copy.success.label, value: newEmail }}
        description={copy.success.body}
        action={
          <Button asChild className="auth-sign-button">
            {/* El correo llega escrito, sin pasar por la dirección. */}
            <Link to="/login" state={{ inviteEmail: newEmail }}>
              {linkCopy.login}
            </Link>
          </Button>
        }
      />
    );
  }

  if (isEmailTaken) {
    return (
      <AuthFunnelStatusBlock
        variant="neutral"
        screen="email-taken"
        title={copy.taken.title}
        focusTitle
        description={copy.taken.body}
        action={
          <Button asChild className="auth-sign-button">
            <Link to="/account">{linkCopy.goAccount}</Link>
          </Button>
        }
        links={
          <Link to="/login" className="auth-sign-link">
            {linkCopy.backToLogin}
          </Link>
        }
      />
    );
  }

  if (failure === "dead") {
    return (
      <AuthFunnelStatusBlock
        variant="dead"
        title={linkCopy.deadTitle}
        focusTitle
        description={copy.dead}
        action={
          <Button asChild className="auth-sign-button">
            <Link to="/login">{linkCopy.login}</Link>
          </Button>
        }
        links={
          <Link to="/account" className="auth-sign-link">
            {linkCopy.goAccount}
          </Link>
        }
      />
    );
  }

  return (
    <AuthFunnelStatusBlock
      variant="neutral"
      screen="change-email"
      title={copy.pending.title}
      plate={copy.pending.warning}
      description={copy.pending.body}
      action={
        <AuthFunnelConfirm
          error={
            failure
              ? { message: confirmFailureMessage(failure), attempt }
              : null
          }
          isSending={isSending}
          label={copy.pending.confirm}
          sendingLabel={copy.pending.confirming}
          onConfirm={confirm}
        />
      }
    />
  );
};

export default VerifyEmailChangePage;
