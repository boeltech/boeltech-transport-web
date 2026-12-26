/**
 * «Enviar de nuevo»: la verificación es de un solo uso, así que al pedir otro
 * correo se muestra de nuevo y el envío sale cuando se completa.
 */
import { useRef, useState } from "react";
import { AlertWithIcon } from "@shared/ui/alert";
import { isTurnstileConfigured, TurnstileWidget } from "@shared/ui/turnstile";
import { mapBackendError } from "@shared/utils/errorMapper";

type AuthFunnelResendLinkProps = {
  onSend: (captchaToken: string | null) => Promise<unknown>;
  copy: { resend: string; resending: string; resent: string };
};

export function AuthFunnelResendLink({
  onSend,
  copy,
}: AuthFunnelResendLinkProps) {
  const [state, setState] = useState<"idle" | "verifying" | "sending" | "sent">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  /** Un solo envío por clic, aunque la verificación responda dos veces. */
  const inFlight = useRef(false);

  const send = async (captchaToken: string | null) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setState("sending");
    try {
      await onSend(captchaToken);
      setState("sent");
    } catch (err: unknown) {
      setError(mapBackendError(err).message);
      setState("idle");
    } finally {
      inFlight.current = false;
    }
  };

  const start = () => {
    setError(null);
    if (isTurnstileConfigured()) {
      setState("verifying");
      return;
    }
    void send(null);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {error ? (
        <AlertWithIcon variant="destructive">{error}</AlertWithIcon>
      ) : null}
      {state === "verifying" ? (
        <TurnstileWidget
          onToken={(token) => {
            if (token) void send(token);
          }}
          className="flex justify-center"
        />
      ) : null}
      <p
        className="text-muted-foreground text-center text-sm"
        aria-live="polite"
      >
        {state === "sent" ? copy.resent : null}
      </p>
      {state !== "sent" ? (
        <button
          type="button"
          className="text-primary focus-visible:ring-ring -mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default disabled:opacity-60"
          disabled={state !== "idle"}
          onClick={start}
        >
          {state === "idle" ? copy.resend : copy.resending}
        </button>
      ) : null}
    </div>
  );
}
