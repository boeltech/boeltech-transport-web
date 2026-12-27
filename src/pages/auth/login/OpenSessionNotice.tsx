/**
 * «Ya tienes una sesión abierta»: el enlace es de una empresa y la sesión, de
 * otra.
 */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AuthRepository, LogoutUseCase, tokenStorage } from "@features/auth";
import { clearTenantQueryCache } from "@features/auth/infrastructure/clearTenantQueryCache";
import { getStoredSessionIdentity } from "@features/auth/infrastructure/sessionIdentity";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { AuthFunnelStatusBlock } from "../AuthFunnelStatusBlock";
import { companyFitsOnOneLine } from "../rememberedCompany";
import { loginCopy } from "./loginCopy";
import type { OpenSession } from "./openSession";

const copy = loginCopy.openSession;

type OpenSessionNoticeProps = {
  session: OpenSession;
  onStay: () => void;
  /** Ya no está abierta la sesión que se muestra. */
  onContinue: () => void;
};

export function OpenSessionNotice({
  session,
  onStay,
  onContinue,
}: OpenSessionNoticeProps) {
  const queryClient = useQueryClient();
  const [isClosing, setIsClosing] = useState(false);
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  /** Otra pestaña pudo cerrar esta sesión o abrir otra. */
  const isStillOpen = () => getStoredSessionIdentity() === session.identity;

  const closeAndContinue = async () => {
    if (isStillOpen()) {
      setIsClosing(true);
      await new LogoutUseCase(new AuthRepository(), tokenStorage).execute();
      // Si la persona salió de la página, ya no se la mueve.
      if (!isMounted.current) return;
      clearTenantQueryCache(queryClient);
      setIsClosing(false);
    }
    onContinue();
  };

  return (
    <AuthFunnelStatusBlock
      variant="neutral"
      screen="open-session"
      title={copy.title}
      focusTitle
      board={
        <p>
          {copy.bodyBeforeCurrent}
          <b>{session.currentName}</b>
          {copy.bodyBetween(session.currentName)}
          <b
            className={cn(
              companyFitsOnOneLine(session.target) && "auth-sign-nowrap",
            )}
          >
            {session.target}
          </b>
          {copy.bodyAfterTarget}
        </p>
      }
      description={<b>{copy.unsavedChanges}</b>}
      action={
        <>
          <Button
            className="auth-sign-button"
            isLoading={isClosing}
            onClick={() => void closeAndContinue()}
          >
            {isClosing ? copy.closing : copy.closeAndContinue}
          </Button>
          <Button
            variant="outline"
            className="auth-sign-button auth-sign-button-outline"
            disabled={isClosing}
            onClick={() => (isStillOpen() ? onStay() : onContinue())}
          >
            {copy.stay(session.currentName)}
          </Button>
        </>
      }
    />
  );
}
