/**
 * Ruta legacy `/finance/dispatch/period` → tercer tab del workbench (A1-18).
 * La ruta se conserva para deep-links y redirects F6.
 */

import { Navigate, useLocation } from "react-router-dom";
import { FINANCE_DISPATCH_PATH } from "../../application/financeRoutes";

export function FinanceDispatchPeriodPage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set("tab", "period");
  const qs = params.toString();
  return (
    <Navigate
      to={`${FINANCE_DISPATCH_PATH}?${qs}`}
      replace
      state={location.state}
    />
  );
}
