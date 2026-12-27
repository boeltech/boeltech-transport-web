import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";
import { outOfCycleCopy } from "../../copy/outOfCycleCopy";
import {
  useOutOfCycleKind,
  type OutOfCycleKind,
  type OutOfCycleSelection,
} from "../../hooks/useOutOfCycleKind";
import { CHOICE_GRID } from "./choiceGrid";

const copy = outOfCycleCopy.chooser;

const OPTIONS: ReadonlyArray<{ value: OutOfCycleKind; title: string; hint: string }> = [
  { value: "period", ...copy.period },
  { value: "complement", ...copy.complement },
  { value: "reimbursements", ...copy.reimbursements },
  { value: "finiquito", ...copy.finiquito },
];

/** «¿Qué vas a pagar?»: primera pregunta de todo pago fuera de ciclo. */
export function WhatToPayChooser({
  selection,
  disabled = false,
}: {
  selection: OutOfCycleSelection;
  disabled?: boolean;
}) {
  const { kind, change } = useOutOfCycleKind();
  const location = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  const movedHere = Boolean(
    (location.state as { focusOutOfCycleKind?: boolean } | null)?.focusOutOfCycleKind,
  );

  // Cada opción es otra pantalla: sin esto, quien usa teclado pierde el lugar al elegir.
  useEffect(() => {
    if (movedHere) ref.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, [movedHere, kind]);

  return (
    <div ref={ref} data-testid="out-of-cycle-kind">
      <ChoiceCardGroup
        name="out-of-cycle-kind"
        legend={<span className="font-semibold">{copy.legend}</span>}
        value={kind}
        onChange={(next) => change(next, selection)}
        options={OPTIONS}
        columns={2}
        disabled={disabled}
        className={CHOICE_GRID}
      />
    </div>
  );
}
