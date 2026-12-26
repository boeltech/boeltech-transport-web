import { useState } from "react";
import { Link } from "react-router-dom";
import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { settlementsPendingOperatorPath } from "../../../application/settlementsRoutes";
import type { PayRunTripsBeforeStartDate } from "../../../domain/payRun";
import { payRunCopy } from "../../copy/payRunCopy";
import { formatDayWithYear } from "../../utils/payRunFormat";

const copy = payRunCopy.tripsBeforeStartDate;
const VISIBLE_OPERATORS = 5;

/** QA-43: viajes sin pagar que no entran al corte por la fecha. Solo informa. */
export function PayRunTripsBeforeStartNotice({
  trips,
  startDate,
}: {
  trips: PayRunTripsBeforeStartDate;
  startDate: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? trips.operators : trips.operators.slice(0, VISIBLE_OPERATORS);
  const remaining = trips.operators.length - VISIBLE_OPERATORS;

  return (
    <Alert variant="info" data-testid="pay-run-trips-before-start">
      <Info aria-hidden />
      <AlertDescription className="space-y-1">
        <p>{copy.text(trips.tripsCount, formatDayWithYear(startDate))}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{copy.seeInPayments}</span>
          {visible.map((operator) => (
            <Link
              key={operator.employeeId}
              to={settlementsPendingOperatorPath(operator)}
              className="font-medium underline underline-offset-4"
            >
              {operator.employeeFullName}
            </Link>
          ))}
          {remaining > 0 ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0 text-sm text-current"
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll ? payRunCopy.table.hideRemaining : copy.remaining(remaining)}
            </Button>
          ) : null}
        </div>
      </AlertDescription>
    </Alert>
  );
}
