import { Link } from "react-router-dom";

import { ROLES } from "@shared/constants/roles";
import { useRole } from "@shared/permissions";
import { AlertWithIcon } from "@shared/ui/alert";
import { formatDayMonth } from "@shared/utils/dateUtils";

import { registerCollectionCopy } from "../copy/registerCollectionCopy";
import type {
  PueCollectionTerm,
  PuePaymentFormIssue,
} from "../utils/pueCollectionTerm";

const copy = registerCollectionCopy.pue.paymentForm;

export interface PuePaymentFormAlertProps {
  readonly id: string;
  readonly issue: PuePaymentFormIssue;
  readonly invoiceId: string;
  /** Forma que dice la factura: «03 · Transferencia electrónica de fondos». */
  readonly invoiceFormLabel: string;
  readonly term: PueCollectionTerm;
  readonly from?: string;
}

/** Por qué no se puede registrar el cobro de una PUE, y cómo corregir la factura. */
export function PuePaymentFormAlert({
  id,
  issue,
  invoiceId,
  invoiceFormLabel,
  term,
  from,
}: PuePaymentFormAlertProps) {
  const role = useRole();
  const canSubstitute = role === ROLES.ADMIN || role === ROLES.MANAGER;
  const isUndefined = issue === "undefined";

  return (
    <AlertWithIcon
      id={id}
      variant={isUndefined ? "warning" : "destructive"}
      title={isUndefined ? copy.undefinedTitle : copy.mismatchTitle}
      className="[&>svg]:mt-0.5 [&>svg]:self-start"
    >
      <p>
        {isUndefined
          ? copy.undefinedBody(
              term.deadline ? formatDayMonth(term.deadline) : null,
              term.closed,
            )
          : copy.mismatchBody(invoiceFormLabel)}
      </p>
      <p className="mt-2">
        {canSubstitute ? (
          <Link
            to={`/invoices/${invoiceId}`}
            state={{ ...(from ? { from } : {}), openSubstituteRealForm: true }}
            className="font-medium underline underline-offset-4"
          >
            {copy.substitute}
          </Link>
        ) : (
          copy.askAdmin
        )}
      </p>
    </AlertWithIcon>
  );
}
