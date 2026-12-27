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
 * Mismos patrones que el API (`shared/security/redact-secrets.ts`): una ruta
 * nueva se agrega aquí y en su prueba. Los `{0,64}` y el `(?<!…)` acotan el
 * trabajo con textos largos sin espacios.
 */
const SECRET_PATH_RE =
  /(?<![\w-])((?:verify|verify-reset-token|invoice-zip)\/+)[^\s/?#"'\\]+/gi;

const SECRET_PARAM_RE =
  /(?<![\w-])([\w-]{0,64}(?:password|token|secret)[\w-]{0,64}=)[^&#\s"'<>)\\]+/gi;

/** Token suelto. Sin `(?<!…)`: en `%2Fverify%2F<token>` la F va pegada a él. */
const HEX_TOKEN_RE = /[0-9a-f]{64,}/gi;

const EMAIL_RE =
  /[\w.+-]{1,64}(?:@|%40)(?:[a-z0-9-]{1,63}\.){1,8}[a-z]{2,24}/gi;

/** Búsquedas y RFC: traen nombres, teléfonos o datos fiscales de clientes. */
const PERSONAL_NAME_RE = /^(?:email|search|q|rfc|receiver_?rfc)$/i;

const PERSONAL_PARAM_RE =
  /(?<![\w-])((?:email|search|q|rfc|receiver_?rfc)=)[^&#\s"'<>)\\]+/gi;

/** Oculta los secretos y datos personales de una ruta, una URL o un texto. */
export function redactSecretsInText(text: string): string {
  return text
    .replace(SECRET_PATH_RE, "$1[Filtered]")
    .replace(SECRET_PARAM_RE, "$1[Filtered]")
    .replace(PERSONAL_PARAM_RE, "$1[Filtered]")
    .replace(HEX_TOKEN_RE, "[Filtered]")
    .replace(EMAIL_RE, "[Filtered]");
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
    const query = new URLSearchParams(
      [...parsed.searchParams].map(([key, value]) => [
        key,
        SENSITIVE_NAME_RE.test(key) || PERSONAL_NAME_RE.test(key)
          ? "[Filtered]"
          : redactSecretsInText(value),
      ]),
    ).toString();
    return redactSecretsInText(parsed.pathname) + (query && `?${query}`);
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
