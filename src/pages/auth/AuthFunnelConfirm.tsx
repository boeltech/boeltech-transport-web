/** Botón que confirma un enlace por correo, con el aviso encima si falla. */
import { useEffect, useRef } from "react";
import { Button } from "@shared/ui/button";
import { AuthFunnelError, type AuthFunnelErrorState } from "./AuthFunnelError";

export function AuthFunnelConfirm({
  error,
  isSending,
  label,
  sendingLabel,
  onConfirm,
}: {
  error: AuthFunnelErrorState;
  isSending: boolean;
  label: string;
  sendingLabel: string;
  onConfirm: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const attempt = error?.attempt;

  // Deshabilitado mientras envía, pierde el foco.
  useEffect(() => {
    if (attempt) buttonRef.current?.focus();
  }, [attempt]);

  return (
    <>
      <AuthFunnelError error={error} plain className="auth-sign-alert" />
      <Button
        ref={buttonRef}
        className="auth-sign-button"
        isLoading={isSending}
        onClick={onConfirm}
      >
        {isSending ? sendingLabel : label}
      </Button>
    </>
  );
}
