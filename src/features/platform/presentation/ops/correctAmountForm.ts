/** Líneas de «Corregir el monto»: de pesos escritos a los centavos que recibe el API. */
import {
  VOID_SAAS_INVOICE_ITEM_KINDS,
  type PlatformSaasInvoiceDetail,
  type VoidSaasInvoiceItemKind,
  type VoidSaasInvoiceReplacementItem,
} from "../../domain/entities";
import { chargeTotals, type ChargeTotals } from "./chargeTotals";
import { formatAmountInput, parseAmountToCents } from "./registerPaymentForm";

export interface CorrectionLine {
  key: string;
  kind: VoidSaasInvoiceItemKind;
  code: string | null;
  description: string;
  quantity: string;
  price: string;
}

export interface CorrectionLineErrors {
  description?: string;
  quantity?: string;
  price?: string;
}

export interface CorrectionResult {
  /** Importe de cada línea; `null` si falta un dato. */
  amounts: (number | null)[];
  /** `null` mientras alguna línea no se pueda calcular. */
  totals: ChargeTotals | null;
  items: VoidSaasInvoiceReplacementItem[] | null;
  lineErrors: CorrectionLineErrors[];
  formError: string | null;
}

/** Tope de cantidades y centavos en el API (entero de 32 bits). */
const MAX_INTEGER = 2_147_483_647;

/** El API guarda y timbra la descripción así: cada espacio, tabulador o salto es un solo espacio. */
const normalizeDescription = (text: string) => text.replace(/\s+/g, " ").trim();

/** Lo que el XML de la factura no admite en un concepto. Misma regla que el API. */
const INVALID_DESCRIPTION = /[|\p{Cc}\p{Cs}\uFFFE\uFFFF]/u;

function descriptionError(description: string): string | undefined {
  if (!/[\p{L}\p{N}]/u.test(description)) return "Escribe qué se cobra en cada concepto.";
  if (INVALID_DESCRIPTION.test(description)) {
    return "El concepto no puede llevar el signo «|» ni caracteres de control. Bórralos.";
  }
  return undefined;
}

const toKind = (kind: string): VoidSaasInvoiceItemKind =>
  VOID_SAAS_INVOICE_ITEM_KINDS.find((k) => k === kind) ?? "adjustment";

const signedInput = (cents: number) =>
  cents < 0 ? `-${formatAmountInput(-cents)}` : formatAmountInput(cents);

/** «-500», «−500.00» o «$1,200.00» → centavos con signo. */
export function parseSignedAmount(text: string): number | null {
  const clean = text.trim();
  const negative = /^[-−]/.test(clean);
  const cents = parseAmountToCents(negative ? clean.slice(1) : clean);
  return cents == null ? null : negative ? -cents : cents;
}

export function linesFromInvoice(
  invoice: Pick<PlatformSaasInvoiceDetail, "items" | "planCode" | "subtotalCents">,
): CorrectionLine[] {
  if (invoice.items.length === 0) {
    return [
      {
        key: "plan",
        kind: "subscription",
        code: invoice.planCode,
        description: invoice.planCode,
        quantity: "1",
        price: signedInput(invoice.subtotalCents),
      },
    ];
  }
  return [...invoice.items]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => {
      // Si cantidad por precio no da el importe, se conserva el importe en una sola unidad.
      const exact =
        Number.isInteger(item.quantity) && item.quantity * item.unitPriceCents === item.totalCents;
      return {
        key: item.id,
        kind: toKind(item.kind),
        code: item.code,
        description: item.description,
        quantity: exact ? String(item.quantity) : "1",
        price: signedInput(exact ? item.unitPriceCents : item.totalCents),
      };
    });
}

export function evaluateCorrection(lines: readonly CorrectionLine[]): CorrectionResult {
  const lineErrors: CorrectionLineErrors[] = [];
  const amounts: (number | null)[] = [];
  const items: VoidSaasInvoiceReplacementItem[] = [];
  for (const line of lines) {
    const errors: CorrectionLineErrors = {};
    const quantity = /^\d+$/.test(line.quantity.trim()) ? Number(line.quantity) : 0;
    const unitPriceCents = parseSignedAmount(line.price);
    const description = normalizeDescription(line.description);
    const badDescription = descriptionError(description);
    if (badDescription) errors.description = badDescription;
    if (quantity < 1) errors.quantity = "Usa un número entero desde 1.";
    else if (quantity > MAX_INTEGER) {
      errors.quantity = "La cantidad de un concepto es demasiado alta.";
    }
    if (unitPriceCents == null) {
      errors.price = "Escribe el precio en pesos, por ejemplo 1,200.00.";
    } else if (unitPriceCents < 0 && line.kind !== "adjustment") {
      errors.price = "Solo un ajuste o descuento puede ser negativo.";
    } else if (unitPriceCents < 0 && quantity > 1) {
      errors.quantity = "Un descuento va con cantidad 1.";
    }
    lineErrors.push(errors);
    amounts.push(
      quantity >= 1 && quantity <= MAX_INTEGER && unitPriceCents != null
        ? quantity * unitPriceCents
        : null,
    );
    items.push({
      kind: line.kind,
      code: line.code,
      description,
      quantity,
      unitPriceCents: unitPriceCents ?? 0,
    });
  }

  const known = amounts.every((a): a is number => a != null) ? (amounts as number[]) : null;
  const totals = known ? chargeTotals(known.reduce((sum, a) => sum + a, 0)) : null;
  let formError: string | null = null;
  if (known && totals) {
    const discount = known.reduce((sum, a) => sum - Math.min(0, a), 0);
    if (totals.totalCents <= 0) formError = "El total corregido debe ser mayor que cero.";
    else if (totals.totalCents > MAX_INTEGER || known.some((a) => Math.abs(a) > MAX_INTEGER)) {
      formError = "El total corregido es demasiado alto.";
    } else if (discount >= Math.max(...known)) {
      formError =
        "El descuento debe ser menor que el concepto más alto. Redúcelo o, si un concepto ya no se cobra, quítalo.";
    }
  }
  const valid = !formError && totals && lineErrors.every((e) => Object.keys(e).length === 0);
  return { amounts, totals, items: valid ? items : null, lineErrors, formError };
}

export function sameLines(a: readonly CorrectionLine[], b: readonly CorrectionLine[]): boolean {
  const plain = (lines: readonly CorrectionLine[]) =>
    JSON.stringify(
      lines.map((l) => [l.kind, normalizeDescription(l.description), Number(l.quantity), parseSignedAmount(l.price)]),
    );
  return plain(a) === plain(b);
}
