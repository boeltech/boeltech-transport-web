/**
 * Piezas del viaje de ejemplo. Se repiten en la escena, los cuadros y el flujo
 * de celular: el mismo dato sale siempre de `landingExample`.
 */
import type { ReactNode } from "react";
import { landingCopy, type LandingSplitTitle } from "./landingCopy";
import { LandingIcon } from "./LandingIcons";
import {
  EXPENSES,
  FREIGHT,
  landingExample,
  minus,
  pesos,
} from "./landingExample";

const { sheets } = landingCopy.account;
const { trip, dates, invoice } = landingExample;

/** «Se reserva **el viaje**»: la segunda parte baja de renglón según el ancho. */
export function SplitTitle({ title }: { title: LandingSplitTitle }) {
  return (
    <>
      {title[0]} <span>{title[1]}</span>
    </>
  );
}

export function Plate({ children }: { children: ReactNode }) {
  return <p className="landing-cu landing-plate">{children}</p>;
}

/** Título del momento, fecha y texto. */
export function Moment({
  index,
  title,
  date,
  body,
  as: Title = "p",
}: {
  index: 0 | 1 | 2;
  title: LandingSplitTitle;
  date: string;
  body: string;
  as?: "p" | "h3";
}) {
  return (
    <div className={`landing-m landing-m${index}`}>
      <Title className="landing-mh">
        <SplitTitle title={title} />
      </Title>
      <div className="landing-lado">
        <Plate>{date}</Plate>
        <p className="landing-tx">{body}</p>
      </div>
    </div>
  );
}

/** Lo que gana el operador: no lleva título, lo dice el letrero. */
export function DriverPay() {
  return (
    <div className="landing-m landing-m3">
      <div className="landing-lado">
        <p className="landing-tx">{landingCopy.account.delivered.body}</p>
      </div>
    </div>
  );
}

/* ---------- Letreros ---------- */

/** Un lugar y su distancia. */
export function RouteSign({ enters = false }: { enters?: boolean }) {
  return (
    <div
      data-entra={enters ? "" : undefined}
      className="landing-sign landing-l-ruta"
    >
      <i className="landing-sign-post" />
      <p className="landing-sign-board">
        <span>{trip.destination}</span>
        <span>{trip.distance}</span>
      </p>
    </div>
  );
}

export function ArrivalSign({
  as: Board = "p",
  enters = false,
}: {
  as?: "p" | "h3";
  enters?: boolean;
}) {
  return (
    <div
      data-entra={enters ? "" : undefined}
      className="landing-sign landing-l-llega"
    >
      <i className="landing-sign-post" />
      <Board className="landing-sign-board">
        <SplitTitle title={landingCopy.account.delivered.title} />
      </Board>
      <p className="landing-plate">{dates.delivered}</p>
    </div>
  );
}

/* ---------- Hojas ---------- */

function SheetHead({ title, status }: { title: string; status?: string }) {
  return (
    <div className="landing-hh">
      <b>{title}</b>
      {status ? <span>{status}</span> : null}
    </div>
  );
}

function Row({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** En celular las cargas se resumen en las paradas y se agrega el flete. */
export function TripSheet({ flow = false }: { flow?: boolean }) {
  return (
    <div className="landing-hoja landing-h-viaje">
      <SheetHead title={`${sheets.trip} ${trip.code}`} />
      <dl className={flow ? "landing-fl" : "landing-fila"}>
        <Row label={sheets.client} value={trip.client} />
        <Row label={sheets.unit} value={trip.unit} />
        <Row label={sheets.driver} value={trip.driver} />
        {flow ? (
          <>
            <Row
              label={sheets.stops}
              value={trip.loads.map((load) => load.place).join(", ")}
            />
            <Row
              className="landing-t"
              label={landingCopy.hero.freight}
              value={pesos(FREIGHT)}
            />
          </>
        ) : (
          trip.loads.map((load) => (
            <Row key={load.place} label={load.place} value={load.weight} />
          ))
        )}
      </dl>
    </div>
  );
}

export function InvoiceSheet({ flow = false }: { flow?: boolean }) {
  return (
    <div className="landing-hoja landing-h-factura">
      <SheetHead
        title={`${sheets.invoice} ${invoice.code}`}
        status={sheets.stamped}
      />
      <dl className={flow ? "landing-fl" : "landing-fila"}>
        <Row label={landingCopy.hero.freight} value={pesos(FREIGHT)} />
        <Row label={sheets.tax} value={`+${pesos(invoice.tax)}`} />
        <Row label={sheets.withheld} value={minus(invoice.withheld)} />
        <Row
          className="landing-t landing-tt"
          label={sheets.total}
          value={pesos(invoice.total)}
        />
      </dl>
      <div className="landing-cp">
        <p>
          <b>{sheets.complement}</b>
        </p>
        <p className={flow ? undefined : "landing-cp2"}>
          {sheets.complementHint}
        </p>
      </div>
    </div>
  );
}

/** Las dos etiquetas van encimadas; `landing-pendiente` elige cuál se ve. */
export function ExpenseStatus() {
  return (
    <span className="landing-est">
      <span className="landing-pe">{sheets.inReview}</span>
      <span className="landing-ap">
        <LandingIcon name="check" />
        {sheets.approved}
      </span>
    </span>
  );
}

/** Los gastos del camino; el pago del operador va aparte. */
export const ROAD_EXPENSES = EXPENSES.filter((expense) => expense.paidBy);

export function ExpensesSheet() {
  return (
    <div className="landing-hoja landing-h-gastos">
      <SheetHead title={sheets.expenses} />
      {ROAD_EXPENSES.map((expense) => (
        <div key={expense.key} className="landing-g">
          <i className={`landing-sw landing-s-${expense.key}`} />
          <span className="landing-gn">
            <b>{expense.label}</b>
            <small>{expense.paidBy}</small>
          </span>
          <span className="landing-gi">{pesos(expense.amount)}</span>
          <ExpenseStatus />
        </div>
      ))}
    </div>
  );
}

/** En celular se recoge la hora planeada. */
export function StopsSheet({ flow = false }: { flow?: boolean }) {
  return (
    <div className="landing-hoja landing-h-entrega">
      <SheetHead title={sheets.tripStops} />
      {flow ? (
        <dl className="landing-fl">
          {trip.stops.map((stop) => (
            <Row key={stop.place} label={stop.place} value={stop.actual} />
          ))}
        </dl>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">{sheets.stop}</th>
              <th scope="col">{sheets.plan}</th>
              <th scope="col" className="landing-r">
                {sheets.actual}
              </th>
            </tr>
          </thead>
          <tbody>
            {trip.stops.map((stop) => (
              <tr key={stop.place}>
                <td>
                  <b>{stop.place}</b>
                </td>
                <td>{stop.plan}</td>
                <td className="landing-r">{stop.actual}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ---------- La cuenta ---------- */

export function Ledger() {
  return (
    <div className="landing-cl">
      <table className="landing-led">
        <thead>
          <tr>
            <th scope="col">{sheets.ledger}</th>
            <th scope="col">
              <span className="landing-sr">{sheets.amount}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <i className="landing-sw landing-s-flete" />
              {landingCopy.hero.freight}
            </td>
            <td className="landing-r">{pesos(FREIGHT)}</td>
          </tr>
          {EXPENSES.map((expense) => (
            <tr key={expense.key}>
              <td>
                <i className={`landing-sw landing-s-${expense.key}`} />
                {expense.label}
                {expense.detail ? <small>{expense.detail}</small> : null}
              </td>
              <td className="landing-r">{minus(expense.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Los gastos sobre la línea del flete, a escala. Comida no alcanza a llevar
 * nombre. Con `amounts` (solo la portada) cada uno dice su importe, y el de
 * Comida queda para el lector: a la vista lo lleva `FoodLabel`.
 */
export function ExpenseBand({
  count = 4,
  amounts = false,
}: {
  count?: 3 | 4;
  amounts?: boolean;
}) {
  return (
    <div className="landing-band">
      {EXPENSES.slice(0, count).map((expense) => (
        <div key={expense.key} className={`landing-seg landing-s-${expense.key}`}>
          {expense.key === "comida" ? null : <b>{expense.label}</b>}
          {!amounts ? null : expense.key === "comida" ? (
            <span className="landing-sr">
              {expense.label} {pesos(expense.amount)}
            </span>
          ) : (
            <span className="landing-monto" data-monto={expense.key}>
              {pesos(expense.amount)}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Rótulo de Comida sobre su franja. Va fuera de `landing-band`, que recorta. */
export function FoodLabel() {
  const { key, label, amount } = EXPENSES.find(
    (expense) => expense.key === "comida",
  )!;
  return (
    <p className="landing-rot" data-monto={key} aria-hidden>
      {label} <b>{pesos(amount)}</b>
    </p>
  );
}

/** En celular la barra no admite texto: los mismos gastos, en una fila. */
export function ExpenseRow() {
  return (
    <dl className="landing-partes">
      {EXPENSES.map((expense) => (
        <div key={expense.key} data-monto={expense.key}>
          <dt>{expense.label}</dt>
          <dd>{pesos(expense.amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FreightLine() {
  return <i className="landing-linea" />;
}

export function AccountIntro({ as: Title }: { as: "p" | "h2" }) {
  const { title, intro } = landingCopy.account;
  return (
    <div className="landing-intro">
      <Title className="landing-ih">{title.join(" ")}</Title>
      <p className="landing-tx">{intro}</p>
    </div>
  );
}

export function CalmNote({ live = false }: { live?: boolean }) {
  const { calm, calmHint } = landingCopy.account.stamped;
  return (
    <div
      className={live ? "landing-calma landing-viva" : "landing-calma"}
      aria-hidden={live || undefined}
    >
      <b>{calm}</b>
      <span>{calmHint}</span>
    </div>
  );
}

export function ExampleNote() {
  return <p className="landing-ej">{landingCopy.exampleData}</p>;
}

export function ClosingNote() {
  return (
    <div className="landing-fin">
      <p className="landing-nota">{landingCopy.account.closing.note}</p>
    </div>
  );
}
