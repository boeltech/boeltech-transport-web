/** Cloudflare simulado: el navegador de pruebas no descarga el script. */
import { act } from "@testing-library/react";
import { vi } from "vitest";

type RenderOptions = Parameters<
  NonNullable<typeof window.turnstile>["render"]
>[1];

export const turnstileScript = () =>
  document.getElementById("cf-turnstile-script");

export function removeFakeTurnstile() {
  delete window.turnstile;
  turnstileScript()?.remove();
}

/** El script falla al cargar, como con un bloqueador. */
export function failTurnstileScript() {
  act(() => {
    turnstileScript()!.dispatchEvent(new Event("error"));
  });
}

/** El script carga. Devuelve cómo contestar por Cloudflare. */
export function loadTurnstileScript() {
  let options: RenderOptions | undefined;
  const reset = vi.fn();
  window.turnstile = {
    render: (_el, next) => {
      options = next;
      return "widget-1";
    },
    reset,
    remove: vi.fn(),
  };
  act(() => {
    turnstileScript()!.dispatchEvent(new Event("load"));
  });
  return {
    reset,
    giveToken: (token: string) => act(() => options!.callback(token)),
    askPerson: () => act(() => options!["before-interactive-callback"]!()),
    fail: () => act(() => options!["error-callback"]!()),
  };
}
