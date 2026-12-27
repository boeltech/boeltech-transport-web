import { useEffect, useRef } from "react";
import {
  isTurnstileConfigured,
  type TurnstileStatus,
  type TurnstileWidgetHandle,
} from "./TurnstileWidget";

/** Espera máxima sin respuesta de Cloudflare. */
export const TURNSTILE_WAIT_MS = 8000;

/** `failed`: no cargó. `interactive`: falta que la persona complete algo. */
export type TurnstileProblem = "failed" | "interactive";

/** Sin `problem`, `token` es `null` solo si Turnstile no está configurado. */
export type TurnstileResult =
  | { token: string | null; problem?: undefined }
  | { token?: undefined; problem: TurnstileProblem };

type Waiter = {
  finish: (result: TurnstileResult) => void;
  /** Con `true`, no corta mientras la persona resuelve la verificación. */
  waitForPerson: boolean;
};

/**
 * Pide el token al enviar: espera a Cloudflare, dice por qué no llegó y, si la
 * vez anterior falló, vuelve a intentarlo. `widgetProps` van en
 * `TurnstileWidget`.
 */
export function useTurnstileToken() {
  const widgetRef = useRef<TurnstileWidgetHandle>(null);
  const token = useRef<string | null>(null);
  const status = useRef<TurnstileStatus>("loading");
  const waiter = useRef<Waiter | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  /** Entrega el token pendiente. Es de un solo uso: no se guarda. */
  const settle = (result: TurnstileResult) => {
    clearTimeout(timer.current);
    if (result.token) token.current = null;
    waiter.current?.finish(result);
    waiter.current = null;
  };

  const startTimer = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      status.current = "failed";
      settle({ problem: "failed" });
    }, TURNSTILE_WAIT_MS);
  };

  const onToken = (next: string | null) => {
    token.current = next;
    if (next && waiter.current) settle({ token: next });
  };

  const onStatus = (next: TurnstileStatus) => {
    const previous = status.current;
    status.current = next;
    if (!waiter.current) return;
    if (next === "failed") {
      settle({ problem: "failed" });
    } else if (next === "interactive") {
      if (waiter.current.waitForPerson) clearTimeout(timer.current);
      else settle({ problem: "interactive" });
    } else if (previous === "interactive") {
      startTimer();
    }
  };

  const requestToken = ({ waitForPerson = false } = {}) =>
    new Promise<TurnstileResult>((finish) => {
      if (!isTurnstileConfigured()) {
        finish({ token: null });
        return;
      }
      waiter.current = { finish, waitForPerson };
      if (token.current) {
        settle({ token: token.current });
        return;
      }
      if (status.current === "interactive") {
        if (!waitForPerson) settle({ problem: "interactive" });
        return;
      }
      startTimer();
      if (status.current === "failed") widgetRef.current?.retry();
    });

  return {
    widgetProps: { ref: widgetRef, onToken, onStatus },
    requestToken,
    /** Tras un envío rechazado: el siguiente intento necesita otro token. */
    resetToken: () => widgetRef.current?.reset(),
  };
}
