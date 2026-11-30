import { opsProductCopy } from "./opsProductCopy";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OpsAlert } from "./ui/OpsAlert";
import { OpsButton } from "./ui/OpsButton";
import {
  OpsSelect,
  OpsSelectContent,
  OpsSelectItem,
  OpsSelectTrigger,
  OpsSelectValue,
} from "./ui/OpsSelect";

const ALL = "__all__";

/**
 * `ProductScopeSelect` (X8): selector de alcance en la topbar, persistente por
 * operador. Sin provider (tests de chrome aislados) no se pinta.
 */
export function OpsProductScopeSelect({
  className,
}: {
  /** Contenedor (p. ej. `hidden sm:block` en la topbar; el sheet móvil lo muestra). */
  className?: string;
}) {
  const ctx = useOpsProductScope();
  if (!ctx) return null;
  const { products, scope, setScope } = ctx;

  return (
    <div className={className}>
    <OpsSelect
      value={scope ?? ALL}
      onValueChange={(value) => setScope(value === ALL ? null : value)}
    >
      <OpsSelectTrigger
        className="h-8 w-auto min-w-[10rem] ops-type-control"
        aria-label={opsProductCopy.scope.triggerAria}
        data-testid="ops-product-scope-trigger"
      >
        <span className="ops-text-muted hidden md:inline">
          {opsProductCopy.scope.label}:
        </span>
        <OpsSelectValue />
      </OpsSelectTrigger>
      <OpsSelectContent align="end">
        <OpsSelectItem value={ALL}>{opsProductCopy.scope.all}</OpsSelectItem>
        {products.map((p) => (
          <OpsSelectItem key={p.code} value={p.code}>
            {p.name}
          </OpsSelectItem>
        ))}
      </OpsSelectContent>
    </OpsSelect>
    </div>
  );
}

/**
 * Aviso «Mostrando solo …» cuando hay alcance (X8). Sin `counts` es el aviso genérico del
 * shell; con `counts` (lista de Cuentas, V4 F-5) dice «N de M cuentas». `showNotice=false`
 * deja solo el error de guardado (la página pinta su propio aviso).
 */
export function OpsProductScopeNotice({
  counts,
  showNotice = true,
}: {
  counts?: { shown: number; total: number };
  showNotice?: boolean;
} = {}) {
  const ctx = useOpsProductScope();
  if (!ctx) return null;
  const { setScope, saveFailed } = ctx;
  const scopeProduct = showNotice ? ctx.scopeProduct : null;

  return (
    <>
      {saveFailed ? (
        <div className="mb-2" data-testid="ops-product-scope-error">
          <OpsAlert tone="warn">{opsProductCopy.scope.saveError}</OpsAlert>
        </div>
      ) : null}
      {scopeProduct ? (
        <div className="mb-3" data-testid="ops-product-scope-notice">
          <OpsAlert tone="notice">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {counts
                  ? opsProductCopy.scope.noticeWithCounts(scopeProduct.name, counts.shown, counts.total)
                  : opsProductCopy.scope.notice(scopeProduct.name)}
              </span>
              <OpsButton variant="ghost" size="sm" onClick={() => setScope(null)}>
                {opsProductCopy.scope.showAll}
              </OpsButton>
            </div>
          </OpsAlert>
        </div>
      ) : null}
    </>
  );
}
