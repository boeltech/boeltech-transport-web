/** Lo lleva `MoneyInput` mientras muestra un texto que no se pudo leer como importe. */
export const UNREAD_MONEY_ATTRIBUTE = "data-money-unread";

/**
 * Detiene un guardado que no pasa por el envío de un `<form>`: si en `container` hay un
 * importe sin leer y habilitado, le da el foco y devuelve `true`.
 *
 * Recibe siempre su contenedor, nunca `document`: un campo de la página de atrás no debe
 * detener un panel.
 */
export function stopOnUnreadMoney(container: Element | null | undefined): boolean {
  const field = container?.querySelector<HTMLInputElement>(
    `[${UNREAD_MONEY_ATTRIBUTE}]:not(:disabled)`,
  );
  if (!field) return false;
  field.focus();
  return true;
}
