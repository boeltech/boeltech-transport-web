/* eslint-disable react-refresh/only-export-components -- widget + helper */
import { useEffect, useImperativeHandle, useRef, forwardRef } from "react";
import config from "@shared/config/env";

/** `interaction-only`: el recuadro solo aparece si Cloudflare pide una acción. */
type TurnstileAppearance = "always" | "interaction-only";

/** `flexible` ocupa el ancho disponible, con 300 px como mínimo. */
type TurnstileSize = "normal" | "flexible";

/**
 * `loading`: llega el script. `ready`: Cloudflare trabaja o ya contestó.
 * `interactive`: pide una acción a la persona. `failed`: no cargó o avisó un
 * error.
 */
export type TurnstileStatus = "loading" | "ready" | "interactive" | "failed";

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
          "before-interactive-callback"?: () => void;
          "after-interactive-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
          appearance?: TurnstileAppearance;
          size?: TurnstileSize;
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
  /** Tras una falla: vuelve a cargar el script, o pide un token si ya cargó. */
  retry: () => void;
};

/**
 * Pide el script o espera al que ya viene en camino. Si falla se quita del
 * documento: una etiqueta fallida impediría cargarlo de nuevo.
 * Devuelve cómo dejar de escucharlo.
 */
function requestScript(onLoad: () => void, onFail: () => void): () => void {
  let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = SCRIPT_SRC;
    script.async = true;
    document.head.appendChild(script);
  }
  const tag = script;

  const fail = () => {
    tag.remove();
    onFail();
  };
  // Un bloqueador puede contestar con un script vacío.
  const load = () => (window.turnstile ? onLoad() : fail());

  tag.addEventListener("load", load);
  tag.addEventListener("error", fail);
  return () => {
    tag.removeEventListener("load", load);
    tag.removeEventListener("error", fail);
  };
}

/**
 * Cloudflare Turnstile widget. Si no hay `VITE_TURNSTILE_SITE_KEY`, no renderiza
 * (API fail-open en development).
 */
export const TurnstileWidget = forwardRef<
  TurnstileWidgetHandle,
  {
    onToken: (token: string | null) => void;
    onStatus?: (status: TurnstileStatus) => void;
    className?: string;
    appearance?: TurnstileAppearance;
    /** Por omisión, el tema de la página. */
    theme?: "light" | "dark";
    size?: TurnstileSize;
  }
>(function TurnstileWidget(
  {
    onToken,
    onStatus,
    className,
    appearance = "always",
    theme,
    size = "normal",
  },
  ref,
) {
  const siteKey = config.turnstile.siteKey;
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const reloadScriptRef = useRef<(() => void) | null>(null);
  const onTokenRef = useRef(onToken);
  const onStatusRef = useRef(onStatus);

  useEffect(() => {
    onTokenRef.current = onToken;
    onStatusRef.current = onStatus;
  }, [onToken, onStatus]);

  useImperativeHandle(ref, () => {
    const reset = () => {
      onTokenRef.current(null);
      if (widgetIdRef.current && window.turnstile) {
        onStatusRef.current?.("ready");
        window.turnstile.reset(widgetIdRef.current);
      }
    };
    return {
      reset,
      retry: () => {
        if (widgetIdRef.current) reset();
        else reloadScriptRef.current?.();
      },
    };
  });

  useEffect(() => {
    if (!siteKey) {
      onTokenRef.current(null);
      return;
    }

    let cancelled = false;
    let stopListening = () => {};

    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token) => {
          onStatusRef.current?.("ready");
          onTokenRef.current(token);
        },
        "expired-callback": () => onTokenRef.current(null),
        "error-callback": () => {
          onTokenRef.current(null);
          onStatusRef.current?.("failed");
        },
        "before-interactive-callback": () =>
          onStatusRef.current?.("interactive"),
        "after-interactive-callback": () => onStatusRef.current?.("ready"),
        // El tema de la página, no el del sistema: el acceso abre en claro.
        theme:
          theme ??
          (document.documentElement.classList.contains("dark")
            ? "dark"
            : "light"),
        appearance,
        size,
      });
      onStatusRef.current?.("ready");
    };

    const loadWidget = () => {
      onStatusRef.current?.("loading");
      if (window.turnstile) {
        renderWidget();
        return;
      }
      stopListening();
      stopListening = requestScript(renderWidget, () =>
        onStatusRef.current?.("failed"),
      );
    };

    reloadScriptRef.current = () => {
      // Puede haber una descarga colgada: se pide otra.
      document.getElementById(SCRIPT_ID)?.remove();
      loadWidget();
    };
    loadWidget();

    return () => {
      cancelled = true;
      reloadScriptRef.current = null;
      stopListening();
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, appearance, theme, size]);

  if (!siteKey) return null;

  return <div ref={containerRef} className={className} />;
});

export function isTurnstileConfigured(): boolean {
  return Boolean(config.turnstile.siteKey);
}
