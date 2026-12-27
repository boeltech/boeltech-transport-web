# Formularios compartidos (`@shared/ui/form`)

Primitivos para validación UX en formularios y wizards de alta (conductores, vehículos, clientes, empleados, viajes, etc.).

| Export | Uso |
|--------|-----|
| `FieldInlineError` | Mensaje bajo el campo (`text-xs text-destructive`, id `{fieldId}-error`) |
| `getFieldErrorAriaProps` | `aria-invalid` + `aria-describedby` |
| `getRegisterFieldErrorProps` | `error` + ARIA para campos con `register()` (auth, invitaciones) |
| `normalizeRequiredFieldLabel` | Evita `*` duplicado en label + `required` |
| `FormFieldShell` | Label + slot del control + ayuda + error inline |
| `FormValidationSummary` | Alert con lista tras `trigger()` fallido |
| `FormStickyActions` | Pie sticky Cancelar/Guardar en forms largos (edit) |
| `LongFormSectionNav` / `LongFormEditLayout` | Rail de secciones + grid edit long-form |
| `UnsavedChangesDialog` | Confirmación al salir con cambios dirty (D11) |
| `RHFSelect` | Select controlado con borde de error y ARIA |
| `RHFTextField` | Input + label + error (Controller) |
| `MoneyInput` | Captura de montos con prefijo MXN y formato moneda. La coma separa miles; solo es decimal sin punto y con una o dos cifras detrás. Al entrar selecciona todo. Un texto ambiguo se queda a la vista con su aviso, entrega `undefined` y detiene el envío de su `<form>`. `guardsSave={false}` solo avisa (simuladores) |
| `stopOnUnreadMoney(contenedor)` | Lo mismo para un guardado que no pasa por el envío del `<form>`: ver § Importes que no se entienden |
| `RHFMoneyField` | MoneyInput + label + error (Controller) |
| `RHFTextareaField` | Textarea + label + error |
| `RHFSelectField` | Select con opciones `{ value, label }` |
| `RHFCatalogField` | Catálogo SAT con error + ARIA |

## Formularios largos (edit)

| Primitivo | Uso |
|-----------|-----|
| `FormStickyActions` | Pie sticky Cancelar/Guardar (desktop: visible sin scroll al fondo) |
| `LongFormSectionNav` | Rail de secciones con badge de errores |
| `LongFormEditLayout` | Grid `280px + 1fr` (rail + canvas) |
| `useUnsavedChangesGuard` (`@shared/hooks`) | Bloqueo navegación + `beforeunload` si dirty |
| `UnsavedChangesDialog` | Diálogo de confirmación (blocker o modo controlado para demos) |

Canónico: `EditVehiclePage` / `CreateVehiclePage` (wizard dirty). Branch: `FormStickyActions`. Employee: adapters sobre `LongFormSectionNav` / `LongFormEditLayout`. Demo: `/design-system` → Form largo.

## Contrato UX de validación

Intención de producto: SoT `design/tlamx/patterns/forms-intent.md`. Contrato de implementación:

1. **RHF + Zod** con `zodResolver`; `mode: "onChange"` en formularios largos.
2. Al validar paso o guardar: `await trigger(undefined, { shouldFocus: true })`.
3. Cada campo con error:
   - `error={Boolean(fieldState.error)}` en `Input` / `SelectTrigger` / `Textarea` / `CatalogSelect`.
   - `FieldInlineError` con `fieldId` estable (= `id` del control) → `#fieldId-error`, `text-xs text-destructive`.
   - `getFieldErrorAriaProps(fieldId, message)` en el control, o `getRegisterFieldErrorProps` con `register()`.
4. Tras el primer `trigger` fallido: `FormValidationSummary` al **pie** del formulario (título contextual en wizards).
5. No duplicar el mismo error en banner global y bajo el campo (direcciones: `addressFormNoticeRules`).
6. Domicilios SAT: UX en `addressFormUx` + contrato `@boeltech/cfdi-domain` vía `addressPayloadBridge` (ADR-0043).

Wizards (`WizardPageShell`, `WizardFormRef`, sin toast en «Siguiente»): `src/shared/ui/page-shells/README.md`.
Long-form: `.agents/skills/design-system/SKILL.md` § Formularios largos.

### Recetas

Campo con `register()` (auth, invitaciones):

```tsx
import { FieldInlineError, getRegisterFieldErrorProps } from "@shared/ui/form";

<Label htmlFor="email">Correo electrónico</Label>
<Input id="email" type="email" {...register("email")}
  {...getRegisterFieldErrorProps("email", errors.email?.message)} />
<FieldInlineError fieldId="email" message={errors.email?.message} />
```

Campo con `Controller` → preferir `RHFTextField` (`control`, `name`, `label`). Equivalente manual:

```tsx
<Input id="legalName" error={Boolean(errors.legalName)} {...register("legalName")}
  {...getFieldErrorAriaProps("legalName", errors.legalName?.message)} />
<FieldInlineError fieldId="legalName" message={errors.legalName?.message} />
```

Select controlado:

```tsx
<Controller name="paymentTerms" control={control}
  render={({ field, fieldState }) => (
    <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
      <SelectTrigger id="paymentTerms" error={Boolean(fieldState.error)}
        {...getFieldErrorAriaProps("paymentTerms", fieldState.error?.message)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>…</SelectContent>
    </Select>
  )} />
<FieldInlineError fieldId="paymentTerms" message={errors.paymentTerms?.message} />
```

Resumen de errores:

```tsx
const [showValidationSummary, setShowValidationSummary] = useState(false);
const validationMessages = collectFieldErrorMessages(errors); // @shared/utils/formErrors

const runValidation = useCallback(async () => {
  const ok = await trigger(undefined, { shouldFocus: true });
  setShowValidationSummary(!ok);
  return ok;
}, [trigger]);

{showValidationSummary && !isValid ? (
  <FormValidationSummary messages={validationMessages} title="Revisa la información del cliente" />
) : null}
```

Domicilio con contrato CP31 (segunda pasada SAT, solo si el form persiste domicilio):

```tsx
const satResult = await validateClientAddressFormComplete(snapshot, {
  context: "billingOnCreate",
  requireCoordinates: false,
});
if (!satResult.ok) {
  applySatFieldErrors(satResult.fieldErrors);
  return false;
}
```

Piezas fuera de este módulo: `@shared/utils/formErrors` (`collectFieldErrorMessages`) ·
`@shared/validation/addressFormUx` · `@shared/cfdi/addressPayloadBridge` · `@shared/ui/address-input`.

### Importes que no se entienden

`MoneyInput` entrega `undefined` tanto vacío como con un texto que no pudo leer; la validación no puede distinguirlos.
Con el aviso a la vista, el campo detiene el `submit` de su `<form>` y recibe el foco. **Preferir `<form onSubmit>`.**

Un botón suelto, `handleSubmit(...)()` o el «Siguiente» de un asistente **no** pasan por ese envío: llama a
`stopOnUnreadMoney` en la primera línea, con el contenedor de los campos (nunca `document`).

```tsx
const contentRef = useRef<HTMLDivElement>(null);
const handleSave = async () => {
  if (stopOnUnreadMoney(contentRef.current)) return;
  …
};
```

Un panel, plegable o sección que se desmonta al cerrarse se lleva el campo y su freno: antes de cerrarlo o cambiarlo, llama
a `stopOnUnreadMoney` y no lo cierres si devuelve `true`. Un «Cancelar» que descarta a propósito no se detiene.

En un asistente se revisa en cada paso: un campo oculto no puede recibir el foco.

## Checklist PR (formularios)

- [ ] Con `MoneyInput` y guardado fuera del `submit` del `<form>`: `stopOnUnreadMoney(contenedor)` al inicio
- [ ] Con `MoneyInput` dentro de un plegable o sección que se desmonta: `stopOnUnreadMoney(contenedor)` antes de cerrar
- [ ] `error` + ARIA (`getFieldErrorAriaProps` / `getRegisterFieldErrorProps`) en controles editables
- [ ] `FieldInlineError` bajo cada campo con error (`text-xs`, id `{fieldId}-error`)
- [ ] Wizards: `trigger(..., { shouldFocus: true })` + `FormValidationSummary` tras fallo; **sin toast** en «Siguiente»
- [ ] Sin `FormMessage` de shadcn mezclado con el patrón en el mismo formulario
- [ ] Sin `<p className="text-sm text-destructive">` manual bajo campos
- [ ] Domicilios: segunda pasada SAT vía paquete (`addressPayloadBridge`), sin reglas duplicadas

## Anti-patrones

- Asterisco duplicado: `label="Campo *"` **y** `required` (el shell ya añade `*`; usar solo `required` o `normalizeRequiredFieldLabel`).
- Banner rojo global que repite «Estado, Código postal» cuando ya hay `FieldInlineError`.
- Validar SAT solo en UI local duplicando reglas del paquete.
- Toast al fallar **Siguiente** en wizard.

## Tests

`formValidationUx.test.tsx` — contrato RTL: borde `border-destructive`, `#fieldId-error`, ARIA y `RHFTextField` tras submit inválido.

```bash
npm run test -- src/shared/ui/form/formValidationUx.test.tsx
```
