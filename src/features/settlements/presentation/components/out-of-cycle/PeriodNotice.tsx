import type { ReactNode } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { toMexicoDayKey } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { PeriodNotice as PeriodNoticeData } from "../../../domain/entities";
import { useSettlementDetail } from "../../../application/hooks";
import { settlementDetailPath } from "../../../application/settlementsRoutes";
import type { PeriodNoun } from "../../copy/externalPaymentsCopy";
import { outOfCycleCopy } from "../../copy/outOfCycleCopy";
import { formatDayWithYear } from "../../utils/payRunFormat";

const copy = outOfCycleCopy.notice;
const TRIPS_LISTED = 3;

export interface PeriodNoticeProps {
  tone: "info" | "warning";
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  testId?: string;
}

/** El único aviso de «Un periodo»; quién gana lo decide la página. */
export function PeriodNotice({ tone, title, children, action, testId }: PeriodNoticeProps) {
  const Icon = tone === "warning" ? AlertTriangle : Info;
  return (
    <div data-testid="period-notice">
      <Alert
        variant={tone}
        data-testid={testId}
        className="[&>svg]:mt-0.5 [&>svg]:self-start"
      >
        <Icon aria-hidden />
        <div className="space-y-2">
          <div className="space-y-1">
            {title ? <AlertTitle className="mb-0 leading-snug">{title}</AlertTitle> : null}
            <AlertDescription>{children}</AlertDescription>
          </div>
          {action ? <div className="flex flex-wrap gap-2 text-foreground">{action}</div> : null}
        </div>
      </Alert>
    </div>
  );
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap font-mono tabular-nums">{children}</span>;
}

/** Semana ya pagada o con un pago en proceso: ese pago manda y aquí solo va lo que falte. */
export function SettledPeriodNotice({
  code,
  settlement,
  noun,
  pending,
  linkState,
}: {
  code: "already_paid" | "in_process";
  settlement: NonNullable<PeriodNoticeData["settlement"]>;
  noun: PeriodNoun;
  /** Lo que aún se puede pagar aquí; `null` si no se pudo revisar. */
  pending: { tripCodes: readonly string[]; hasExpenses: boolean } | null;
  linkState: { from: string };
}) {
  const paid = code === "already_paid";
  // El aviso trae folio y estado; el importe y la fecha son un extra que puede faltar.
  const { data: detail } = useSettlementDetail(paid ? settlement.id : "");
  const tripCodes = pending?.tripCodes ?? [];
  const listed = tripCodes.slice(0, TRIPS_LISTED).join(", ");
  const more = tripCodes.length - TRIPS_LISTED;
  const missing =
    tripCodes.length > 0
      ? copy.onlyMissingTrips(more > 0 ? `${listed}${copy.moreTrips(more)}` : listed)
      : pending?.hasExpenses
        ? copy.onlyMissingExpenses
        : paid && pending
          ? copy.nothingLeft(noun)
          : null;

  const paidOn = toMexicoDayKey(detail?.disbursedAt);

  return (
    <PeriodNotice
      tone="info"
      testId="settlement-period-settled"
      title={paid ? copy.paidTitle(noun, tripCodes.length) : copy.inProcessTitle(noun)}
      action={
        <Button type="button" size="sm" variant="outline" asChild>
          <Link to={settlementDetailPath(settlement.id)} state={linkState}>
            {paid ? copy.viewPayment : copy.openPayment}
          </Link>
        </Button>
      }
    >
      <p>
        {paid ? (
          <>
            {copy.paidWith} <Mono>{settlement.settlementNumber}</Mono>
            {detail ? (
              <>
                {" "}
                {copy.paidAmount} <Mono>{formatMxCurrency(detail.netAmount)}</Mono>
                {paidOn ? copy.paidOn(formatDayWithYear(paidOn)) : null}
              </>
            ) : null}
            .
          </>
        ) : (
          <>
            <Mono>{settlement.settlementNumber}</Mono> {copy.inProcess(settlement.status)}.
          </>
        )}
        {missing ? ` ${missing}` : null}
      </p>
    </PeriodNotice>
  );
}
