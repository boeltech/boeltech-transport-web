/* eslint-disable react-refresh/only-export-components */
import * as React from "react";
import { Input } from "@shared/ui/input";
import { cn } from "@shared/lib/utils/cn";
import { FieldInlineError } from "./FieldInlineError";
import { readMoneyText, toEditableMoney } from "./moneyText";

export interface MoneyInputProps
  extends Omit<
    React.ComponentProps<typeof Input>,
    "type" | "value" | "onChange" | "inputMode"
  > {
  value?: number;
  onValueChange?: (value: number | undefined) => void;
  currencyCode?: string;
  locale?: string;
  decimals?: number;
  allowNegative?: boolean;
}

/** Cantidad formateada sin símbolo de moneda (el badge izquierdo ya muestra el ISO). */
export function formatMoneyAmountOnly(
  value: number,
  locale: string,
  decimals: number,
): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Valor en blur: cantidad sin `$` duplicado.
 * Con badge (currencyCode truthy) o sin él, el display es solo el número
 * formateado — el badge ya ancla la moneda.
 */
function formatMoneyValue(
  value: number,
  locale: string,
  _currencyCode: string,
  decimals: number,
): string {
  return formatMoneyAmountOnly(value, locale, decimals);
}

const AMBIGUOUS_MESSAGE = "No entendemos esta cantidad. Escríbela así: 1,500.25";

/** Una letra o un signo que aquí no va no llega a escribirse; lo pegado sí se revisa. */
function isTypedNoise(data: string | null | undefined, allowNegative: boolean, unit: string) {
  if (data?.length !== 1 || data === unit) return false;
  return !(allowNegative ? /[\d.,$\u2212-]/ : /[\d.,$]/).test(data);
}

export const MoneyInput = React.forwardRef<HTMLInputElement, MoneyInputProps>(
  (
    {
      value,
      onValueChange,
      currencyCode = "MXN",
      locale = "es-MX",
      decimals = 2,
      allowNegative = false,
      className,
      onBlur,
      onFocus,
      onBeforeInput,
      onMouseDown,
      onClick,
      placeholder = "0.00",
      error,
      ...props
    },
    ref,
  ) => {
    const inputRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => inputRef.current!);
    const messageId = React.useId();
    const [isFocused, setIsFocused] = React.useState(false);
    /** Lo escrito tal cual; `null` = se muestra `value` con formato. */
    const [draft, setDraft] = React.useState<string | null>(null);
    /** `value` al salir con un texto ambiguo: el texto se queda hasta que `value` cambie. */
    const [valueAtBlur, setValueAtBlur] = React.useState(value);
    const selectAfterRender = React.useRef(false);
    const enteredByPointer = React.useRef(false);

    if (!isFocused && draft !== null && !Object.is(value, valueAtBlur)) setDraft(null);

    const read = (text: string) => readMoneyText(text, { allowNegative, unit: currencyCode });
    const reading = draft === null ? null : read(draft);
    const isAmbiguous =
      reading?.kind === "ambiguous" || (reading?.kind === "incomplete" && !isFocused);

    // Al entrar, el importe pierde sus comas y con eso la selección que hizo el navegador.
    React.useLayoutEffect(() => {
      if (!selectAfterRender.current) return;
      selectAfterRender.current = false;
      inputRef.current?.select();
    });

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const text = event.target.value;
      const next = read(text);
      setDraft(text);
      onValueChange?.(next.kind === "amount" ? next.value : undefined);
    };

    const handleFocus = (event: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(true);
      if (!isAmbiguous) setDraft(value == null ? "" : toEditableMoney(value, decimals));
      selectAfterRender.current = true;
      onFocus?.(event);
    };

    const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(false);
      setValueAtBlur(value);
      if (reading?.kind !== "ambiguous" && reading?.kind !== "incomplete") setDraft(null);
      onBlur?.(event);
    };

    const displayValue =
      draft ??
      (value == null ? "" : formatMoneyValue(value, locale, currencyCode, decimals));
    const showBadge = Boolean(currencyCode);
    const describedBy = [props["aria-describedby"], isAmbiguous ? `${messageId}-error` : null]
      .filter(Boolean)
      .join(" ");

    return (
      <div>
        <div className="relative">
          {showBadge && (
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-medium text-muted-foreground">
              {currencyCode}
            </span>
          )}
          <Input
            {...props}
            ref={inputRef}
            type="text"
            inputMode="decimal"
            value={displayValue}
            error={error || isAmbiguous}
            aria-invalid={isAmbiguous || props["aria-invalid"]}
            aria-describedby={describedBy || undefined}
            onChange={handleChange}
            onBeforeInput={(event) => {
              const { data } = event as unknown as { data?: string | null };
              if (isTypedNoise(data, allowNegative, currencyCode)) event.preventDefault();
              onBeforeInput?.(event);
            }}
            onMouseDown={(event) => {
              enteredByPointer.current = document.activeElement !== event.currentTarget;
              onMouseDown?.(event);
            }}
            onClick={(event) => {
              const { selectionStart, selectionEnd } = event.currentTarget;
              // El primer clic selecciona todo; el segundo ya coloca el cursor.
              if (enteredByPointer.current && selectionStart === selectionEnd) {
                event.currentTarget.select();
              }
              enteredByPointer.current = false;
              onClick?.(event);
            }}
            onFocus={handleFocus}
            onBlur={handleBlur}
            placeholder={placeholder}
            className={cn(
              showBadge ? "pl-14" : "pl-3",
              "pr-3 text-right tabular-nums",
              className,
            )}
          />
        </div>
        {isAmbiguous ? (
          <FieldInlineError fieldId={messageId} message={AMBIGUOUS_MESSAGE} className="mt-1" />
        ) : null}
      </div>
    );
  },
);

MoneyInput.displayName = "MoneyInput";
