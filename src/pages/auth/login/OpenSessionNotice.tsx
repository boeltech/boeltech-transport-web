/**
 * «Ya tienes una sesión abierta»: el enlace es de una empresa y la sesión, de
 * otra. Lámina `Web-Acceso-Sesion-Abierta`.
 */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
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
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    titleRef.current?.focus();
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
      variant="info"
      icon={<Building2 aria-hidden />}
      title={copy.title}
      titleRef={titleRef}
      description={
        <>
          <p>
            {copy.bodyBeforeCurrent}
            <b className="text-foreground font-semibold">
              {session.currentName}
            </b>
            {copy.bodyBetween(session.currentName)}
            <b
              className={cn(
                "text-foreground font-semibold",
                companyFitsOnOneLine(session.target) && "whitespace-nowrap",
              )}
            >
              {session.target}
            </b>
            {copy.bodyAfterTarget}
          </p>
          <p className="text-foreground mt-3">{copy.unsavedChanges}</p>
        </>
      }
    >
      <div className="auth-funnel-form w-full gap-3!">
        <Button
          size="lg"
          className="auth-funnel-cta"
          isLoading={isClosing}
          onClick={() => void closeAndContinue()}
        >
          {isClosing ? copy.closing : copy.closeAndContinue}
        </Button>
        <Button
          variant="outline"
          size="lg"
          // El nombre se muestra completo, en las líneas que ocupe.
          className="auth-funnel-cta h-auto! min-h-11 py-[9px] leading-5 text-balance wrap-anywhere whitespace-normal"
          disabled={isClosing}
          onClick={() => (isStillOpen() ? onStay() : onContinue())}
        >
          {copy.stay(session.currentName)}
        </Button>
      </div>
    </AuthFunnelStatusBlock>
  );
}
