# Page shells (`@shared/ui/page-shells`)

Esqueletos estándar para pantallas del ERP: contratos, anatomía y recetas. La validación
inline y el resumen de errores viven en `@shared/ui/form/README.md`.

**Qué shell elegir y por qué** (job de pantalla, criterios Hub 3/5 · Workbench 4/7 ·
Builder 4/6): SoT `D:\cowork\boeltech\productos\tlamx\design\tlamx\platforms\web\design.md` §4.

---

## Cuándo usar cada shell

| Shell | Uso | Ejemplos |
|-------|-----|----------|
| `WizardPageShell` | Alta por pasos (create); header staff = migas + `exitHref` (NL2/NL4) | `DriverCreatePage`, `CreateVehiclePage`, `BranchCreatePage`, `ClientCreatePage`, `EmployeeFormPage`, `TripFormPage` (create/edit) |
| `FormPageShell` | Edición / alta simple; header staff = migas (NL2/NL4) | `DriverEditPage`, `EmployeeEditPage`, `ClientEditPage`, `EditVehiclePage` |
| `DetailPageShell` | Detalle de entidad: header, alerts, KPIs, tabs, metadata | `InvoiceDetailPage` (canónico), `TripDetailPage`, `VehicleDetailPage` |
| `SettingsPageShell` | Configuración con sidebar de secciones (wrapper de `SettingsLayout`) | `GeneralSettingsPage` |
| `ListPageShell` | CRUD / registry: búsqueda, filtros, tabla/cards; pie T8 (summary+pagination) en card de resultados | Vehículos, clientes, registry de liquidaciones |
| `HubPageShell` | Landing de módulo de config: orientar + readiness? + nav + guía + lanzar (ADR-0091) | `/finance/compensation` |
| `BuilderPageShell` | Construcción no lineal: section nav + canvas + inspector + footer (ADR-0091) | `CompensationSchemeBuilderPage` |
| `WorkbenchPageShell` | Centro operativo: estado → triage por buckets → actuar (ADR-0090) | `SettlementsListPage`, `ApprovalInboxPage` |
| Wizard en diálogo | Flujos acotados dentro de un modal, sin ruta propia | `CatalogImportWizard` |
| Onboarding | Pasos siempre válidos; sin RHF por paso | `OnboardingPage` (excepción documentada) |

**Formularios largos (edit):** con `FormPageShell`, usar `FormStickyActions` + `LongFormSectionNav` / `LongFormEditLayout` + `useUnsavedChangesGuard` / `UnsavedChangesDialog` (D5/D6/D11). Canónico: `EditVehiclePage` / `VehicleForm`. Demo viva: `/design-system` → Form largo.

**Regla:** las `*Page` de features importan el shell desde `@shared/ui/page-shells/...`, no primitivas de `@shared/ui/wizard` (ESLint `no-restricted-imports` en `presentation/pages`).

---

## HubPageShell (resumen)

Anatomía fija: Header → **Readiness?** → Orientation? → Guide? → Nav? → Children → Related config?  
(Actions viven en el header, a la derecha.)

```tsx
import { HubPageShell } from "@shared/ui/page-shells";

<HubPageShell
  title="…"
  description="…"
  readiness={[
    { id: "a", label: "esquemas activos", value: 3, status: "ok", href: "/…" },
  ]}
  readinessAriaLabel="Estado de configuración del módulo"
  orientation={{ text: "…", link: { label: "…", href: "/…" } }}
  nav={[{ id: "a", label: "A", href: "/…" }]}
  activeNavId="a"
  guide={{ title: "…", steps: ["…"], storageKey: "hub-guide" }}
>
  <Outlet />
</HubPageShell>
```

Slots opcionales (compat v1 sin ellos). `readiness` = chips de salud de **configuración** (no confundir con awareness de Workbench).  
Tests: `HubPageShell.test.tsx`.  
ADR-0091 D3/F5 + D3.2 · SDD: `design/sdd/hub-page-shell/`.

---

## BuilderPageShell (resumen)

Anatomía fija: Header (back + título) → banner? → Section nav + Canvas + Inspector → Footer sticky.

**Variante `navVariant="formula"`** (`ds_evolution` · pedido pagos-operadores-rediseno): la barra de fórmula (términos + operadores + resultado) reemplaza el riel lateral; canvas + inspector en 2 columnas. Props: `formulaTerms`, `formulaAriaLabel`, `onFormulaResultFocus`, `formulaResultActive`, `headerActions`. Cada término admite `changeLabel` («2 cambios») y `deltaLabel` («+$184 contra la v2»): chips `info` soft que también se leen en su `aria-label`.

```tsx
import { BuilderPageShell } from "@shared/ui/page-shells";

<BuilderPageShell
  title="…"
  description="…"
  backHref="/…"
  sections={sections} // BuilderSection[] con status complete|partial|empty
  activeSectionId={activeId}
  onSectionChange={setActiveId}
  banner={apiError ? <Alert>…</Alert> : null}
  renderCanvas={(id) => /* … */}
  renderInspector={() => /* resumen */}
  footerActions={[{ id: "save", label: "Guardar", onClick }]}
/>
```

Desktop: 3 columnas (nav en panel muted, canvas plano, inspector card). Mobile: tabs + inspector en Sheet.  
Canvas sin card chrome (la feature aporta `FormSectionCard`); el shell muestra el `h2` de la sección activa.  
Tabs: `tablist`/`tab`/`tabpanel` + flechas / Home / End.  
Tests: `BuilderPageShell.test.tsx`. Showcase: `/design-system` → Patrones.  
ADR: `design/adr/0091-…` · SDD: `design/sdd/builder-page-shell/`.

---

## WorkbenchPageShell (resumen)

Anatomía fija: Header → Awareness strip (buckets en **pipe** flex 1 fila / scroll-x) → Toolbar → `renderContent()` → Pagination? → Related config?

Selección de bucket: `bg-primary-50` + inset inferior `primary` 3px. Meta bajo el conteo (`description`, opcional `descriptionMono` para montos). Dot `warning`/`destructive` cuando `count > 0`.

```tsx
import { WorkbenchPageShell } from "@shared/ui/page-shells";
import { ListingResultsFrame } from "@shared/ui/listing";

<WorkbenchPageShell
  title="…"
  buckets={buckets} // WorkbenchBucket[]
  showHeader={!embedded}
  toolbar={{ search, filters, onRefresh }}
  // List-like: componer frame en la feature — no wrap ciego de renderContent.
  // Si ListingResultsFrame pinta el pie, no pasar pagination/onPageChange aquí.
  renderContent={() => (
    <ListingResultsFrame
      entityLabelPlural="…"
      pagination={pagination}
      onPageChange={setPage}
    >
      {/* EntityListTable framed={false} | EmptyState | skeleton */}
    </ListingResultsFrame>
  )}
  relatedConfig={{ label: "…", href: "/…" }}
/>
```

- Acciones del header: por defecto la principal va al final. Con `actionsOrder="primary-first"` el orden es principal · secundarias · «··· Más»; el menú se pasa en `overflowAction` y siempre es lo último (icono + texto, `outline` `sm`).
- Workbench **no** aporta card T1 ni opt-in automático del frame.
- Error / checklist / bridges que sustituyen la cola van **fuera** del frame.
- Tests: `WorkbenchPageShell.test.tsx`. Showcase: `/design-system` → Patrones.

---

## `ListPageShell` — card de resultados (T1 / T8)

Anatomía table-mode (`ListingResultsFrame`):

```
[header]
[toolbar + chips]          ← fuera de la card
┌─ ListingResultsFrame (rounded-xl border bg-card shadow-sm) ─┐
│  renderTable()  |  EmptyState (si !loading && 0)            │
│  ─ border-t (solo si total > 0) ─────────────────────────── │
│  ListingResultsSummary + ListingPagination embedded (T8)   │
└────────────────────────────────────────────────────────────┘
```

- Empty (`total === 0`): EmptyState **sin** pie (no summary dual «No se encontraron»).
- Paginación: Anterior / números / Siguiente; página actual `secondary`; sin Primera/Última.
- `EntityListTable` bajo este shell: `framed={false}` (F4+); el frame aporta el marco.
- Cards-mode: grid sin card xl; pie summary+pagination debajo (misma T8; pie si `total > 0`).
- Firma pública: `renderTable: () => ReactNode` sin cambio.

Tests: `ListPageShell.test.tsx`.

---

## `DetailPageShell` — patrón Detail header (NL2–NL4)

Union `header`: **staff** (`crumbs`) · **portal** (`variant: "portal"`, `backHref`).
(`LegacyDetailHeader` retirado en F3.)

Staff (Operate): migas `Breadcrumbs` encima del h1; **sin** flecha ← ni ícono de entidad.
Portal: flecha «← Volver». `avatar?` solo imagen real 48 px.

```
[migas]  Módulo › Actual
         IDENTIDAD (h1) + chips de estado/tipo            │  CTAs (≤40 %)
         Contexto L1 (sm, muted)                          │  1 primaria + outline + Más
──────────────────────────────────────────────────────────
Alerts → stats → tabs (label string + count?/signal?) → metadata
```

| Slot | Qué poner | Evitar |
|------|-----------|--------|
| `crumbs` | `resolveDetailCrumbs` (staff) | Flecha + ícono Lucide de entidad |
| `avatar` | Logo/foto real 48 px | Ícono genérico en recuadro |
| `title` | Ancla (folio/código) + chips de estado. Máx. ~3 chips | — |
| `subtitle` | L1 muted (quién · contexto); sin UUID | Chips de estado |
| `actions` | 1 primaria + outline + «Más»; destructivas en Más (NL8) | Destructivas visibles |
| `tabs.items` | `label: string` + `count?` / `signal?` | Badge manual en el label |

Ancla: `VehicleDetailPage`. Réplica F3: Cliente, Viaje, Factura, …

```tsx
header={{
  crumbs: resolveDetailCrumbs({ from, fromLabel, module, current }),
  title: (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
      <span className="shrink-0 font-mono tabular-nums">{entityCode}</span>
      <EntityStatusBadge status={status} size="sm" showIcon />
    </span>
  ),
  subtitle: <EntityDetailHeaderSubtitle … />,
  actions: <EntityActions variant="buttons" />,
}}
```

No usar `max-w-6xl` en un detalle si el listado hermano usa el `max-w-7xl` del `LayoutShell`.
`isLoading` en `DetailPageShell` monta el skeleton internamente.

---

## `FormPageShell` / `WizardPageShell` — header NL2/NL4

Misma unión visual que Detail (staff / portal) + brazo **legacy** (`backHref` + `icon`)
hasta migrar consumers (pedido `conform-navegacion-local-y-tablas`).

| Modo | Header | Render |
|------|--------|--------|
| **Staff** | `crumbs` (+ Wizard: `exitHref`) | `Breadcrumbs` encima del h1; **sin** flecha ni ícono de entidad |
| **Portal** | `variant: "portal"`, `backHref`, `backLabel?`, `icon?` | Flecha «← Volver» (D10 / NL4) |
| **Legacy** (deprecated) | `backHref` + `icon` | Flecha + ícono en recuadro; **se mantiene** tras B-U09-L — aún hay consumers staff (`SettlementReimbursementCreatePage`, `TripFormPage`) + tests smoke; portal/Invoice legacy aparte |

```
[migas]  Listado › Nueva|Editar …
         TÍTULO (h1)
         Subtítulo (sm, muted)
```

**Wizard staff:** Cancelar / `allowExit` navega a `exitHref` (no pinta flecha).
`headerBackMode` / `onHeaderBack` solo aplican en portal/legacy.

**Alta:** `{ label: MODULE_LIST_PATH_LABELS[list], to: listPath }` › `{ label: "Nueva|Nuevo …" }` (2 eslabones).  
**Edición:** `resolveDetailCrumbs` — máx. 3.

```tsx
// Form staff
header={{
  crumbs: [
    { label: "Vehículos", to: "/vehicles" },
    { label: "Editar" },
  ],
  title: "Editar vehículo",
}}

// Wizard staff
header={{
  crumbs: [
    { label: "Vehículos", to: "/vehicles" },
    { label: "Nuevo vehículo" },
  ],
  exitHref: "/vehicles",
  title: "Nuevo vehículo",
}}
```

`InvoiceFormPageShell` acepta `crumbs` (staff, sin Receipt) o `backHref` (legacy).
Tests: `FormPageShell.test.tsx`, `WizardPageShell.test.tsx` (bloques header).

---

## Cómo agregar un nuevo shell

Solo si ningún shell existente aplica (caso reciente: `WorkbenchPageShell`, ADR-0090 —
taxonomía nueva, no extensión de `ListPageShell`).

1. ADR si el shell es transversal. Si cambia la taxonomía de jobs → Evolve en la SoT
   (`design/tlamx/platforms/web/design.md` §4) antes de implementar.
2. Crear `src/shared/ui/page-shells/<NewShell>.tsx` con contrato tipado estricto (props/slots, cero dominio).
3. Implementar loading / empty / error según el job (p. ej. empty por bucket en workbench).
4. Migrar al menos una feature de prueba.
5. Mockup en `src/pages/design-system/sections/PatternsSection.tsx`.
6. Documentar aquí (anatomía, props, ejemplos) y actualizar la skill `design-system`.

---

## Arquitectura del wizard canónico

```
┌─────────────────────────────────────────────────────────────┐
│  *CreatePage (feature)                                       │
│    · WIZARD_STEPS + mapa de campos por paso                  │
│    · formRef + WizardPageShell                               │
│    · mutación / toast solo en éxito o error de API           │
└──────────────────────────┬──────────────────────────────────┘
                           │ formRef
┌──────────────────────────▼──────────────────────────────────┐
│  WizardPageShell                                             │
│    · estado del paso, barra de progreso, navegación          │
│    · valida paso vía formRef.triggerStepValidation           │
│    · submit final vía formRef.requestSubmit                  │
│    · sin toast al fallar Siguiente / click en paso           │
└──────────────────────────┬──────────────────────────────────┘
                           │ renderStep(currentStep)
┌──────────────────────────▼──────────────────────────────────┐
│  *Form (feature)                                             │
│    · RHF + Zod, paneles con aria-hidden                      │
│    · FormValidationSummary tras trigger fallido                │
│    · expone WizardFormRef (useImperativeHandle o hook)       │
└─────────────────────────────────────────────────────────────┘
```

---

## Contrato `WizardFormRef`

Definido en `WizardPageShell.tsx`:

```ts
export interface WizardFormRef {
  triggerStepValidation: (stepIndex: number) => Promise<boolean>;
  requestSubmit: () => void;
}
```

| Método | Responsabilidad |
|--------|-----------------|
| `triggerStepValidation` | `trigger` de los campos del paso (`shouldFocus: true`). Pasos de solo lectura/revisión → `return true`. Opcional: segunda pasada SAT/dominio en el paso que corresponda. |
| `requestSubmit` | Validar pasos previos si aplica y disparar `handleSubmit` de RHF (o lógica equivalente en wizards compuestos). |

### Dos formas de exponer el ref

**A. `useImperativeHandle` en el formulario** (preferido cuando el form es un solo componente):

- `DriverForm`, `VehicleForm`, `BranchForm` — el page pasa `ref={formRef}` al form.

**B. `useWizardFormRef` en la page** (cuando la lógica de validación vive en la page, p. ej. varios sub-formularios):

- `ClientCreatePage`, `TripFormPage` — importar desde `@shared/ui/page-shells/useWizardFormRef` (no desde el barrel `@shared/ui/wizard`).

```ts
const formRef = useRef<WizardFormRef | null>(null);

useWizardFormRef({
  formRef,
  triggerStepValidation: async (stepIndex) => { /* ... */ },
  requestSubmit: () => { /* ... */ },
});
```

`EmployeeFormInner` combina ambos: el form usa `useImperativeHandle` y la page pasa `ref={formRef}` al shell.

---

## Configuración por feature

Co-localizar en la feature (no en `@shared` salvo el shell):

1. **`WIZARD_STEPS`** — array `{ id, title, description }` para `WizardPageShell` (y `WizardSteps`).
2. **Mapa de campos por paso** — p. ej. `DRIVER_CREATE_WIZARD_STEP_FIELDS`, `CLIENT_CREATE_WIZARD_STEP_FIELDS`, `WIZARD_STEP_FIELDS` (viajes en `components/validation.ts`).
3. **Paso de revisión** — último paso sin campos editables; `triggerStepValidation` retorna `true`.

Referencias:

| Módulo | Page | Form / notas |
|--------|------|----------------|
| Conductores | `DriverCreatePage` | `DriverForm` + `DRIVER_CREATE_WIZARD_STEP_FIELDS` |
| Vehículos | `CreateVehiclePage` | `VehicleForm` |
| Sucursales | `BranchCreatePage` | `BranchForm` |
| Clientes | `ClientCreatePage` | `ClientForm` + `ClientAddressForm` (dual ref; SAT en paso domicilio) |
| Empleados | `EmployeeFormPage` | `EmployeeFormInner` + `employeeWizardSteps.ts`; SAT CP31 en paso contacto |
| Viajes | `TripFormPage` | Validadores extra por paso en `validation.ts` |
| Onboarding | `OnboardingPage` | Sin validación por paso (excepción) |

---

## Validación y feedback (matriz)

| Evento | Comportamiento |
|--------|----------------|
| Clic en **Siguiente** o en un paso del stepper | `triggerStepValidation` → si falla: errores inline + `FormValidationSummary` en el form. **Sin toast.** |
| **Confirmar** en paso final | El shell valida pasos `0..n-2`; luego `requestSubmit`. |
| Error de **API** al guardar | Toast destructivo en la page (mutación `onError`). |
| Éxito de **API** | Toast success + navegación al detalle/listado. |

Primitivos: `FieldInlineError`, `FormValidationSummary`, `RHFTextField`, etc. — ver `@shared/ui/form/README.md`.

Tests del shell (sin toast en validación): `WizardPageShell.test.tsx`.

```bash
npm run test -- src/shared/ui/page-shells/WizardPageShell.test.tsx
```

---

## Accesibilidad y copy

- Paneles de pasos no visibles: `aria-hidden={wizardStepIndex !== currentStep}` (o equivalente por paso activo).
- Barra de navegación: etiquetas **Anterior** / **Siguiente** / **Cancelar** con `aria-label` en `WizardNavigationBar`. Con `allowExit={false}` (asistentes obligatorios) se oculta **Cancelar** y el back del header no sale en el primer paso.
- Progreso en wizards modales: `aria-live="polite"` donde aplique (`CatalogImportWizard`).
- `stepsAriaLabel` en `WizardPageShell` cuando el contexto no sea obvio.

---

## Excepciones documentadas

| Caso | Motivo |
|------|--------|
| **Client create** | Dos formularios (`ClientForm` + `ClientAddressForm`); validación SAT en paso de domicilio vía `validateClientAddressFormComplete` / `addressPayloadBridge`. |
| **Trips** | Create y edit usan wizard; validadores adicionales por paso (paradas, carga). |
| **Employees create** | Domicilio personal con SAT en paso de contacto; edit usa `FormPageShell` en `EmployeeEditPage`. |
| **Onboarding** | Pasos informativos; no aplica `WizardFormRef`. |
| **Catalog import** | Wizard en diálogo, no `WizardPageShell`. |

Direcciones SAT: no duplicar reglas del paquete; ADR-0043 y `src/shared/cfdi/addressPayloadBridge.ts`.

---

## Checklist PR (wizard nuevo o refactor)

- [ ] Page usa `WizardPageShell` desde `@shared/ui/page-shells/WizardPageShell` (no `@shared/ui/wizard` en pages).
- [ ] `WIZARD_STEPS` y mapa de campos por paso definidos en la feature.
- [ ] Form expone `WizardFormRef` (`useImperativeHandle` o `useWizardFormRef`).
- [ ] Fallo de paso: `trigger(..., { shouldFocus: true })` + `FormValidationSummary`; **sin toast** en Siguiente.
- [ ] Errores de API solo en mutación (`onError`).
- [ ] Paneles con `aria-hidden`; copy Anterior/Siguiente alineado.
- [ ] Si hay domicilio SAT: segunda pasada vía `addressPayloadBridge` / validadores del paquete.
- [ ] Test de contrato del shell o de `triggerStepValidation` si la lógica es no trivial.

---

## Exports

| Export | Archivo |
|--------|---------|
| `WizardPageShell`, `WizardFormRef` | `WizardPageShell.tsx` |
| `useWizardFormRef` | `useWizardFormRef.ts` |
| Otros shells | `ListPageShell`, `DetailPageShell`, `FormPageShell`, `SettingsPageShell`, `HubPageShell`, `BuilderPageShell`, `WorkbenchPageShell` |

Barrel: `index.ts` (pages pueden importar paths directos al archivo del shell; ambos son válidos en el repo actual).
