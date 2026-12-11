# Geolocalización y mapas (`@shared/geolocation`)

Contrato de implementación para Mapbox y embeds de terceros. Intención (los mapas siguen el
tema; colores desde tokens): SoT `D:\cowork\boeltech\productos\tlamx\design\tlamx\platforms\web\design.md` §5.

Demo viva: `/design-system` → **Mapas + embeds** (admin).

## Mapbox por tema

| Tema resuelto | Style URL (GL) | Static Images (`username/style_id`) |
|---------------|----------------|-------------------------------------|
| `light` | `mapbox://styles/mapbox/streets-v12` | `mapbox/streets-v12` |
| `dark` | `mapbox://styles/mapbox/dark-v11` | `mapbox/dark-v11` |

Módulo: `mapboxStyles.ts` · `resolveMapboxStyle()` / `resolveMapboxStaticStyleId()` ·
hook `useMapboxStyle()` (lee `resolvedTheme` del `ThemeProvider`) · colores: `mapboxThemeColors.ts`.

Flujo al cambiar tema (Mapbox GL):

1. Inicializar el mapa con el estilo del hook (no hardcodear `streets-v12`).
2. `useEffect` dependiente de `mapboxStyle` → `map.setStyle(...)`.
3. En `style.load`, re-aplicar markers, fuentes GeoJSON y capas (`syncMapOverlays`):
   `setStyle()` borra layers y sources.
4. `line-color` y rellenos desde `--chart-1` (`getChartPrimaryColor()`), no `#2563eb`.

Miniaturas Static Images API (`<img>`): usar `resolveMapboxStaticStyleId(resolvedTheme)`
en el path `…/styles/v1/{id}/static/…` y reaccionar a `resolvedTheme` (cambiar `src`).
No hardcodear `streets-v12` ni aplicar `filter: invert` / brightness.

Referencias: `src/shared/ui/address-input/AddressGeolocationMap.tsx` (marker único) ·
`src/features/trips/presentation/components/trip-tracking/TripTrackingMapView.tsx` (ruta + paradas) ·
`ClientAddressDetailView` (miniatura catálogo Clientes / Bodegas).

## Embeds externos (iframes, widgets)

- Contenedor `bg-background` o `bg-muted/30` + `border-border`.
- Respetar `color-scheme` de `html` / `html.dark` (`index.css`).
- Re-montar o reconfigurar el embed cuando cambie `resolvedTheme`.
- Sin estilos inline fijos (`color:#666`) en HTML generado para popups.

## Anti-patrones

- Estilo Mapbox fijo en dark mode (GL `streets-v12` o Static `mapbox/streets-v12`).
- Filtro CSS (`invert` / brightness) sobre una miniatura Static en lugar del style `dark-v11`.
- Colores Tailwind crudos en overlays (`bg-gray-*`, `text-red-600`).
- Olvidar re-sincronizar capas tras `setStyle()`.

## Verificación

- Manual: cambiar tema en Seguimiento de viaje y en formulario de dirección.
- `npm run test:smoke:dark` · `mapboxStyles.test.ts` · `mapboxThemeColors.test.ts`.
