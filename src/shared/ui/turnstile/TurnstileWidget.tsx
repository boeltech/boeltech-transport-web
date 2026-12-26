/* eslint-disable react-refresh/only-export-components -- widget + helper */
import { useEffect, useImperativeHandle, useRef, forwardRef } from "react";
import config from "@shared/config/env";

/** `interaction-only`: el recuadro solo aparece si Cloudflare pide una acción. */
type TurnstileAppearance = "always" | "interaction-only";

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
          appearance?: TurnstileAppearance;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const SCRIPT_ID = "cf-turnstile-script";
const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export type TurnstileWidgetHandle = {
  /** Invalida el token actual y pide uno nuevo (tokens Turnstile = un solo uso). */
  reset: () => void;
};

/**
 * Cloudflare Turnstile widget. Si no hay `VITE_TURNSTILE_SITE_KEY`, no renderiza
 * (API fail-open en development).
 */
export const TurnstileWidget = forwardRef<
  TurnstileWidgetHandle,
  {
    onToken: (token: string | null) => void;
    className?: string;
    appearance?: TurnstileAppearance;
    /** Por omisión, el tema de la página. */
    theme?: "light" | "dark";
  }
>(function TurnstileWidget(
  { onToken, className, appearance = "always", theme },
  ref,
) {
  const siteKey = config.turnstile.siteKey;
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current(null);
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    },
  }));

  useEffect(() => {
    if (!siteKey) {
      onTokenRef.current(null);
      return;
    }

    let cancelled = false;

    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token) => onTokenRef.current(token),
        "expired-callback": () => onTokenRef.current(null),
        "error-callback": () => onTokenRef.current(null),
        // El tema de la página, no el del sistema: el acceso abre en claro.
        theme:
          theme ??
          (document.documentElement.classList.contains("dark")
            ? "dark"
            : "light"),
        appearance,
      });
    };

    const existing = document.getElementById(SCRIPT_ID);
    if (window.turnstile) {
      renderWidget();
    } else if (existing) {
      existing.addEventListener("load", renderWidget);
    } else {
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = renderWidget;
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, appearance, theme]);

  if (!siteKey) return null;

  return <div ref={containerRef} className={className} />;
});

export function isTurnstileConfigured(): boolean {
  return Boolean(config.turnstile.siteKey);
}
