# Ops UI kit (Boeltech Ops)

Primitivos de **contenido** para la consola platform (única UI `/platform/*`). Scope CSS: `.platform-ops` + tokens `--ops-*` en `../opsTokens.css`.

## Reglas

- Importar desde este barrel (`./ui` o `…/ops/ui`).
- **No** montar `@shared/ui/{card,badge,table,button,sheet,dialog,tabs}` ni page-shells ERP desde `ops/**` fuera de `ops/ui/**` (ESLint error).
- Overlays (`OpsSheet` / `OpsDialog` / `OpsCommandDialog`) portalan a `#ops-portal-root` vía `OpsPortalHost` en `PlatformOpsShell` (hereda tema dark Ops).

## Estado = forma + color (ops-ds 0.2 · POL-04)

Mapeo único en `opsStatusIcons.ts` (`OPS_STATUS_ICON`): ok `CircleCheck` · prueba `Clock` · warn `TriangleAlert` · danger `OctagonX` · neutro `CircleDashed` · notice `Info`. Lo usan sello, badge, `OpsTableStatus`, `OpsAlert`, `OpsFieldError`, el valor de `OpsKpiStrip` con tono (ok/warn/danger; `toneLabel` da el texto accesible) y los contadores de `OpsHoyQueues`; icono `aria-hidden` (el texto nombra el estado).

## Tipografía (ops-ds 0.2 · POL-05)

Roles `ops-type-control` (13.5/500: botones, tabs, nav, menú, ⌘K) y `ops-type-label` (13/500 `ops-fg`: labels, `dt`). `ops-type-caption` (12.5) solo para meta. Mínimo 12 px: en `ops/**` no van tamaños de 11 px ni la utilidad `xs` de Tailwind (usar el rol).

## Primitivos

| Componente | Uso |
|---|---|
| `OpsButton` | `primary` · `outline` · `ghost` · `danger`; texto rol `control` 13.5/500; `loading` conserva variante + spinner (solo `disabled` pasa a muted) |
| `OpsBadge` | tonos `ok` / `warn` / `danger` / `accent` (tinta, no muted) / …; ok/warn/danger llevan icono; `status` lo pone en badges de estado muted/accent |
| `OpsLifecycleSeal` | etapa: ok / warn / danger / trial (tinta) / muted, siempre con icono por significado + tick 3 px |
| `OpsPlanSeal` | código de plan en mono |
| `OpsInput` / `OpsTextarea` / `OpsLabel` | campos en `ops-bg-elevated` + `ops-border-control`; label rol `label` 13/500 en `ops-fg` |
| `OpsSelect*` | select Radix portal ops (sin popover ERP) |
| `OpsAlert` / `OpsFieldError` / `OpsFormErrors` | feedback inline dark |
| `OpsPanel` | superficie densa (sustituye Card light) |
| `OpsTable` | tabla skeleton densas filas |
| `OpsSheet` | drawer lateral |
| `OpsDialog` | confirmación (default `tone="danger"`) |
| `OpsCommand*` | CmdK dark (portal ops) |
| `OpsHint` | ayuda contextual (0.2 · POL-07): tooltip en hover/foco, popover fijo al clic/tap, Escape cierra; `aria-label` «Qué es …» + definición en `aria-describedby`. Definiciones en `opsCopy.glossary`; en KPIs vía `OpsKpiCell.hint` |

Patrones → `ops/patterns/` (`OpsHoyQueues`, `OpsHubHeader`, `OpsTenantRow`, `OpsCollectionsBand`, `OpsAuditLine`, `OpsMoneyTable`, `OpsRiskSheetShell`).
