import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import type { PlatformProduct } from "../../domain/productScope";
import {
  usePlatformOperatorPreferences,
  usePlatformProducts,
  useUpdatePlatformOperatorPreferences,
} from "../../application/hooks/usePlatformProductScope";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";

export interface OpsProductScopeValue {
  products: PlatformProduct[];
  /** null = todos los productos. */
  scope: string | null;
  scopeProduct: PlatformProduct | null;
  setScope: (code: string | null) => void;
  saveFailed: boolean;
}

const OpsProductScopeContext = createContext<OpsProductScopeValue | null>(null);

/**
 * X8 — alcance por producto persistido por operador (PUT /platform/me/preferences).
 * Filtra vistas transversales; no cambia el chrome. Si la API no responde, usa el
 * manifiesto local y «Todos los productos».
 */
export function OpsProductScopeProvider({ children }: { children: ReactNode }) {
  const productsQuery = usePlatformProducts();
  const prefsQuery = usePlatformOperatorPreferences();
  const update = useUpdatePlatformOperatorPreferences();

  const products = productsQuery.data?.length
    ? productsQuery.data
    : OPS_PRODUCT_FALLBACK;
  const stored = prefsQuery.data?.productScope ?? null;
  const scopeProduct = stored
    ? (products.find((p) => p.code === stored) ?? null)
    : null;
  const scope = scopeProduct?.code ?? null;
  const { mutate } = update;

  const setScope = useCallback(
    (code: string | null) => {
      mutate({ productScope: code });
    },
    [mutate],
  );

  const value = useMemo<OpsProductScopeValue>(
    () => ({
      products,
      scope,
      scopeProduct,
      setScope,
      saveFailed: update.isError,
    }),
    [products, scope, scopeProduct, setScope, update.isError],
  );

  return (
    <OpsProductScopeContext.Provider value={value}>
      {children}
    </OpsProductScopeContext.Provider>
  );
}

/** null fuera del provider (p. ej. tests de chrome aislados). */
export function useOpsProductScope(): OpsProductScopeValue | null {
  return useContext(OpsProductScopeContext);
}
