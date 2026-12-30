import { afterEach, describe, expect, it, vi } from "vitest";
import type { ErrorEvent, TransactionEvent } from "@sentry/core";
import {
  redactSecretsInText,
  scrubSentryEvent,
  scrubSentryTransaction,
  shouldCaptureApiStatus,
} from "./sentry-scrub";
import { initSentry, isSentryEnabled } from "./sentry";

describe("shouldCaptureApiStatus", () => {
  it("captures only 5xx responses", () => {
    expect(shouldCaptureApiStatus(500)).toBe(true);
    expect(shouldCaptureApiStatus(503)).toBe(true);
    expect(shouldCaptureApiStatus(422)).toBe(false);
    expect(shouldCaptureApiStatus(404)).toBe(false);
    expect(shouldCaptureApiStatus(undefined)).toBe(false);
  });
});

describe("scrubSentryEvent (web)", () => {
  it("filters authorization headers in breadcrumbs", () => {
    const event = {
      breadcrumbs: [
        {
          category: "xhr",
          data: {
            Authorization: "Bearer secret",
            url: "/api/v1/invoices",
          },
        },
      ],
    } as unknown as ErrorEvent;

    const scrubbed = scrubSentryEvent(event);
    expect(
      (scrubbed?.breadcrumbs?.[0]?.data as Record<string, string>)
        .Authorization,
    ).toBe("[Filtered]");
  });

  it("filters token query on request.url", () => {
    const event = {
      request: {
        url: "/activate-tenant?token=secret-activate-token",
      },
    } as unknown as ErrorEvent;

    const scrubbed = scrubSentryEvent(event);
    expect(scrubbed?.request?.url).toBe(
      "/activate-tenant?token=%5BFiltered%5D",
    );
    expect(JSON.stringify(scrubbed)).not.toContain("secret-activate-token");
  });

  it("filters Stripe client secrets on request.url", () => {
    const event = {
      request: {
        url: "/settings/subscription?payment_intent=pi_1&payment_intent_client_secret=pi_secret&setup_intent_client_secret=seti_secret",
      },
    } as unknown as ErrorEvent;

    const scrubbed = scrubSentryEvent(event);
    expect(scrubbed?.request?.url).toContain(
      "payment_intent_client_secret=%5BFiltered%5D",
    );
    expect(scrubbed?.request?.url).toContain(
      "setup_intent_client_secret=%5BFiltered%5D",
    );
    expect(JSON.stringify(scrubbed)).not.toContain("pi_secret");
    expect(JSON.stringify(scrubbed)).not.toContain("seti_secret");
  });

  it("filters token field in request data and breadcrumb url query", () => {
    const event = {
      request: {
        url: "/activate-tenant",
        data: { token: "body-secret" },
      },
      breadcrumbs: [
        {
          category: "navigation",
          data: {
            url: "/activate-tenant?token=crumb-secret",
          },
        },
      ],
    } as unknown as ErrorEvent;

    const scrubbed = scrubSentryEvent(event);
    expect(scrubbed?.request?.data).toEqual({ token: "[Filtered]" });
    expect(
      (scrubbed?.breadcrumbs?.[0]?.data as Record<string, string>).url,
    ).toBe("/activate-tenant?token=%5BFiltered%5D");
  });
});

describe("tokens en rutas y parámetros (T2)", () => {
  const SECRET = "X9-secreto";
  const places = [
    `/reset-password?token=${SECRET}`,
    `/invitations/verify/${SECRET}`,
    `/auth/verify-reset-token/${SECRET}`,
  ];

  const eventWith = (url: string) => ({
    message: `No route matches URL "${url}"`,
    exception: { values: [{ type: "Error", value: `Falló ${url}` }] },
    transaction: url,
    tags: { api_path: url, intentos: 2 },
    request: { url: `https://app.test${url}`, headers: { Referer: url } },
    breadcrumbs: [
      { category: "navigation", data: { from: url, to: url } },
      { category: "xhr", data: { url, method: "GET", status_code: 503 } },
      {
        category: "console",
        message: `GET ${url} 503`,
        data: { arguments: [`GET ${url}`, { url }] },
      },
    ],
    contexts: { trace: { trace_id: "a", span_id: "b", data: { url } } },
  });

  it.each(places)("no deja salir el token de %s en un error", (url) => {
    const scrubbed = scrubSentryEvent(eventWith(url) as unknown as ErrorEvent);
    const text = JSON.stringify(scrubbed);
    expect(text).not.toContain(SECRET);
    expect(text).toContain("503");
    expect(scrubbed?.tags?.intentos).toBe(2);
    expect(scrubbed?.tags?.api_path).toBe(url.replace(SECRET, "[Filtered]"));
  });

  it.each(places)("no deja salir el token de %s en una traza", (url) => {
    const scrubbed = scrubSentryTransaction({
      ...eventWith(url),
      type: "transaction",
      spans: [{ description: `GET ${url}`, data: { "http.url": url } }],
    } as unknown as TransactionEvent);
    expect(JSON.stringify(scrubbed)).not.toContain(SECRET);
    expect(scrubbed?.spans).toHaveLength(1);
  });

  it("oculta toda clave con password, token o secret", () => {
    const scrubbed = scrubSentryEvent({
      extra: {
        confirm_password: SECRET,
        currentPassword: SECRET,
        lista: [{ mfaChallengeToken: SECRET }],
        client_secret: SECRET,
        plan: "Pequeña",
      },
    } as unknown as ErrorEvent);
    expect(JSON.stringify(scrubbed)).not.toContain(SECRET);
    expect(scrubbed?.extra?.plan).toBe("Pequeña");
  });

  const TOKEN = "0a1B2c3d".repeat(8);

  it.each([
    [`/verify//${TOKEN}`, "/verify//[Filtered]"],
    [`/verif%79/${TOKEN}`, "/verif%79/[Filtered]"],
    [`?next=%2Fverify%2F${TOKEN}`, "?next=%2Fverify%[Filtered]"],
    ["/downloads/invoice-zip/abc", "/downloads/invoice-zip/[Filtered]"],
    ["?resetToken=abc&page=2", "?resetToken=[Filtered]&page=2"],
    ["/reset-password#token=abc", "/reset-password#token=[Filtered]"],
    ["Falló rosa@fletes.com.mx", "Falló [Filtered]"],
    ["?q=rosa%40fletes.mx&page=2", "?q=[Filtered]&page=2"],
  ])("limpia %s", (text, clean) => {
    expect(redactSecretsInText(text)).toBe(clean);
    const event = scrubSentryEvent({
      exception: { values: [{ value: text }] },
      breadcrumbs: [{ data: { url: text, to: text } }],
      request: { url: `https://app.test${text}` },
    } as unknown as ErrorEvent);
    expect(JSON.stringify(event)).not.toMatch(/0a1B2c3d|abc|rosa/);
  });

  it.each(["search", "q", "email", "rfc", "receiverRfc", "receiver_rfc"])(
    "oculta el valor de «%s» y conserva la clave",
    (key) => {
      // «Transportes O'Hara, S.A.», como sale de URLSearchParams.
      const url = `/finance/cobros?${key}=Transportes+O%27Hara%2C+S.A.&page=2`;
      expect(redactSecretsInText(`GET ${url} 503`)).toBe(
        `GET /finance/cobros?${key}=[Filtered]&page=2 503`,
      );
      const event = scrubSentryEvent({
        request: { url: `https://app.test${url}` },
        breadcrumbs: [{ data: { url, from: url, to: url } }],
      } as unknown as ErrorEvent);
      expect(event?.request?.url).toBe(
        `/finance/cobros?${key}=%5BFiltered%5D&page=2`,
      );
      expect(JSON.stringify(event)).not.toMatch(/Transportes|Hara/);
    },
  );

  it.each(["a", "a.", "token-", "a@", "/verify", "0f"])(
    "limpia 100,000 caracteres de «%s» sin dispararse",
    (piece) => {
      const text = piece.repeat(Math.ceil(100_000 / piece.length));
      // El menor de tres: una pausa de la máquina no cuenta.
      // El costo es lineal, unos 50 ms en CI; una expresión cuadrática tarda segundos.
      const times = [1, 2, 3].map(() => {
        const start = performance.now();
        redactSecretsInText(text);
        return performance.now() - start;
      });
      expect(Math.min(...times)).toBeLessThan(500);
    },
  );

  it.each([
    "/auth/mfa/verify",
    "/auth/verify-reset-token",
    "node_modules/@sentry/core/index.js",
    "/verify-email",
    "/trips/550e8400-e29b-41d4-a716-446655440000?page=2",
    "/clients?bucket=open&hide_rfc=1&research=2",
  ])("no toca %s", (path) => {
    expect(redactSecretsInText(path)).toBe(path);
  });
});

describe("Sentry encendido", () => {
  afterEach(() => {
    vi.doUnmock("@sentry/react");
    vi.doUnmock("@shared/config/env");
    vi.resetModules();
  });

  it("limpia errores y trazas, y la etiqueta api_path", async () => {
    const init = vi.fn();
    const setTag = vi.fn();
    vi.resetModules();
    vi.doMock("@sentry/react", () => ({
      init,
      withScope: (run: (scope: unknown) => void) => run({ setTag }),
      captureException: vi.fn(),
    }));
    vi.doMock("@shared/config/env", () => ({
      default: { observability: { enabled: true, sentryDsn: "https://dsn" } },
    }));
    const sentry = await import("./sentry");
    const scrub = await import("./sentry-scrub");

    expect(sentry.initSentry()).toBe(true);
    expect(init).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        beforeSend: scrub.scrubSentryEvent,
        beforeSendTransaction: scrub.scrubSentryTransaction,
      }),
    );
    sentry.captureWebException(new Error("x"), {
      apiPath: "/invitations/verify/X9-secreto",
    });
    expect(setTag).toHaveBeenCalledWith(
      "api_path",
      "/invitations/verify/[Filtered]",
    );
  });
});

describe("initSentry (web)", () => {
  it("is no-op when observability is disabled in test env", () => {
    expect(initSentry()).toBe(false);
    expect(isSentryEnabled()).toBe(false);
  });
});
