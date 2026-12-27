import { Link } from "react-router-dom";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { roundCents } from "../../../domain/settlementTotals";
import { useDriverAdvances } from "../../../application/hooks";
import { settlementsAdvancesPath } from "../../../application/settlementsRoutes";
import { outOfCycleCopy } from "../../copy/outOfCycleCopy";

const copy = outOfCycleCopy.complement.summary;

/** Finiquito: los saldos abiertos se muestran, no se descuentan. */
export function OpenBalancesNote({ employeeId }: { employeeId: string }) {
  const params = { employeeId, pageSize: 100 };
  const delivered = useDriverAdvances(
    { ...params, status: "disbursed" },
    { enabled: Boolean(employeeId) },
  );
  const partial = useDriverAdvances(
    { ...params, status: "partially_applied" },
    { enabled: Boolean(employeeId) },
  );
  if (!employeeId || delivered.isLoading || partial.isLoading) return null;
  if (!delivered.data || !partial.data) return <li>{copy.openBalancesError}</li>;

  const total = roundCents(
    [...delivered.data.data, ...partial.data.data].reduce(
      (sum, advance) => sum + (advance.availableBalance ?? advance.balanceRemaining),
      0,
    ),
  );
  if (total <= 0) return <li>{copy.noOpenBalances}</li>;
  return (
    <li data-testid="complement-open-balances">
      {copy.openBalances(formatMxCurrency(total))}{" "}
      <Link
        to={settlementsAdvancesPath({ employeeId })}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {copy.viewAdvances}
      </Link>
    </li>
  );
}
