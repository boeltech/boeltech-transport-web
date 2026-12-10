/**
 * PatternsSection (Fase 3)
 *
 * Documentación viva de los patrones de pantalla del ERP:
 *   - Page shells (List, Detail, Form, Wizard, Settings, Hub, Builder, Workbench)
 *   - Jerarquía tipográfica por shell
 *   - Spacing scale
 *   - Patrón detail-sheet-master-detail (skill canónico)
 *
 * Cada shell se ilustra con un mockup SVG/HTML simplificado + tabla
 * "cuándo usarlo" + ejemplo de import.
 */

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { Badge } from "@shared/ui/badge";
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";

interface ShellSpec {
  name: string;
  description: string;
  whenToUse: string;
  example: string;
  import: string;
}

const SHELLS: readonly ShellSpec[] = [
  {
    name: "ListPageShell",
    description:
      "Header + toolbar (search/filtros/acciones/refresh/viewMode) + results summary + tabla o grid de cards + paginación + empty state",
    whenToUse:
      "Páginas de listado: vehículos, conductores, clientes, viajes, empleados, facturas.",
    example:
      "features/vehicles/presentation/pages/VehicleListPage.tsx",
    import: 'import { ListPageShell } from "@shared/ui/page-shells";',
  },
  {
    name: "DetailPageShell",
    description:
      "Header (staff crumbs | portal back | legacy) + alerts + pre-stats + stats + tabs (count/signal) + content + metadata footer",
    whenToUse:
      "Detalle de entidad. Combina con Sheet contextual + master-detail para sub-recursos (skill detail-sheet-master-detail).",
    example: "features/clients/presentation/pages/ClientDetailPage.tsx",
    import: 'import { DetailPageShell } from "@shared/ui/page-shells";',
  },
  {
    name: "FormPageShell",
    description:
      "Header + loading/notFound states + form sections + actions bar (cancel + submit)",
    whenToUse:
      "Edición simple (no por pasos). Para creación, prefiere WizardPageShell.",
    example: "features/employees/presentation/pages/EmployeeFormPage.tsx",
    import: 'import { FormPageShell } from "@shared/ui/page-shells";',
  },
  {
    name: "WizardPageShell",
    description:
      "Header + WizardSteps + content por paso + nav (anterior/siguiente/revisar/submit). Validación por paso con triggerStepValidation",
    whenToUse:
      "Creación o flows multi-paso. Patrón canónico: viajes (Paso 1/Paso 2/Cargo/Costos/Resumen).",
    example: "features/trips/presentation/pages/create/TripFormPage.tsx",
    import: 'import { WizardPageShell } from "@shared/ui/page-shells";',
  },
  {
    name: "SettingsPageShell",
    description:
      "Wrapper sobre SettingsLayout — sidebar de settings + content area",
    whenToUse:
      "Páginas de configuración: company settings, billing, notifications, integrations, security.",
    example: "features/settings/presentation/pages/GeneralSettingsPage.tsx",
    import: 'import { SettingsPageShell } from "@shared/ui/page-shells";',
  },
  {
    name: "HubPageShell",
    description:
      "Header + readiness chips? + orientation? + actions? + nav tabs? + guide? + children. Oriente y lanza; no edita ni tria colas. Readiness = salud de configuración (≠ Workbench awareness).",
    whenToUse:
      "Landing de módulo de configuración (≥3/5 checklist Hub v2): /finance/compensation. No usar para colas ni Builder.",
    example:
      "features/compensation/presentation/components/CompensationHubLayout.tsx",
    import: 'import { HubPageShell } from "@shared/ui/page-shells";',
  },
  {
    name: "BuilderPageShell",
    description:
      "Header (back + título + description?) + banner? + section nav no lineal + canvas + inspector + footer sticky. Responsive: tabs mobile, inspector en Sheet.",
    whenToUse:
      "Construcción de objetos complejos (≥4/6 checklist ADR-0091): plantillas de compensación, esquemas de facturación. No es Wizard lineal ni Workbench.",
    example:
      "features/compensation/presentation/pages/CompensationSchemeBuilderPage.tsx",
    import: 'import { BuilderPageShell } from "@shared/ui/page-shells";',
  },
  {
    name: "WorkbenchPageShell",
    description:
      "Header + awareness strip (buckets clickables) + toolbar + renderContent() + pagination opcional + related config. Empty/error por bucket en la feature.",
    whenToUse:
      "Centros operativos (≥4/7 checklist ADR-0090): liquidaciones, aprobaciones, dispatch-runs. No ampliar ListPageShell.",
    example:
      "ADR-0090 · migración Settlements/Approvals (Fases 2–3)",
    import: 'import { WorkbenchPageShell } from "@shared/ui/page-shells";',
  },
] as const;

export function PatternsSection() {
  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Page Shells</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Esqueletos estándar que estandarizan el layout de cada tipo de
            pantalla. Las features no implementan layouts ad-hoc — todas
            consumen un shell de <code>@shared/ui/page-shells</code>.
          </p>
        </CardContent>
      </Card>

      {/* Visual mockups */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ShellMockup
          title="ListPageShell"
          render={<ListMockup />}
        />
        <ShellMockup
          title="DetailPageShell"
          render={<DetailMockup />}
        />
        <ShellMockup
          title="FormPageShell"
          render={<FormMockup />}
        />
        <ShellMockup
          title="WizardPageShell"
          render={<WizardMockup />}
        />
        <ShellMockup
          title="WorkbenchPageShell"
          render={<WorkbenchMockup />}
        />
        <ShellMockup
          title="HubPageShell"
          render={<HubMockup />}
        />
        <ShellMockup
          title="BuilderPageShell"
          render={<BuilderMockup />}
        />
      </div>

      {/* Detailed spec table */}
      <Card>
        <CardHeader>
          <CardTitle>Especificaciones</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {SHELLS.map((shell) => (
            <div
              key={shell.name}
              className="space-y-2 border-l-2 border-primary pl-4"
            >
              <div className="flex items-baseline gap-3">
                <h3 className="text-base font-semibold">{shell.name}</h3>
                <Badge variant="info" tone="soft">
                  Shell
                </Badge>
              </div>
              <p className="text-sm">{shell.description}</p>
              <p className="text-xs text-muted-foreground">
                <strong className="text-foreground">Cuándo:</strong>{" "}
                {shell.whenToUse}
              </p>
              <p className="text-xs text-muted-foreground">
                <strong className="text-foreground">Ejemplo:</strong>{" "}
                <code className="font-mono">{shell.example}</code>
              </p>
              <pre className="overflow-x-auto rounded-md bg-muted/40 px-3 py-2 text-xs">
                <code className="font-mono">{shell.import}</code>
              </pre>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* ChoiceCardGroup (propose-ds · ubicaciones) */}
      <ChoiceCardGroupDemo />

      {/* ChartCard pattern (ADR-0045) */}
      <Card>
        <CardHeader>
          <CardTitle>Patrón de visualización (ChartCard)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Cualquier gráfico del ERP se envuelve en{" "}
            <code className="font-mono text-xs">ChartCard</code> y consume
            wrappers <code className="font-mono text-xs">Boeltech*Chart</code>{" "}
            desde <code className="font-mono text-xs">@shared/ui/data-display</code>.
            Las features <strong>nunca</strong> importan{" "}
            <code className="font-mono text-xs">recharts</code> directamente.
          </p>
          <ul className="space-y-2 text-sm">
            <li>
              <strong>Colores:</strong> siempre por token (
              <code className="font-mono text-xs">chart-1..5</code> o semánticos{" "}
              <code className="font-mono text-xs">success/warning/destructive</code>
              ), nunca hex hardcoded.
            </li>
            <li>
              <strong>Estados:</strong>{" "}
              <code className="font-mono text-xs">isLoading</code> obligatorio;{" "}
              <code className="font-mono text-xs">error</code> opcional con mensaje accesible.
            </li>
            <li>
              <strong>Accesibilidad:</strong>{" "}
              <code className="font-mono text-xs">aria-label</code> descriptivo en cada{" "}
              <code className="font-mono text-xs">ChartCard</code>.
            </li>
            <li>
              <strong>Sparkline:</strong> embeber en{" "}
              <code className="font-mono text-xs">StatCard</code> vía prop{" "}
              <code className="font-mono text-xs">trend</code> (sin ChartCard).
            </li>
            <li>
              <strong>Dark mode:</strong> hereda tokens CSS automáticamente; validar light + dark.
            </li>
          </ul>
          <p className="text-xs text-muted-foreground">
            <strong className="text-foreground">Cuándo:</strong> Dashboard, Finanzas,
            detalle de entidad, ai-analysis — cualquier visualización de datos agregados.
          </p>
          <p className="text-xs text-muted-foreground">
            <strong className="text-foreground">Ejemplos en producción:</strong>{" "}
            <code className="font-mono">features/dashboard/presentation/DashboardPage.tsx</code>,{" "}
            <code className="font-mono">features/finance/presentation/components/PerformanceComparisonChart.tsx</code>
          </p>
          <p className="text-xs text-muted-foreground">
            <strong className="text-foreground">Referencia viva:</strong> sección{" "}
            <code className="font-mono">Charts</code> del design system (demos con mock data).
          </p>
          <pre className="overflow-x-auto rounded-md bg-muted/40 px-3 py-2 text-xs">
            <code className="font-mono">{`import {
  ChartCard,
  BoeltechDonutChart,
  BoeltechBarChart,
} from "@shared/ui/data-display";

<ChartCard
  title="Estado de viajes"
  description="Distribución operativa"
  isLoading={isLoading}
  aria-label="Gráfico de dona: estado de viajes"
>
  <BoeltechDonutChart data={data} series={series} />
</ChartCard>`}</code>
          </pre>
        </CardContent>
      </Card>

      {/* Explicit transition action pattern (ADR-0046) */}
      <Card>
        <CardHeader>
          <CardTitle>Patrón operativo — Acción con transición explícita</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Para acciones que cambian estado (paradas, cargas, operaciones de
            seguimiento), el botón muestra <strong>label</strong> + subtexto
            fijo con la transición (<code className="font-mono text-xs">Pendiente → En Tránsito</code>).
            No depender de tooltips ni de color/ícono para comunicar el efecto.
          </p>
          <ul className="space-y-2 text-sm">
            <li>
              <strong>Primitivos:</strong>{" "}
              <code className="font-mono text-xs">StopActionInline</code>,{" "}
              <code className="font-mono text-xs">CargoActionInline</code> + copy
              centralizado en{" "}
              <code className="font-mono text-xs">transitionCopy.ts</code>.
            </li>
            <li>
              <strong>Accesibilidad:</strong>{" "}
              <code className="font-mono text-xs">aria-describedby</code> apunta
              al subtexto de transición.
            </li>
            <li>
              <strong>Contexto:</strong> la acción vive junto a la entidad que
              afecta (parada o carga), no en una barra lateral con botones
              disabled.
            </li>
            <li>
              <strong>Onboarding:</strong> leyendas de state machine visibles por
              defecto, colapsables con{" "}
              <code className="font-mono text-xs">localStorage</code>.
            </li>
          </ul>
          <p className="text-xs text-muted-foreground">
            <strong className="text-foreground">Referencia:</strong>{" "}
            <code className="font-mono">features/trips/presentation/components/TripTrackingTab.tsx</code>{" "}
            (ADR-0046) · doc{" "}
            <code className="font-mono">docs/viajes/tracking-tab-pattern.md</code>
          </p>
          <pre className="overflow-x-auto rounded-md bg-muted/40 px-3 py-2 text-xs">
            <code className="font-mono">{`import { StopActionInline } from "@features/trips/presentation/components/trip-tracking";

<StopActionInline
  label="Registrar salida — Parada 2 · Escala"
  action="depart"
  onClick={() => setDepartureSheetOpen(true)}
/>`}</code>
          </pre>
        </CardContent>
      </Card>

      {/* Typography hierarchy per shell */}
      <Card>
        <CardHeader>
          <CardTitle>Jerarquía tipográfica por shell</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="pb-2 pr-4">Rol</th>
                  <th className="pb-2 pr-4">Token</th>
                  <th className="pb-2 pr-4">Peso</th>
                  <th className="pb-2">Uso</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                <tr>
                  <td className="py-2 pr-4 font-medium">Page title (h1)</td>
                  <td className="py-2 pr-4 font-mono text-xs">text-2xl</td>
                  <td className="py-2 pr-4 font-mono text-xs">font-bold</td>
                  <td className="py-2 text-muted-foreground">
                    Header de cada shell (List/Detail/Form/Wizard)
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Section title (h2)</td>
                  <td className="py-2 pr-4 font-mono text-xs">text-lg</td>
                  <td className="py-2 pr-4 font-mono text-xs">font-semibold</td>
                  <td className="py-2 text-muted-foreground">
                    FormSectionCard, DetailSection
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Card title (h3)</td>
                  <td className="py-2 pr-4 font-mono text-xs">text-base</td>
                  <td className="py-2 pr-4 font-mono text-xs">font-semibold</td>
                  <td className="py-2 text-muted-foreground">CardTitle</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Body</td>
                  <td className="py-2 pr-4 font-mono text-xs">text-sm</td>
                  <td className="py-2 pr-4 font-mono text-xs">font-normal</td>
                  <td className="py-2 text-muted-foreground">
                    Contenido general, labels secundarios
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Description</td>
                  <td className="py-2 pr-4 font-mono text-xs">text-sm</td>
                  <td className="py-2 pr-4 font-mono text-xs">font-normal</td>
                  <td className="py-2 text-muted-foreground">
                    text-muted-foreground bajo titulos
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Caption / metadata</td>
                  <td className="py-2 pr-4 font-mono text-xs">text-xs</td>
                  <td className="py-2 pr-4 font-mono text-xs">font-medium</td>
                  <td className="py-2 text-muted-foreground">
                    Labels uppercase, fechas, IDs
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Data tabular</td>
                  <td className="py-2 pr-4 font-mono text-xs">text-sm</td>
                  <td className="py-2 pr-4 font-mono text-xs">font-mono</td>
                  <td className="py-2 text-muted-foreground">
                    RFC, UUID, totales, claves SAT (tabular-nums automático)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Spacing */}
      <Card>
        <CardHeader>
          <CardTitle>Spacing scale</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Basada en la escala default de Tailwind (4px base). Reglas de
            aplicación por contexto:
          </p>
          <ul className="space-y-2 text-sm">
            <li>
              <strong>Page-level:</strong>{" "}
              <code className="font-mono text-xs">space-y-6</code> entre
              header, toolbar, content y pagination.
            </li>
            <li>
              <strong>Card-level:</strong>{" "}
              <code className="font-mono text-xs">space-y-4</code> entre
              CardHeader y CardContent. <code className="font-mono text-xs">p-6</code>{" "}
              padding interno default.
            </li>
            <li>
              <strong>Form-level:</strong>{" "}
              <code className="font-mono text-xs">space-y-1.5</code> entre
              Label e Input. <code className="font-mono text-xs">space-y-4</code>{" "}
              entre form fields.
            </li>
            <li>
              <strong>Inline / chips:</strong>{" "}
              <code className="font-mono text-xs">gap-2</code>{" "}
              en grupos de botones o badges.
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Master-detail pattern */}
      <Card>
        <CardHeader>
          <CardTitle>Patrón canónico — detail-sheet-master-detail</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Cuando una entidad tiene <strong>edición del padre</strong> y{" "}
            <strong>sub-recursos con CRUD propio</strong>, no usar un form
            full-page para todo. Skill canónico:{" "}
            <code className="font-mono text-xs">
              .agents/skills/detail-sheet-master-detail
            </code>
            .
          </p>
          <div className="rounded-md border bg-muted/20 p-4">
            <MasterDetailMockup />
          </div>
          <div className="space-y-2 text-sm">
            <p>
              <strong>Padre:</strong> editable en un{" "}
              <code className="font-mono text-xs">Sheet</code> contextual desde
              el header del detalle. Un único PUT/PATCH al cerrar con Guardar.
            </p>
            <p>
              <strong>Hijos:</strong> en tab con layout master-detail (lista a
              la izquierda, panel a la derecha). Cada operación
              (POST/PUT/DELETE) se guarda al confirmar — sin "Guardar todo"
              global.
            </p>
            <p>
              <strong>Selección sin efectos:</strong> usar IDs derivados con{" "}
              <code className="font-mono text-xs">useMemo</code>{" "}
              (no <code className="font-mono text-xs">useEffect + setState</code>
              {" "}para cumplir reglas como{" "}
              <code className="font-mono text-xs">react-hooks/set-state-in-effect</code>
              ).
            </p>
            <p>
              <strong>Referencia:</strong>{" "}
              <code className="font-mono text-xs">
                features/clients/presentation/pages/ClientDetailPage.tsx
              </code>
              {" "}+{" "}
              <code className="font-mono text-xs">
                features/clients/presentation/components/ClientAddressMasterDetail.tsx
              </code>
              .
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ===========================================================================
//  Mockup helpers — visualizaciones simplificadas de cada shell
// ===========================================================================

interface ShellMockupProps {
  title: string;
  render: React.ReactNode;
}

function ShellMockup({ title, render }: ShellMockupProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border bg-muted/20 p-3">{render}</div>
      </CardContent>
    </Card>
  );
}

function MockBar({
  className = "",
  width = "100%",
}: {
  className?: string;
  width?: string;
}) {
  return (
    <div
      className={`h-2 rounded bg-muted ${className}`}
      style={{ width }}
    />
  );
}

function ListMockup() {
  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <MockBar width="40%" className="h-3" />
        <div className="h-6 w-20 rounded bg-primary/30" />
      </div>
      {/* Toolbar */}
      <div className="flex gap-2">
        <div className="h-7 flex-1 rounded bg-muted" />
        <div className="h-7 w-20 rounded bg-muted" />
        <div className="h-7 w-7 rounded bg-muted" />
      </div>
      {/* Table rows */}
      <div className="space-y-1.5 pt-1">
        {[80, 65, 90, 70, 85].map((w, i) => (
          <div key={i} className="flex items-center gap-2 rounded bg-card p-2">
            <div className="h-6 w-6 rounded bg-muted" />
            <MockBar width={`${w}%`} />
            <div className="h-4 w-12 rounded-full bg-info-soft" />
          </div>
        ))}
      </div>
      {/* Pagination */}
      <div className="flex justify-center gap-1 pt-1">
        <div className="h-5 w-5 rounded bg-muted" />
        <div className="h-5 w-5 rounded bg-primary/30" />
        <div className="h-5 w-5 rounded bg-muted" />
      </div>
    </div>
  );
}

function DetailMockup() {
  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="h-7 w-7 rounded bg-muted" />
        <MockBar width="50%" className="h-3" />
        <div className="ml-auto h-5 w-16 rounded-full bg-success-soft" />
      </div>
      {/* Pre-stats */}
      <div className="grid grid-cols-3 gap-2 pt-1">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded bg-card p-2">
            <MockBar width="60%" className="mb-1 h-1.5" />
            <MockBar width="40%" className="h-3" />
          </div>
        ))}
      </div>
      {/* Tabs — soft/segmented (canónico; no underline ni primary filled) */}
      <div className="pt-2">
        <div className="inline-flex w-max items-center gap-1 rounded-md border border-border bg-muted p-0.5">
          <div className="h-4 w-12 rounded-sm bg-background shadow-sm ring-1 ring-border/50" />
          <div className="h-4 w-14 rounded-sm bg-transparent" />
          <div className="h-4 w-12 rounded-sm bg-transparent" />
        </div>
      </div>
      {/* Content */}
      <div className="space-y-1.5 pt-1">
        <MockBar width="100%" />
        <MockBar width="80%" />
        <MockBar width="90%" />
      </div>
    </div>
  );
}

function FormMockup() {
  return (
    <div className="space-y-2">
      <MockBar width="40%" className="h-3" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded bg-card p-2.5">
          <MockBar width="30%" className="mb-2 h-2" />
          <div className="space-y-1.5">
            <div className="h-6 rounded bg-muted" />
            <div className="h-6 rounded bg-muted" />
          </div>
        </div>
      ))}
      <div className="flex justify-end gap-2 pt-1">
        <div className="h-7 w-20 rounded bg-muted" />
        <div className="h-7 w-24 rounded bg-primary/40" />
      </div>
    </div>
  );
}

function WizardMockup() {
  return (
    <div className="space-y-2">
      <MockBar width="40%" className="h-3" />
      {/* Steps */}
      <div className="flex items-center gap-1 pt-1">
        {[true, true, false, false, false].map((active, i) => (
          <div key={i} className="flex flex-1 items-center gap-1">
            <div
              className={`h-5 w-5 rounded-full ${
                active ? "bg-primary" : "bg-muted"
              }`}
            />
            {i < 4 && (
              <div
                className={`h-0.5 flex-1 ${
                  active ? "bg-primary" : "bg-muted"
                }`}
              />
            )}
          </div>
        ))}
      </div>
      {/* Card */}
      <div className="rounded bg-card p-2.5">
        <MockBar width="40%" className="mb-2 h-2" />
        <div className="space-y-1.5">
          <div className="h-6 rounded bg-muted" />
          <div className="h-6 rounded bg-muted" />
          <div className="h-12 rounded bg-muted" />
        </div>
      </div>
      {/* Nav */}
      <div className="flex justify-between pt-1">
        <div className="h-7 w-20 rounded bg-muted" />
        <div className="h-7 w-24 rounded bg-primary/40" />
      </div>
    </div>
  );
}

function WorkbenchMockup() {
  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <MockBar width="45%" className="h-3" />
        <div className="h-6 w-24 rounded bg-primary/30" />
      </div>
      {/* Awareness strip (franja unida) */}
      <div className="overflow-hidden rounded-md border bg-card">
        <div className="grid grid-cols-4 divide-x divide-border">
          {[
            { active: true, h: "h-4" },
            { active: false, h: "h-3" },
            { active: false, h: "h-3" },
            { active: false, h: "h-2" },
          ].map((cell, i) => (
            <div
              key={i}
              className={`space-y-1.5 p-2 ${cell.active ? "bg-primary/10" : ""}`}
            >
              <MockBar width="70%" className="h-1.5" />
              <MockBar width="40%" className={cell.h} />
            </div>
          ))}
        </div>
      </div>
      {/* Toolbar */}
      <div className="flex gap-2">
        <div className="h-7 flex-1 rounded bg-muted" />
        <div className="h-7 w-16 rounded bg-muted" />
        <div className="h-7 w-7 rounded bg-muted" />
      </div>
      {/* Work surface */}
      <div className="space-y-1.5 rounded bg-card p-2">
        {[75, 90, 60].map((w, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="h-4 w-4 rounded bg-muted" />
            <MockBar width={`${w}%`} />
            <div className="h-5 w-14 rounded bg-primary/25" />
          </div>
        ))}
      </div>
      {/* Related config */}
      <MockBar width="55%" className="h-1.5 bg-primary/40" />
    </div>
  );
}

function HubMockup() {
  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="space-y-1">
        <MockBar width="55%" className="h-3" />
        <MockBar width="80%" className="h-1.5" />
      </div>
      {/* Readiness chips (configuración — no awareness de Workbench) */}
      <div className="flex flex-wrap gap-1.5">
        {[
          "bg-success/25",
          "bg-warning/25",
          "bg-muted",
          "bg-success/25",
        ].map((tone, i) => (
          <div
            key={i}
            className={`flex h-5 items-center gap-1 rounded border px-1.5 ${tone}`}
          >
            <div className="h-1.5 w-1.5 rounded-full bg-foreground/40" />
            <MockBar width="36px" className="h-1.5" />
          </div>
        ))}
      </div>
      {/* Orientation */}
      <MockBar width="70%" className="h-1.5 bg-primary/30" />
      {/* Nav tabs — soft/segmented (misma familia que Tabs; no primary tint) */}
      <div className="inline-flex w-max items-center gap-1 rounded-md border border-border bg-muted p-0.5">
        <div className="h-5 w-16 rounded-sm bg-background shadow-sm ring-1 ring-border/50" />
        <div className="h-5 w-20 rounded-sm bg-transparent" />
      </div>
      {/* Guide */}
      <div className="rounded border border-dashed p-1.5 space-y-1">
        <MockBar width="40%" className="h-1.5" />
        <div className="flex gap-2">
          <MockBar width="28%" className="h-1.5" />
          <MockBar width="28%" className="h-1.5" />
          <MockBar width="28%" className="h-1.5" />
        </div>
      </div>
      {/* Children */}
      <div className="space-y-1 pt-1">
        <MockBar width="100%" />
        <MockBar width="90%" />
        <MockBar width="95%" />
      </div>
    </div>
  );
}

function BuilderMockup() {
  return (
    <div className="space-y-2">
      {/* Header: back + title + badge + description */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 rounded bg-muted" />
          <MockBar width="45%" className="h-3" />
          <div className="ml-auto h-5 w-14 rounded-full bg-success-soft" />
        </div>
        <MockBar width="70%" className="h-1.5" />
      </div>
      {/* Mobile tabs hint */}
      <div className="flex gap-1 lg:hidden">
        {[true, false, false].map((active, i) => (
          <div
            key={i}
            className={`h-5 flex-1 rounded border ${
              active ? "border-primary bg-primary/10" : "border-transparent bg-muted/40"
            }`}
          />
        ))}
      </div>
      {/* 3-col: nav panel | canvas | inspector */}
      <div className="grid grid-cols-[0.7fr_1.4fr_0.9fr] gap-2 pt-1">
        <div className="space-y-1 rounded-md border bg-muted/30 p-1.5">
          {[
            { active: true, w: "90%" },
            { active: false, w: "75%" },
            { active: false, w: "80%" },
            { active: false, w: "70%" },
          ].map((it, i) => (
            <div
              key={i}
              className={`flex items-center gap-1.5 rounded px-1.5 py-1 ${
                it.active ? "bg-primary/15" : "bg-transparent"
              }`}
            >
              <div
                className={`h-1.5 w-1.5 rounded-full ${
                  i === 0
                    ? "bg-success"
                    : i === 1
                      ? "bg-warning"
                      : "bg-muted-foreground/40"
                }`}
              />
              <MockBar width={it.w} className="h-1.5" />
            </div>
          ))}
        </div>
        <div className="space-y-1.5 p-1">
          <MockBar width="40%" className="mb-1 h-2" />
          <div className="space-y-1.5 rounded border bg-card p-2">
            <div className="h-5 rounded bg-muted" />
            <div className="h-5 rounded bg-muted" />
            <div className="h-10 rounded bg-muted" />
          </div>
        </div>
        <div className="space-y-1.5 rounded border bg-card p-2">
          <MockBar width="50%" className="h-2" />
          <MockBar width="90%" className="h-1.5" />
          <MockBar width="70%" className="h-1.5" />
          <MockBar width="80%" className="h-1.5" />
        </div>
      </div>
      {/* Footer sticky actions */}
      <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background/80 pt-2 backdrop-blur">
        <div className="h-6 w-16 rounded bg-muted" />
        <div className="h-6 w-20 rounded bg-primary/40" />
      </div>
    </div>
  );
}

function ChoiceCardGroupDemo() {
  const [value, setValue] = useState<"shipping" | "billing" | "office">(
    "shipping",
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>ChoiceCardGroup</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Selector de una opción en tarjetas con radio nativo (
          <code className="font-mono text-xs">fieldset</code> /{" "}
          <code className="font-mono text-xs">legend</code>). Propose-ds para
          tipos de ubicación en catálogo (Clientes / Bodegas). Solo tokens
          existentes; sin dependencia Radix nueva.
        </p>
        <ChoiceCardGroup
          name="ds-choice-card-demo"
          legend="Tipo"
          required
          value={value}
          onChange={setValue}
          options={[
            {
              value: "shipping",
              title: "Entrega",
              hint: "Sale en paradas",
            },
            {
              value: "billing",
              title: "Facturación",
              hint: "Domicilio fiscal",
            },
            {
              value: "office",
              title: "Oficina",
              hint: "No sale en viajes",
            },
          ]}
        />
        <pre className="overflow-x-auto rounded-md bg-muted/40 px-3 py-2 text-xs">
          <code className="font-mono">{`import { ChoiceCardGroup } from "@shared/ui/choice-card-group";`}</code>
        </pre>
      </CardContent>
    </Card>
  );
}

function MasterDetailMockup() {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <MockBar width="30%" className="h-3" />
        <div className="h-6 w-24 rounded bg-primary/30" />
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-3 pt-2">
        {/* Master list */}
        <div className="space-y-1.5">
          {[
            { active: false, w: "75%" },
            { active: true, w: "85%" },
            { active: false, w: "65%" },
            { active: false, w: "70%" },
          ].map((it, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 rounded p-2 ${
                it.active ? "bg-primary/15" : "bg-card"
              }`}
            >
              <div className="h-4 w-4 rounded bg-muted" />
              <MockBar width={it.w} />
            </div>
          ))}
        </div>
        {/* Detail panel */}
        <div className="rounded bg-card p-3">
          <MockBar width="50%" className="mb-2 h-3" />
          <div className="space-y-1.5">
            <MockBar width="100%" />
            <MockBar width="80%" />
            <MockBar width="60%" />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <div className="h-6 w-16 rounded bg-muted" />
            <div className="h-6 w-20 rounded bg-primary/30" />
          </div>
        </div>
      </div>
    </div>
  );
}
