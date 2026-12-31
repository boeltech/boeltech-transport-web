import type { ReactNode } from "react";

import { SheetFooter } from "@shared/ui/sheet";

import { stopTimesCopy as copy } from "../../copy/tripDetail/stopTimesCopy";
import {
  STOP_TIME_SHEET_BUTTONS_CLASS,
  STOP_TIME_SHEET_FOOTER_CLASS,
  STOP_TIME_STAMPING_ID,
} from "./stopTimeSheetLayout";

/** Pie fijo. Si se está timbrando, dice por qué el botón no se puede usar. */
export function StopTimeSheetFooter({
  stamping,
  children,
}: {
  stamping: boolean;
  children: ReactNode;
}) {
  return (
    <div className={STOP_TIME_SHEET_FOOTER_CLASS}>
      {stamping ? (
        <p
          id={STOP_TIME_STAMPING_ID}
          role="status"
          className="text-sm text-foreground"
        >
          {copy.stamping}
        </p>
      ) : null}
      <SheetFooter className={STOP_TIME_SHEET_BUTTONS_CLASS}>
        {children}
      </SheetFooter>
    </div>
  );
}
