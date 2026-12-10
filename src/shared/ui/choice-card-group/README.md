# ChoiceCardGroup (`@shared/ui/choice-card-group`)

Selector de una opción entre tarjetas con radio nativo (`fieldset` / `legend`). Pieza propose-ds del pedido *ubicaciones-catalogos-paridad-viajes* (CEO 2026-12-10).

## Cuándo usarlo

- Elegir un **tipo** u opción corta donde el hint importa tanto como el título (p. ej. «Entrega · Sale en paradas»).
- Preferirlo a `Select` cuando hay ≤6 opciones y el operador debe ver el hint sin abrir un menú.

## Contrato

| Prop | Uso |
|------|-----|
| `name` | Nombre del grupo de radios (único en el formulario) |
| `value` / `onChange` | Opción seleccionada (string tipado) |
| `options` | `{ value, title, hint?, disabled? }` |
| `legend` | Texto visible del `fieldset` |
| `required` | Marca `*` y `aria-required` |
| `columns` | `3` (default) o `2` |
| `error` | Borde destructive en tarjetas no seleccionadas |

Solo tokens del DS (`border-primary`, `bg-primary/5`, `ring-ring`). Sin dependencia Radix nueva.

## Ejemplo

```tsx
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";

<ChoiceCardGroup
  name="addressType"
  legend="Tipo"
  required
  value={type}
  onChange={setType}
  options={[
    { value: "shipping", title: "Entrega", hint: "Sale en paradas" },
    { value: "billing", title: "Facturación", hint: "Domicilio fiscal" },
  ]}
/>
```

Demo viva: `/design-system` → Patterns → ChoiceCardGroup.
