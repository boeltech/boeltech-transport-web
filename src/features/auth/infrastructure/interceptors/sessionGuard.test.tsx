/**
 * Respuestas de la empresa A que llegan con la sesión de B (H-4, QR-T01). Usa el
 * `ApiClient` real para cubrir el orden de los interceptores; solo se controla
 * la red. «Queda pendiente» = no corrió ni `then` ni `catch`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  AxiosError,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from "axios";
import { apiClient } from "@shared/api";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import {
  SESSION_CHANGED_MESSAGE,
  SESSION_ENDED_MESSAGE,
} from "@shared/api/sessionEndedError";
import { mapBackendError } from "@shared/utils/errorMapper";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { createTestWrapper } from "@/test/renderWithProviders";
import { mockToast } from "@/test/mocks/toast";
import { useRegisterFinancePayment } from "@features/finance/application/hooks/useFinancePayments";
import {
  appendCobrosTodayEntry,
  buildCobrosFollowThrough,
  readCobrosTodayTray,
} from "@features/finance/presentation/utils/cobrosFollowThrough";
import { useUpdateCompanySettings } from "@features/settings/application/hooks/useCompanySettings";
import { settingsQueryKeys } from "@features/settings/domain";
import { platformTokenStorage } from "@features/platform/infrastructure/platformTokenStorage";
import { resetPlatformRefreshCoordinator } from "@features/platform/infrastructure/platformRefreshCoordinator";
import { setupAuthInterceptor } from "./authInterceptor";

vi.mock("@shared/hooks/useToast", async () =>
  (await import("@/test/mocks/toast")).toastHooksMock(),
);

const signIn = (company: string, person = "u1") =>
  localStorage.setItem(
    "erp_user",
    JSON.stringify({ id: person, role: "admin", tenant: { id: company } }),
  );
const signOut = () => localStorage.removeItem("erp_user");

type Reply = { status: number; data?: unknown };
type Sent = {
  url: string;
  /** De quién dice ser la petición. */
  identity: unknown;
  reply: (reply: Reply) => void;
  dropConnection: () => void;
};

/** Peticiones que salieron a la red, en orden. */
let sent: Sent[] = [];

const network: AxiosAdapter = (config: InternalAxiosRequestConfig) =>
  new Promise((resolve, reject) => {
    sent.push({
      url: config.url ?? "",
      identity: config.headers.get("X-Session-Identity"),
      reply: ({ status, data = {} }) => {
        const response = {
          status,
          data,
          statusText: "",
          headers: {},
          config,
        };
        if (status < 300) resolve(response);
        else
          reject(
            new AxiosError(String(status), "ERR", config, null, response),
          );
      },
      dropConnection: () =>
        reject(new AxiosError("Network Error", "ERR_NETWORK", config)),
    });
  });

/** El mismo texto por los tres caminos, sin tocar el resto del error. */
function expectFinal401(outcome: ReturnType<typeof track>, message: string) {
  expect(outcome.catch).toHaveBeenCalledTimes(1);
  const error = outcome.catch.mock.calls[0][0] as AxiosError;
  expect(error.message).toBe(message);
  expect(getErrorMessage(error)).toBe(message);
  expect(mapBackendError(error).message).toBe(message);
  expect(error.isAxiosError).toBe(true);
  expect(error.response?.status).toBe(401);
  return error;
}

const flush = () =>
  act(async () => {
    for (let i = 0; i < 3; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });

function track(promise: Promise<unknown>) {
  const outcome = { then: vi.fn(), catch: vi.fn() };
  promise.then(outcome.then, outcome.catch);
  return outcome;
}

function expectPending(outcome: ReturnType<typeof track>) {
  expect(outcome.then).not.toHaveBeenCalled();
  expect(outcome.catch).not.toHaveBeenCalled();
}

const sentTo = (url: string) => sent.filter((request) => request.url === url);

async function reply(index: number, answer: Reply) {
  sent[index].reply(answer);
  await flush();
}

const onUnauthorized = vi.fn();
const instance = apiClient.getAxiosInstance();
const realAdapter = instance.defaults.adapter;
let teardown: () => void;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  resetPlatformRefreshCoordinator();
  sent = [];
  instance.defaults.adapter = network;
  teardown = setupAuthInterceptor(instance, {
    onUnauthorized,
    onForbidden: vi.fn(),
  });
  signIn("A");
});

afterEach(() => {
  teardown();
  instance.defaults.adapter = realAdapter;
});

describe("respuesta de A con B guardado (P1)", () => {
  it.each([200, 409, 500, 402, 403])("%s: queda pendiente", async (status) => {
    const outcome = track(apiClient.post("/finance/payments", {}));
    await flush();
    signIn("B");
    await reply(0, { status });
    expectPending(outcome);
  });

  it("sin red: queda pendiente", async () => {
    const outcome = track(apiClient.post("/finance/payments", {}));
    await flush();
    signIn("B");
    sent[0].dropConnection();
    await flush();
    expectPending(outcome);
  });

  it("otra persona de la misma empresa también es otra sesión", async () => {
    const outcome = track(apiClient.get("/clients"));
    await flush();
    signIn("A", "u2");
    await reply(0, { status: 200 });
    expectPending(outcome);
  });
});

describe("renovación con cambio de sesión (P2, P3)", () => {
  it("un 401 de A con B guardado no renueva ni reenvía; el de B, sí", async () => {
    const fromA = track(apiClient.post("/finance/payments", {}));
    await flush();
    signIn("B");
    await reply(0, { status: 401 });
    expectPending(fromA);
    expect(sent).toHaveLength(1);
    expect(onUnauthorized).not.toHaveBeenCalled();

    const fromB = track(apiClient.get("/clients"));
    await flush();
    await reply(1, { status: 401 });
    expect(sent[2].url).toBe("/auth/refresh");
    await reply(2, { status: 200 });
    await reply(3, { status: 200, data: "clientes de B" });
    expect(fromB.then).toHaveBeenCalledWith("clientes de B");
  });

  /** Dos peticiones de A esperan la renovación cuando entra B. */
  async function signInDuringRenewal() {
    const first = track(apiClient.post("/finance/payments", {}));
    const queued = track(apiClient.post("/trips", {}));
    await flush();
    await reply(0, { status: 401 });
    await reply(1, { status: 401 });
    expect(sentTo("/auth/refresh")).toHaveLength(1);
    signIn("B");
    return { first, queued };
  }

  it("B entra durante la renovación de A (401): nada de A se reenvía y B sigue", async () => {
    const { first, queued } = await signInDuringRenewal();
    await reply(2, { status: 401 });

    expectPending(first);
    expectPending(queued);
    expect(sentTo("/finance/payments")).toHaveLength(1);
    expect(sentTo("/trips")).toHaveLength(1);
    expect(onUnauthorized).not.toHaveBeenCalled();

    // La renovación quedó libre: B puede renovar la suya.
    const fromB = track(apiClient.get("/clients"));
    await flush();
    await reply(3, { status: 401 });
    await reply(4, { status: 200 });
    await reply(5, { status: 200, data: "clientes de B" });
    expect(fromB.then).toHaveBeenCalledWith("clientes de B");
  });

  // Sus cookies ya son las de A: B vería y guardaría en la empresa equivocada.
  it("B entra durante la renovación de A (200): no se reenvía nada y se cierra la sesión", async () => {
    const { first, queued } = await signInDuringRenewal();
    const fromB = track(apiClient.post("/clients", {}));
    await flush();
    await reply(3, { status: 401 });
    await reply(2, { status: 200 });

    expectPending(first);
    expectPending(queued);
    expect(fromB.catch).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(4);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("un reenvío sin respuesta no detiene la siguiente renovación", async () => {
    track(apiClient.get("/slow"));
    await flush();
    await reply(0, { status: 401 });
    await reply(1, { status: 200 });
    expect(sentTo("/slow")).toHaveLength(2);

    const next = track(apiClient.get("/clients"));
    await flush();
    await reply(3, { status: 401 });
    await reply(4, { status: 200 });
    await reply(5, { status: 200, data: "ok" });
    expect(next.then).toHaveBeenCalledWith("ok");
  });

  it("un reenvío que contesta 409 llega como 409 y la sesión sigue", async () => {
    const outcome = track(apiClient.post("/finance/payments", {}));
    await flush();
    await reply(0, { status: 401 });
    await reply(1, { status: 200 });
    await reply(2, { status: 409, data: { error: "Repetido", code: "DUP" } });
    expect(outcome.catch).toHaveBeenCalledWith(
      expect.objectContaining({ status: 409, code: "DUP" }),
    );
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("de quién es la sesión, en cada escritura (R-1)", () => {
  it.each(["post", "put", "patch", "delete"] as const)(
    "%s la lleva, también al reenviarse",
    async (method) => {
      const outcome = track(apiClient[method]("/clients/1"));
      await flush();
      await reply(0, { status: 401 });
      await reply(1, { status: 200 });
      await reply(2, { status: 200, data: "ok" });
      expect(outcome.then).toHaveBeenCalledWith("ok");
      expect(sentTo("/clients/1").map(({ identity }) => identity)).toEqual([
        "A:u1",
        "A:u1",
      ]);
      expect(onUnauthorized).not.toHaveBeenCalled();
    },
  );

  it("una subida la lleva; una lectura o una descarga, no", async () => {
    track(apiClient.uploadFile("/documents", new File(["x"], "x.pdf")));
    track(apiClient.get("/clients"));
    track(instance.head("/clients"));
    track(instance.get("/invoices/1/pdf", { responseType: "blob" }));
    await flush();
    expect(sent.map(({ identity }) => Boolean(identity))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it.each([
    "/platform/tenants",
    "/auth/login",
    "/auth/logout",
    "/auth/refresh",
    "/public/sales-contact",
    "/invitations/accept",
    "/tenant-activations/accept",
  ])("%s no la lleva", async (url) => {
    track(apiClient.post(url, {}));
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].identity).toBeFalsy();
  });

  it("sin sesión no la lleva", async () => {
    signOut();
    track(apiClient.post("/clients", {}));
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].identity).toBeFalsy();
  });

  it("si la api la rechaza dos veces, falla y cierra la sesión una vez", async () => {
    const mismatch = {
      status: 401,
      data: { error: "x", code: "SESSION_IDENTITY_MISMATCH" },
    };
    const outcome = track(apiClient.post("/clients", {}));
    await flush();
    await reply(0, mismatch);
    await reply(1, { status: 200 });
    await reply(2, mismatch);
    const error = expectFinal401(outcome, SESSION_CHANGED_MESSAGE);
    expect(error.response?.data).toEqual(mismatch.data);
    expect(sentTo("/clients")).toHaveLength(2);
    expect(sent).toHaveLength(3);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});

describe("pantallas (P4)", () => {
  // Con `gcTime: 0` la caché sembrada se borraría sola.
  const setup = () =>
    createTestWrapper({
      queryClient: createTestQueryClient({
        defaultOptions: { queries: { gcTime: Infinity } },
      }),
      withRouter: false,
    });

  it("el cobro de A no entra en «Cobros de hoy» de B", async () => {
    const { Wrapper } = setup();
    const onSuccess = vi.fn(
      (...[data, variables]: Parameters<
        NonNullable<
          NonNullable<
            Parameters<typeof useRegisterFinancePayment>[0]
          >["onSuccess"]
        >
      >) => {
        appendCobrosTodayEntry(
          readCobrosTodayTray(),
          buildCobrosFollowThrough(data, variables, []),
        );
      },
    );
    const { result, unmount } = renderHook(
      () => useRegisterFinancePayment({ onSuccess }),
      { wrapper: Wrapper },
    );
    act(() =>
      result.current.mutate({
        receiverRfc: "XAXX010101000",
        amount: 100,
        paymentDate: "2026-12-27",
        paymentForm: "03",
        allocations: [],
      }),
    );
    await flush();
    signIn("B");
    unmount();
    await reply(0, { status: 201, data: { data: { id: "pago-a" } } });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(sessionStorage).toHaveLength(0);
  });

  it.each([200, 409, 500])(
    "guardar la empresa A (%s) no cambia ni avisa en la de B",
    async (status) => {
      const { Wrapper, queryClient } = setup();
      const { result, unmount } = renderHook(() => useUpdateCompanySettings(), {
        wrapper: Wrapper,
      });
      act(() => result.current.mutate({ legalName: "Empresa A" }));
      await flush();
      signIn("B");
      unmount();
      queryClient.setQueryData(settingsQueryKeys.company(), "datos de B");
      await reply(0, {
        status,
        data: { data: { tenant_id: "A", legal_name: "Empresa A" } },
      });
      // Sin la guarda, la lectura del domicilio también contesta.
      if (sent[1]) await reply(1, { status: 500 });
      expect(queryClient.getQueryData(settingsQueryKeys.company())).toBe(
        "datos de B",
      );
      expect(mockToast.toast).not.toHaveBeenCalled();
    },
  );
});

describe("lo que no cambia", () => {
  it("misma persona: renueva una vez y reenvía todo", async () => {
    const first = track(apiClient.get("/clients"));
    const queued = track(apiClient.get("/trips"));
    await flush();
    await reply(0, { status: 401 });
    signIn("A"); // volvió a entrar
    await reply(1, { status: 401 });
    await reply(2, { status: 200 });
    expect(sentTo("/auth/refresh")).toHaveLength(1);
    sentTo("/clients")[1].reply({ status: 200, data: "clientes" });
    sentTo("/trips")[1].reply({ status: 200, data: "viajes" });
    await flush();
    expect(first.then).toHaveBeenCalledWith("clientes");
    expect(queued.then).toHaveBeenCalledWith("viajes");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("misma persona: si la renovación falla, se cierra la sesión", async () => {
    const first = track(apiClient.get("/clients"));
    const queued = track(apiClient.get("/trips"));
    await flush();
    await reply(0, { status: 401 });
    await reply(1, { status: 401 });
    await reply(2, { status: 401 });
    expect(first.catch).toHaveBeenCalled();
    expect(queued.catch).toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalled();
  });

  it.each(["401", "sin red"])(
    "si la renovación falla (%s), cada petición recibe su propio 401",
    async (failure) => {
      const expired = {
        status: 401,
        data: { error: "Token expirado", code: "TOKEN_EXPIRED" },
      };
      const first = track(apiClient.get("/clients"));
      const queued = track(apiClient.get("/trips"));
      await flush();
      await reply(0, expired);
      await reply(1, expired);
      if (failure === "401") await reply(2, { status: 401 });
      else {
        sent[2].dropConnection();
        await flush();
      }
      expect(expectFinal401(first, SESSION_ENDED_MESSAGE).config?.url).toBe(
        "/clients",
      );
      expect(expectFinal401(queued, SESSION_ENDED_MESSAGE).config?.url).toBe(
        "/trips",
      );
      expect(sentTo("/auth/refresh")).toHaveLength(1);
      expect(sent).toHaveLength(3);
      expect(onUnauthorized).toHaveBeenCalled();
    },
  );

  it("de A a sin sesión, la respuesta llega", async () => {
    const outcome = track(apiClient.get("/clients"));
    await flush();
    signOut();
    await reply(0, { status: 200, data: "clientes" });
    expect(outcome.then).toHaveBeenCalledWith("clientes");
  });

  it("de sin sesión a B, la respuesta llega", async () => {
    signOut();
    const outcome = track(apiClient.get("/clients"));
    await flush();
    signIn("B");
    await reply(0, { status: 200, data: "clientes" });
    expect(outcome.then).toHaveBeenCalledWith("clientes");
  });

  it.each([
    "/auth/login",
    "/auth/logout",
    "/auth/mfa/verify",
    "/onboarding/register",
    "/public/sales-contact",
    "/invitations/verify",
    "/invitations/accept",
    "/tenant-activations/verify",
    "/tenant-activations/accept",
  ])("%s: su página sigue a la vista y recibe la respuesta", async (url) => {
    const done = track(apiClient.post(url, {}));
    const failed = track(apiClient.post(url, {}));
    await flush();
    signIn("B");
    await reply(0, { status: 200, data: "ok" });
    await reply(1, { status: 409, data: { error: "x", code: "X" } });
    expect(done.then).toHaveBeenCalledWith("ok");
    expect(failed.catch).toHaveBeenCalledWith(
      expect.objectContaining({ status: 409 }),
    );
  });

  it("la consola renueva y reenvía aunque cambie la empresa", async () => {
    platformTokenStorage.setToken("vencido");
    platformTokenStorage.setRefreshToken("renovar");
    const outcome = track(
      apiClient.get("/platform/tenants", { authScope: "platform" }),
    );
    await flush();
    signIn("B");
    await reply(0, { status: 401 });
    expect(sent[1].url).toBe("/platform/auth/refresh");
    await reply(1, {
      status: 200,
      data: { data: { access_token: "nuevo", refresh_token: "otro" } },
    });
    await reply(2, { status: 200, data: "empresas" });
    expect(outcome.then).toHaveBeenCalledWith("empresas");
    expect(platformTokenStorage.getToken()).toBe("nuevo");
  });

  it("subida y descarga de la misma persona terminan igual", async () => {
    const upload = track(
      apiClient.uploadFile("/documents", new File(["x"], "x.pdf")),
    );
    await flush();
    await reply(0, { status: 201, data: "subido" });
    expect(upload.then).toHaveBeenCalledWith("subido");

    const blob = track(
      instance.get("/invoices/1/pdf", { responseType: "blob" }),
    );
    await flush();
    await reply(1, { status: 200, data: new Blob(["pdf"]) });
    expect(blob.then).toHaveBeenCalled();
  });
});
