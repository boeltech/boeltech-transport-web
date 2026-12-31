import { Fragment } from "react";

const FOLIO = /([A-Z]{2,}-\d{4}-\d{4,})/;

/** Texto con folios de cobro («TLXC-2611-0012»), que no se parten en dos renglones. */
export function OpsFolioText({ children }: { children: string }) {
  return children.split(FOLIO).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}
