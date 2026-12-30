/** Los marcadores los crea Mapbox fuera de React: se buscan por su atributo. */
export function focusByAttribute(
  root: HTMLElement | null,
  attribute: string,
  value: string,
  options?: FocusOptions,
): boolean {
  const element = Array.from(
    root?.querySelectorAll<HTMLElement>(`[${attribute}]`) ?? [],
  ).find((el) => el.getAttribute(attribute) === value);
  element?.focus(options);
  return element != null;
}
