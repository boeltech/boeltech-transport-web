import { describe, expect, it } from "vitest";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";

import {
  SESSION_CHANGED_MESSAGE,
  SESSION_ENDED_MESSAGE,
  getSessionEndedMessage,
  markSessionEnded,
} from "./sessionEndedError";

const config = {} as InternalAxiosRequestConfig;

function httpError(status: number, data: unknown) {
  return new AxiosError("original", "ERR", config, null, {
    status,
    data,
    statusText: "",
    headers: {},
    config,
  });
}

describe("markSessionEnded", () => {
  it.each([
    ["TOKEN_EXPIRED", "Token expirado", SESSION_ENDED_MESSAGE],
    ["SESSION_IDENTITY_MISMATCH", "x", SESSION_CHANGED_MESSAGE],
    ["MFA_INVALID", "Código MFA inválido", "Código MFA inválido"],
    [
      "INVALID_CURRENT_PASSWORD",
      "La contraseña actual no es correcta",
      "La contraseña actual no es correcta",
    ],
  ])("%s: solo cambia el texto", (code, apiText, expected) => {
    const data = { error: apiText, code };
    const error = httpError(401, data);
    const { response } = error;

    expect(markSessionEnded(error)).toBe(error);
    expect(error.message).toBe(expected);
    expect(getSessionEndedMessage(error)).toBe(expected);
    expect(error).toMatchObject({ code: "ERR", isAxiosError: true });
    expect(error.response).toBe(response);
    expect(data).toEqual({ error: apiText, code });
  });

  it("401 sin cuerpo: sesión terminada", () => {
    expect(markSessionEnded(httpError(401, undefined)).message).toBe(
      SESSION_ENDED_MESSAGE,
    );
  });

  it.each([
    ["403", httpError(403, { error: "x", code: "FORBIDDEN" })],
    ["sin respuesta", new AxiosError("original", "ERR_NETWORK", config)],
  ])("%s: no hace nada", (_, error) => {
    markSessionEnded(error);
    expect(error.message).toBe("original");
    expect(getSessionEndedMessage(error)).toBeUndefined();
  });
});
