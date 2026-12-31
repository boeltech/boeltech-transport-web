/** Lo que necesita quien hace el complemento: en Registrar pago y en su hoja. */
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import type { ComplementData, ComplementDataRow } from "./externalComplementForm";

export function OpsDataRows({ rows }: { rows: readonly ComplementDataRow[] }) {
  return (
    <dl className="m-0 grid grid-cols-[112px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13.5px] sm:grid-cols-[128px_minmax(0,1fr)]">
      {rows.map((r) => (
        // `contents`: cada dato conserva su par sin sacar las columnas de la cuadrícula.
        <div key={r.label} className="contents">
          <dt className="ops-text-muted">{r.label}</dt>
          <dd className={`m-0 [overflow-wrap:anywhere]${r.mono ? " ops-font-mono" : ""}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function OpsExternalComplementData({
  id,
  data,
  testId = "ops-external-complement-data",
}: {
  id?: string;
  data: ComplementData;
  testId?: string;
}) {
  return (
    <div
      id={id}
      className="flex flex-col gap-3 rounded-[3px] border border-[var(--ops-border)] bg-[var(--ops-surface)] p-3"
      data-testid={testId}
    >
      {data.amount === null ? null : (
        <div className="flex flex-col gap-0.5">
          <p className="m-0 text-[13px] font-semibold">{opsExternalComplementCopy.data.amount}</p>
          <p className="ops-font-mono m-0 text-[20px] font-semibold leading-[1.3]">{data.amount}</p>
          {data.deposit ? <p className="m-0 text-[13px]">{data.deposit}</p> : null}
        </div>
      )}
      {data.groups.map((group) => (
        <div
          key={`${group.folio ?? ""}${group.title}`}
          className="flex flex-col gap-1.5 border-t border-[var(--ops-border-subtle)] pt-3 first:border-t-0 first:pt-0"
        >
          <p className="m-0 break-words text-[13px] font-semibold">
            {group.folio ? (
              <>
                <span className="ops-font-mono whitespace-nowrap">{group.folio}</span>{" "}
                <span className="ops-text-muted font-normal">· {group.title}</span>
              </>
            ) : (
              group.title
            )}
          </p>
          <OpsDataRows rows={group.rows} />
        </div>
      ))}
    </div>
  );
}
