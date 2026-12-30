import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@shared/ui/button";
import { formatDate } from "@shared/utils/dateUtils";
import { SETTLEMENT_STATUS_LABELS } from "../../../domain/enums";
import type { PeriodNotice as PeriodNoticeData } from "../../../domain/entities";
import type { ExternalPeriodDeclarationRef } from "../../../domain/externalPayments";
import {
  settlementCreatePath,
  settlementDetailPath,
  settlementsAgreementsPath,
} from "../../../application/settlementsRoutes";
import { externalPaymentsCopy, type PeriodNoun } from "../../copy/externalPaymentsCopy";
import { hirePeriodCopy } from "../../copy/hirePeriodCopy";
import { outOfCycleCopy } from "../../copy/outOfCycleCopy";
import { payRunCopy } from "../../copy/payRunCopy";
import { settlementsCopy } from "../../copy/settlementsCopy";
import { formatPeriodShort } from "../../utils/payRunFormat";
import type {
  PeriodNotAlignedConflict,
  PeriodPartialOverlapConflict,
} from "../../utils/settlementCreateConflicts";
import { PeriodNotice, SettledPeriodNotice } from "./PeriodNotice";

const copy = settlementsCopy.createPage;
const governanceCopy = settlementsCopy.agreementGovernance;
const declaredCopy = externalPaymentsCopy.declared;

interface TitledNotice {
  title: string;
  body: string;
}

export interface CreatePeriodNoticeProps {
  selection: { employeeId: string; periodStart: string; periodEnd: string };
  noun: PeriodNoun;
  notice: PeriodNoticeData;
  /** 409 del alta: el rango no es un periodo completo. */
  notAligned: PeriodNotAlignedConflict | null;
  onUseAligned: (conflict: PeriodNotAlignedConflict) => void;
  partialOverlap: PeriodPartialOverlapConflict | null;
  /** Solo sin ritmo se puede mover el inicio. */
  onStartOn: ((date: string) => void) | null;
  externalOverlap: ExternalPeriodDeclarationRef | null;
  declaration: ExternalPeriodDeclarationRef | null;
  /** `null` mientras no hay vista previa: no se afirma qué falta. */
  pending: { tripCodes: readonly string[]; hasExpenses: boolean } | null;
  tariff:
    | (TitledNotice & {
        incomplete: boolean;
        offersEmployee: boolean;
        offersReimbursements: boolean;
      })
    | null;
  /** ST-1 · el periodo es anterior al ingreso o se paga por días. */
  hire: string | null;
  salaryBeforeStartDate: string | null;
  templateChange: TitledNotice | null;
  templateSuperseded: TitledNotice | null;
  /** Vigencia de la tarifa aplicada cuando el operador tiene más de una. */
  ambiguousSince: string | null;
  linkState: { from: string };
  backHref: string;
}

function LinkAction({
  to,
  state,
  primary = false,
  children,
}: {
  to: string;
  state?: { from: string };
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Button type="button" size="sm" variant={primary ? "default" : "outline"} asChild>
      <Link to={to} state={state}>
        {children}
      </Link>
    </Button>
  );
}

/** Un periodo puede cumplir varias condiciones a la vez: aquí gana una y las demás callan. */
export function CreatePeriodNotice(props: CreatePeriodNoticeProps) {
  const { selection, noun, notice, notAligned, partialOverlap, tariff, linkState } = props;
  const span = (start: string, end: string) => `${formatDate(start)} – ${formatDate(end)}`;

  if (notAligned) {
    return (
      <PeriodNotice
        tone="warning"
        testId="settlement-period-not-aligned"
        title={copy.periodNotAligned.title}
        action={
          notAligned.suggestedPeriodStart && notAligned.suggestedPeriodEnd ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => props.onUseAligned(notAligned)}
            >
              {copy.periodNotAligned.action}
            </Button>
          ) : null
        }
      >
        <p>
          {copy.periodNotAligned.description(
            span(notAligned.suggestedPeriodStart, notAligned.suggestedPeriodEnd),
          )}
        </p>
      </PeriodNotice>
    );
  }

  if (partialOverlap) {
    const { onStartOn } = props;
    const describe = onStartOn
      ? copy.periodicBlock.partialDescription
      : copy.periodicBlock.partialDescriptionNoSuggestion;
    return (
      <PeriodNotice
        tone="warning"
        title={copy.periodicBlock.partialTitle}
        action={
          <>
            {onStartOn ? (
              <Button
                type="button"
                size="sm"
                onClick={() => onStartOn(partialOverlap.suggestedPeriodStart)}
              >
                {copy.periodicBlock.startOnAction(formatDate(partialOverlap.suggestedPeriodStart))}
              </Button>
            ) : null}
            {partialOverlap.settlementId ? (
              <LinkAction to={settlementDetailPath(partialOverlap.settlementId)} state={linkState}>
                {copy.periodicBlock.viewSettlementAction(partialOverlap.settlementNumber)}
              </LinkAction>
            ) : null}
          </>
        }
      >
        <p>
          {describe(
            partialOverlap.settlementNumber,
            SETTLEMENT_STATUS_LABELS[partialOverlap.status] ?? partialOverlap.status,
            span(partialOverlap.periodStart, partialOverlap.periodEnd),
          )}
        </p>
      </PeriodNotice>
    );
  }

  if ((notice.code === "already_paid" || notice.code === "in_process") && notice.settlement) {
    return (
      <SettledPeriodNotice
        code={notice.code}
        settlement={notice.settlement}
        noun={noun}
        pending={props.pending}
        linkState={linkState}
      />
    );
  }

  if (props.externalOverlap) {
    return (
      <PeriodNotice
        tone="warning"
        testId="settlement-period-partial-external"
        title={declaredCopy.partialTitle}
      >
        <p>
          {declaredCopy.partialBody(
            formatPeriodShort(props.externalOverlap.periodStart, props.externalOverlap.periodEnd),
          )}
        </p>
      </PeriodNotice>
    );
  }

  if (props.declaration) {
    const { covers, createdAt, createdByName } = props.declaration;
    return (
      <PeriodNotice
        tone="info"
        testId="settlement-period-paid-outside"
        title={outOfCycleCopy.notice.paidOutsideTitle(noun)}
      >
        <p>
          {declaredCopy.notInPayment(externalPaymentsCopy.conceptList(covers))}
          {createdAt ? ` ${declaredCopy.by(createdByName, formatDate(createdAt))}` : null}
        </p>
      </PeriodNotice>
    );
  }

  if (tariff) {
    return (
      <PeriodNotice
        tone="warning"
        title={tariff.title}
        action={
          <>
            <LinkAction primary to={settlementsAgreementsPath(selection)} state={linkState}>
              {tariff.incomplete
                ? copy.empty.configureIncompleteCompensationAction
                : copy.empty.configureCompensationAction}
            </LinkAction>
            {tariff.offersEmployee ? (
              <LinkAction to={`/employees/${selection.employeeId}/edit`} state={linkState}>
                {copy.empty.configureEmployeeSalaryAction}
              </LinkAction>
            ) : null}
            {tariff.offersReimbursements ? (
              <LinkAction
                to={settlementCreatePath({
                  kind: "reimbursements",
                  employeeId: selection.employeeId,
                })}
                state={{ from: props.backHref }}
              >
                {settlementsCopy.reimbursements.createAction}
              </LinkAction>
            ) : null}
          </>
        }
      >
        <p>{tariff.body}</p>
      </PeriodNotice>
    );
  }

  if (props.hire) {
    return (
      <PeriodNotice
        tone="info"
        testId="settlement-period-hire"
        action={
          <LinkAction to={`/employees/${selection.employeeId}`} state={linkState}>
            {payRunCopy.panel.seeEmployee}
          </LinkAction>
        }
      >
        <p>
          {props.hire} {hirePeriodCopy.fixDate}
        </p>
      </PeriodNotice>
    );
  }

  if (props.salaryBeforeStartDate) {
    return (
      <PeriodNotice tone="warning" testId="settlement-salary-before-start-date">
        <p>{props.salaryBeforeStartDate}</p>
      </PeriodNotice>
    );
  }

  const template = props.templateChange ?? props.templateSuperseded;
  if (template) {
    return (
      <PeriodNotice
        tone="warning"
        testId={
          props.templateChange
            ? "settlement-template-change-alert"
            : "settlement-template-superseded-alert"
        }
        title={template.title}
      >
        <p>{template.body}</p>
      </PeriodNotice>
    );
  }

  if (props.ambiguousSince) {
    return (
      <PeriodNotice
        tone="warning"
        title={governanceCopy.settlementAmbiguityTitle}
        action={
          <LinkAction to={settlementsAgreementsPath(selection)} state={linkState}>
            {governanceCopy.reviewAgreementsAction}
          </LinkAction>
        }
      >
        <p>
          {governanceCopy.settlementAmbiguityDescriptionPrefix} {formatDate(props.ambiguousSince)}
          {governanceCopy.settlementAmbiguityDescriptionSuffix}
        </p>
      </PeriodNotice>
    );
  }

  return null;
}
