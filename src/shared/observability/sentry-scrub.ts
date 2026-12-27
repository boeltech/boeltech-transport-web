import type { ErrorEvent, Event, TransactionEvent } from "@sentry/core";

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "x-api-key",
]);

const SENSITIVE_FIELD_KEYS = new Set([
  "authorization",
  "password",
  "pac_password",
  "pacpassword",
  "refresh_token",
  "access_token",
  "token",
  "csd",
  "private_key",
  "xml",
]);

/** Campos y parámetros: `confirm_password`, `resetToken`, `…_client_secret`. */
const SENSITIVE_NAME_RE = /password|token|secret/i;

/**
 * Rutas que llevan el secreto como segmento. Copia de la regla del API
 * (`shared/security/redact-secrets.ts`): una ruta nueva se agrega aquí y en su
 * prueba.
 */
const SECRET_PATH_RE = /(\/(?:verify|verify-reset-token)\/)[^/?#&\s"'<>)]+/gi;

const SECRET_PARAM_RE =
  /([\w-]*(?:password|token|secret)[\w-]*=)[^&#\s"'<>)]+/gi;

/** Oculta los secretos de una ruta, una URL o un texto que las contenga. */
export function redactSecretsInText(text: string): string {
  return text
    .replace(SECRET_PATH_RE, "$1[Filtered]")
    .replace(SECRET_PARAM_RE, "$1[Filtered]");
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_FIELD_KEYS.has(key.toLowerCase()) || SENSITIVE_NAME_RE.test(key);
}

function scrubValue(value: unknown): unknown {
  if (typeof value === "string") return redactSecretsInText(value);
  if (Array.isArray(value)) return value.map(scrubValue);
  if (value !== null && typeof value === "object") {
    return scrubObject(value as Record<string, unknown>);
  }
  return value;
}

function scrubObject(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    result[key] = isSensitiveKey(key) ? "[Filtered]" : scrubValue(value);
  }
  return result;
}

function scrubUrl(url: string | undefined): string | undefined {
  if (!url) return url;
  try {
    const parsed = new URL(url, "http://localhost");
    for (const key of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_NAME_RE.test(key)) {
        parsed.searchParams.set(key, "[Filtered]");
      }
    }
    return redactSecretsInText(parsed.pathname) + parsed.search;
  } catch {
    return redactSecretsInText(url);
  }
}

function scrubHeaders(
  headers: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!headers) return headers;
  const scrubbed: Record<string, string> = { ...headers };
  for (const key of Object.keys(scrubbed)) {
    if (SENSITIVE_HEADER_KEYS.has(key.toLowerCase())) {
      scrubbed[key] = "[Filtered]";
    } else if (key.toLowerCase() === "referer") {
      scrubbed[key] = redactSecretsInText(scrubbed[key]);
    }
  }
  return scrubbed;
}

function scrubCrumbData(
  data: Record<string, unknown>,
): Record<string, unknown> {
  const scrubbed = scrubObject(data);
  if (typeof scrubbed.url === "string") {
    scrubbed.url = scrubUrl(scrubbed.url) ?? scrubbed.url;
  }
  return scrubbed;
}

/** Lo común a errores y trazas. */
function scrubEvent<T extends Event>(event: T): T {
  if (event.request) {
    event.request = {
      ...event.request,
      headers: scrubHeaders(event.request.headers),
      cookies: undefined,
      url: scrubUrl(event.request.url),
      data:
        event.request.data && typeof event.request.data === "object"
          ? scrubObject(event.request.data as Record<string, unknown>)
          : event.request.data,
    };
  }

  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      ...(crumb.message
        ? { message: redactSecretsInText(crumb.message) }
        : {}),
      ...(crumb.data && typeof crumb.data === "object"
        ? { data: scrubCrumbData(crumb.data as Record<string, unknown>) }
        : {}),
    }));
  }

  if (event.transaction) {
    event.transaction = redactSecretsInText(event.transaction);
  }

  if (event.tags) {
    event.tags = Object.fromEntries(
      Object.entries(event.tags).map(([key, value]) => [
        key,
        typeof value === "string" ? redactSecretsInText(value) : value,
      ]),
    );
  }

  // El router y la consola escriben la URL dentro del mensaje del error.
  if (event.message) {
    event.message = redactSecretsInText(event.message);
  }
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) {
      exception.value = redactSecretsInText(exception.value);
    }
  }

  const trace = event.contexts?.trace;
  if (trace?.data) {
    trace.data = scrubObject(trace.data);
  }

  if (event.extra && typeof event.extra === "object") {
    event.extra = scrubObject(event.extra as Record<string, unknown>);
  }

  return event;
}

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent | null {
  return scrubEvent(event);
}

export function scrubSentryTransaction(
  event: TransactionEvent,
): TransactionEvent | null {
  const scrubbed = scrubEvent(event);
  for (const span of scrubbed.spans ?? []) {
    if (span.description) {
      span.description = redactSecretsInText(span.description);
    }
    span.data = scrubObject(span.data) as typeof span.data;
  }
  return scrubbed;
}

export function shouldCaptureApiStatus(status: number | undefined): boolean {
  return status !== undefined && status >= 500;
}

export { scrubUrl, scrubObject, SENSITIVE_FIELD_KEYS };
