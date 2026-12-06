import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { resolveTariffDetailLegacyRedirect } from "../../application/compensationRoutes";
import { TariffDetailPage } from "./TariffDetailPage";

/**
 * `/finance/operator-payments/tariffs/:id`: la ficha de la tarifa (addendum ADR-0085 F8,
 * PRD D11). Los enlaces viejos con `?configure=true` o `?assign=` siguen yendo al builder
 * o al lote de la lista.
 */
export function CompensationTemplateDetailRedirect() {
  const { id = "" } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const search = searchParams.toString();
  const target = resolveTariffDetailLegacyRedirect(id, search ? `?${search}` : "");
  if (target) return <Navigate to={target} replace />;
  return <TariffDetailPage key={id} templateId={id} />;
}
