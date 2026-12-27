/**
 * Lee un importe tal como lo escribe una persona. La regla es no adivinar: lo que se
 * puede leer de dos formas no se convierte en un número.
 */

export type MoneyText =
  | { readonly kind: "empty" }
  | { readonly kind: "amount"; readonly value: number }
  /** Va bien, pero le faltan cifras: «1,234,5». */
  | { readonly kind: "incomplete" }
  | { readonly kind: "ambiguous" };

const EMPTY: MoneyText = { kind: "empty" };
const INCOMPLETE: MoneyText = { kind: "incomplete" };
const AMBIGUOUS: MoneyText = { kind: "ambiguous" };

const THOUSANDS = /^[1-9]\d{0,2}(,\d{3})+$/;
const THOUSANDS_IN_PROGRESS = /^[1-9]\d{0,2}(,\d{3})+,\d{0,2}$/;
const THOUSANDS_WITH_SPACES = /^[1-9]\d{0,2}(\s\d{3})+(\.\d*)?$/;
/** Con más cifras, `Number` ya no guarda lo que se escribió. */
const MAX_DIGITS = 15;
const MAX_EDITABLE_DECIMALS = 6;

function toAmount(plain: string, negative: boolean): MoneyText {
  if (plain.replace(/\D/g, "").replace(/^0+/, "").length > MAX_DIGITS) return AMBIGUOUS;
  const value = Number(plain);
  if (!Number.isFinite(value)) return AMBIGUOUS;
  return { kind: "amount", value: negative && value !== 0 ? -value : value };
}

/**
 * - La coma separa miles: «2,345.67», «1,500».
 * - Solo es decimal si no hay punto y la siguen una o dos cifras: «1500,25».
 * - «1,2345», «1234,500», «0,500», «1.500,25» o «12-3» son ambiguos.
 */
export function readMoneyText(
  raw: string,
  { allowNegative = false, unit = "" }: { allowNegative?: boolean; unit?: string } = {},
): MoneyText {
  let text = raw.replace(/\u2212/g, "-").replace(/\$/g, "").replace(/MXN/gi, "");
  if (unit) text = text.split(unit).join("");
  text = text.trim();

  let negative = false;
  if (text.startsWith("-")) {
    negative = true;
    text = text.slice(1).trim();
  } else if (/\d\s*-$/.test(text)) {
    negative = true;
    text = text.slice(0, -1).trim();
  }
  if (negative && !allowNegative) return AMBIGUOUS;
  if (/\s/.test(text)) {
    if (!THOUSANDS_WITH_SPACES.test(text)) return AMBIGUOUS;
    text = text.replace(/\s/g, "");
  }
  if (text === "" || text === "." || text === ",") return EMPTY;
  if (/[^\d.,]/.test(text)) return AMBIGUOUS;

  const [whole = "", decimals, ...rest] = text.split(".");
  if (rest.length > 0 || decimals?.includes(",")) return AMBIGUOUS;
  if (!whole.includes(",")) return toAmount(text, negative);
  if (THOUSANDS.test(whole)) return toAmount(text.replace(/,/g, ""), negative);
  if (decimals !== undefined) return AMBIGUOUS;

  if (/^\d*,\d{0,2}$/.test(whole)) return toAmount(whole.replace(",", "."), negative);
  if (THOUSANDS_IN_PROGRESS.test(whole)) {
    // «1,234,» todavía dice 1234; con una o dos cifras más, no se sabe.
    return whole.endsWith(",") ? toAmount(whole.replace(/,/g, ""), negative) : INCOMPLETE;
  }
  return AMBIGUOUS;
}

/** Para editar: sin comas ni ceros de relleno, y sin recortar decimales ya guardados. */
export function toEditableMoney(value: number, decimals: number): string {
  return String(Number(value.toFixed(Math.max(decimals, MAX_EDITABLE_DECIMALS))));
}
