import { useSearchParams } from "react-router-dom";
import { useOutOfCycleKind } from "../hooks/useOutOfCycleKind";
import { SettlementComplementCreatePage } from "./SettlementComplementCreatePage";
import { SettlementCreatePage } from "./SettlementCreatePage";
import { SettlementReimbursementCreatePage } from "./SettlementReimbursementCreatePage";

/** `/finance/settlements/new`: `?kind=` dice qué se paga; sin él, un periodo. */
export function SettlementCreateEntryPage() {
  const [searchParams] = useSearchParams();
  const { kind } = useOutOfCycleKind();
  if (kind === "reimbursements") {
    return <SettlementReimbursementCreatePage key={searchParams.get("employeeId") ?? ""} />;
  }
  if (kind === "complement" || kind === "finiquito") {
    // Misma pantalla para los dos: cambiar entre ellos no borra lo escrito.
    return <SettlementComplementCreatePage motive={kind === "finiquito" ? "finiquito" : null} />;
  }
  return <SettlementCreatePage />;
}
