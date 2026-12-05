/**
 * Receptor fiscal SaaS (FS4 · F9): traduce el 422 `FISCAL_RECEIVER_INVALID` y los
 * `missing[]` / `errors[]` del GET a errores por campo del formulario.
 *
 * Contrato API: `details: { missing: string[], errors: { code, field, message }[] }`,
 * campos en snake_case. Lo usan el Sheet del tenant (`@features/billing`) y el de la
 * consola (`@features/platform`).
 */
import {
  ApiError,
  isApiError,
  isAxiosError,
} from "@shared/api/interceptors/error-handler";

export const FISCAL_RECEIVER_INVALID_CODE = "FISCAL_RECEIVER_INVALID";

export type FiscalReceiverField =
  | "rfc"
  | "postalCode"
  | "legalName"
  | "taxRegime"
  | "cfdiUse"
  | "billingEmail";

/** Orden visual del Sheet: RFC | CP → Razón social → Régimen → Uso → Correo. */
export const FISCAL_RECEIVER_FIELD_ORDER: readonly FiscalReceiverField[] = [
  "rfc",
  "postalCode",
  "legalName",
  "taxRegime",
  "cfdiUse",
  "billingEmail",
];

const API_FIELD_TO_FORM: Record<string, FiscalReceiverField> = {
  legal_name: "legalName",
  rfc: "rfc",
  postal_code: "postalCode",
  tax_regime: "taxRegime",
  cfdi_use: "cfdiUse",
  billing_email: "billingEmail",
};

export interface FiscalReceiverApiIssue {
  code: string;
  field: string;
  message: string;
}

export interface FiscalReceiverIssueSource {
  missing?: readonly string[] | null;
  errors?: readonly FiscalReceiverApiIssue[] | null;
}

export interface FiscalReceiverFieldIssue {
  field: FiscalReceiverField;
  kind: "missing" | "invalid";
  message: string;
}

export interface MapFiscalReceiverIssuesOptions {
  /** Texto para un dato faltante. Default «Falta.». */
  missingMessage?: (field: FiscalReceiverField) => string;
}

export const FISCAL_RECEIVER_MISSING_DEFAULT = "Falta.";

export function toFiscalReceiverField(apiField: string): FiscalReceiverField | null {
  return API_FIELD_TO_FORM[apiField.trim()] ?? null;
}

/**
 * Un issue por campo, en el orden visual del formulario. Si un campo trae error de
 * formato y además falta, gana el error de formato (es el más concreto).
 */
export function mapFiscalReceiverIssues(
  source: FiscalReceiverIssueSource | null | undefined,
  options: MapFiscalReceiverIssuesOptions = {},
): FiscalReceiverFieldIssue[] {
  if (!source) return [];
  const missingMessage =
    options.missingMessage ?? (() => FISCAL_RECEIVER_MISSING_DEFAULT);
  const byField = new Map<FiscalReceiverField, FiscalReceiverFieldIssue>();

  for (const e of source.errors ?? []) {
    const field = toFiscalReceiverField(e.field);
    if (!field || byField.has(field)) continue;
    byField.set(field, {
      field,
      kind: "invalid",
      message: e.message?.trim() || missingMessage(field),
    });
  }
  for (const m of source.missing ?? []) {
    const field = toFiscalReceiverField(m);
    if (!field || byField.has(field)) continue;
    byField.set(field, { field, kind: "missing", message: missingMessage(field) });
  }

  return FISCAL_RECEIVER_FIELD_ORDER.flatMap((f) => {
    const issue = byField.get(f);
    return issue ? [issue] : [];
  });
}

function isIssueArray(value: unknown): value is FiscalReceiverApiIssue[] {
  return (
    Array.isArray(value) &&
    value.every(
      (v) =>
        v != null &&
        typeof v === "object" &&
        typeof (v as { field?: unknown }).field === "string",
    )
  );
}

/** `details` del 422 `FISCAL_RECEIVER_INVALID`, o `null` si el error es otro. */
export function readFiscalReceiverInvalidDetails(
  error: unknown,
): FiscalReceiverIssueSource | null {
  const apiError = isApiError(error)
    ? error
    : isAxiosError(error)
      ? ApiError.fromAxiosError(error)
      : null;
  if (!apiError || apiError.code !== FISCAL_RECEIVER_INVALID_CODE) return null;
  const details = apiError.details ?? {};
  const missing = Array.isArray(details.missing)
    ? details.missing.filter((m): m is string => typeof m === "string")
    : [];
  const errors = isIssueArray(details.errors) ? details.errors : [];
  return { missing, errors };
}

/** Texto por campo para el 400 de zod (sus mensajes vienen en inglés y genéricos). */
const ZOD_INVALID_MESSAGE: Record<FiscalReceiverField, string> = {
  rfc: "El RFC debe tener 12 o 13 caracteres.",
  postalCode: "Deben ser 5 dígitos.",
  legalName: "Revisa la razón social.",
  taxRegime: "Elige el régimen de tu constancia.",
  cfdiUse: "El uso CFDI no es válido.",
  billingEmail: "El correo no es válido.",
};

/**
 * Mensaje de zod que significa «vacío». zod 3: «Required», «String must contain at
 * least 1 character(s)». zod 4 (el API): «Too small: expected string to have >=1
 * characters», «Invalid input: expected string, received undefined».
 */
export function isEmptyValueZodMessage(message: string): boolean {
  return /required|at least 1 character|>=\s*1 characters?\b|received (undefined|null)|campo requerido/i.test(
    message,
  );
}

/** Vacío o solo espacios (el API recorta y lo trata como faltante). */
export function isBlankFiscalValue(value: string | null | undefined): boolean {
  return !(value ?? "").trim();
}

/**
 * Regla RHF «obligatorio» que trata solo-espacios como vacío (Q17): el `required`
 * de RHF acepta «   » y el API lo rechazaría con un 400 de zod.
 */
export function fiscalRequiredRule(message: string) {
  return {
    validate: (value: string | null | undefined) =>
      !isBlankFiscalValue(value) || message,
  };
}

/**
 * Campos del 400 `VALIDATION_ERROR` del PUT: `details` = `fieldErrors` de zod
 * (`{ legal_name: string[] }`) o los `validationErrors` ya extraídos por `ApiError`.
 */
function readZodFieldIssues(
  apiError: ApiError,
  missingMessage: (field: FiscalReceiverField) => string,
): FiscalReceiverFieldIssue[] {
  const raw: Array<{ field: string; message: string }> = [];
  for (const v of apiError.validationErrors) {
    raw.push({ field: v.field.split(".").pop() ?? v.field, message: v.message });
  }
  if (raw.length === 0 && apiError.details) {
    for (const [field, value] of Object.entries(apiError.details)) {
      const messages = Array.isArray(value) ? value : [value];
      const first = messages.find((m): m is string => typeof m === "string");
      if (first) raw.push({ field, message: first });
    }
  }
  const byField = new Map<FiscalReceiverField, FiscalReceiverFieldIssue>();
  for (const { field: apiField, message } of raw) {
    const field = toFiscalReceiverField(apiField);
    if (!field || byField.has(field)) continue;
    byField.set(
      field,
      isEmptyValueZodMessage(message)
        ? { field, kind: "missing", message: missingMessage(field) }
        : { field, kind: "invalid", message: ZOD_INVALID_MESSAGE[field] },
    );
  }
  return FISCAL_RECEIVER_FIELD_ORDER.flatMap((f) => {
    const issue = byField.get(f);
    return issue ? [issue] : [];
  });
}

/**
 * Errores por campo de un PUT del receptor fallido, en orden visual:
 * - 422 `FISCAL_RECEIVER_INVALID` (`details.missing[]` / `details.errors[]`);
 * - 400 `VALIDATION_ERROR` (zod: vacío, CP ≠ 5 dígitos, RFC < 12).
 * Otro error → `[]` (el llamador muestra el mensaje general).
 */
export function readFiscalReceiverErrorIssues(
  error: unknown,
  options: MapFiscalReceiverIssuesOptions = {},
): FiscalReceiverFieldIssue[] {
  const invalid = readFiscalReceiverInvalidDetails(error);
  if (invalid) return mapFiscalReceiverIssues(invalid, options);
  const apiError = isApiError(error)
    ? error
    : isAxiosError(error)
      ? ApiError.fromAxiosError(error)
      : null;
  if (!apiError || apiError.status !== 400) return [];
  return readZodFieldIssues(
    apiError,
    options.missingMessage ?? (() => FISCAL_RECEIVER_MISSING_DEFAULT),
  );
}

/**
 * Toast del 422: con un dato, «{Etiqueta}: {mensaje}»; con varios, «Revisa N datos
 * marcados». Nunca el genérico.
 */
export function fiscalReceiverIssuesToast(
  issues: readonly FiscalReceiverFieldIssue[],
  labels: Record<FiscalReceiverField, string>,
  manyMessage: (count: number) => string = (n) => `Revisa ${n} datos marcados`,
): string | null {
  if (issues.length === 0) return null;
  if (issues.length === 1) {
    const [only] = issues;
    return `${labels[only.field]}: ${only.message}`;
  }
  return manyMessage(issues.length);
}

type SetFieldError<F extends string> = (
  name: F,
  error: { type: string; message: string },
  options?: { shouldFocus: boolean },
) => void;

/**
 * Marca cada issue con `setError` (RHF) y enfoca el primero en orden visual.
 * Devuelve los issues aplicados.
 *
 * Si los inputs están `disabled` mientras se envía, no uses `focusFirst`: el foco se
 * pierde. Usa `useDeferredFieldFocus` para enfocar cuando termine el envío (VIS P1-2).
 */
export function applyFiscalReceiverIssues<F extends FiscalReceiverField>(
  issues: readonly FiscalReceiverFieldIssue[],
  setError: SetFieldError<F>,
  options: { focusFirst?: boolean; fields?: readonly F[] } = {},
): FiscalReceiverFieldIssue[] {
  const allowed = options.fields
    ? issues.filter((i) => (options.fields as readonly string[]).includes(i.field))
    : issues;
  allowed.forEach((issue, index) => {
    setError(
      issue.field as F,
      { type: issue.kind === "missing" ? "required" : "server", message: issue.message },
      { shouldFocus: Boolean(options.focusFirst) && index === 0 },
    );
  });
  return [...allowed];
}
