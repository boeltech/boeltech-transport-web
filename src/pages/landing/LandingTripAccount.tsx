/**
 * «Así se hace la cuenta», en texto. `landing-cuadros` son los cinco momentos
 * apilados: se ven cuando la escena no cabe o hay movimiento reducido, y si no,
 * quedan solo para lectores de pantalla. `landing-flow` es la versión de
 * celular, donde el flete es el alto ($36 por px).
 */
import type { CSSProperties } from "react";
import { landingCopy } from "./landingCopy";
import {
  BALANCES,
  EXPENSES,
  FREIGHT,
  LEFTOVER,
  landingExample,
  pesos,
} from "./landingExample";
import {
  AccountIntro,
  ArrivalSign,
  CalmNote,
  ClosingNote,
  DriverPay,
  ExampleNote,
  ExpenseBand,
  ExpenseStatus,
  ExpensesSheet,
  FreightLine,
  InvoiceSheet,
  Ledger,
  Moment,
  Plate,
  ROAD_EXPENSES,
  RouteSign,
  SplitTitle,
  StopsSheet,
  TripSheet,
} from "./LandingTripPieces";

const { account, hero } = landingCopy;
const { dates } = landingExample;

export function LandingTripAccount() {
  return (
    <section className="landing-cuenta" aria-label={account.title.join(" ")}>
      <AccountFrames />
      <AccountFlow />
    </section>
  );
}

/**
 * La cifra apretada hasta el borde. `wdth` es el ancho de letra para 1440 px;
 * el controlador lo ajusta al ancho real.
 */
function Figure({ value, wdth }: { value: number; wdth: number }) {
  return (
    <>
      <p className="landing-sr">{pesos(value)}</p>
      <div
        className="landing-cifra"
        aria-hidden
        data-saldo={pesos(value)}
        style={{ fontStretch: `${wdth}%` }}
      >
        <span>{pesos(value)}</span>
        <span />
      </div>
    </>
  );
}

function FigureLabel({ children }: { children: string }) {
  return (
    <p className="landing-lab">
      <span>{children}</span>
    </p>
  );
}

/** `data-corte`: cuántos gastos ya bajaron. */
function AccountFrames() {
  return (
    <div className="landing-cuadros">
      <article className="landing-esc landing-q landing-q-reserva" data-corte="0">
        <div className="landing-base">
          <FreightLine />
        </div>
        <div className="landing-teal">
          <AccountIntro as="h2" />
          <Moment
            as="h3"
            index={0}
            title={account.booked.title}
            date={dates.booked}
            body={account.booked.body}
          />
          <FreightLine />
          <div className="landing-ans">
            <FigureLabel>{hero.freight}</FigureLabel>
            <Figure value={FREIGHT} wdth={150} />
            <ExampleNote />
          </div>
        </div>
        <div className="landing-hojas">
          <RouteSign />
          <TripSheet />
        </div>
      </article>

      <article
        className="landing-esc landing-q landing-q-timbrado"
        data-corte="0"
      >
        <div className="landing-base">
          <FreightLine />
        </div>
        <div className="landing-teal">
          <Moment
            as="h3"
            index={1}
            title={account.stamped.title}
            date={dates.stamped}
            body={account.stamped.body}
          />
          <FreightLine />
          <div className="landing-ans">
            <CalmNote />
            <ExampleNote />
          </div>
        </div>
        <div className="landing-alta">
          <InvoiceSheet />
        </div>
      </article>

      <article className="landing-esc landing-q landing-q-gastos" data-corte="3">
        <div className="landing-base">
          <div className="landing-m landing-m2" aria-hidden>
            <p className="landing-mh">
              <SplitTitle title={account.spent.title} />
            </p>
          </div>
          <ExpenseBand count={3} />
          <FreightLine />
        </div>
        <div className="landing-teal">
          <Moment
            as="h3"
            index={2}
            title={account.spent.title}
            date={dates.onRoad}
            body={account.spent.body}
          />
          <FreightLine />
          <div className="landing-ans">
            <FigureLabel>{hero.balance}</FigureLabel>
            <Figure value={BALANCES[3]} wdth={76} />
            <ExampleNote />
          </div>
        </div>
        <div className="landing-hojas">
          <ExpensesSheet />
        </div>
      </article>

      <article
        className="landing-esc landing-q landing-q-entrega"
        data-corte="4"
      >
        <div className="landing-base">
          <ExpenseBand />
          <FreightLine />
        </div>
        <div className="landing-hojas landing-cartel">
          <ArrivalSign as="h3" />
        </div>
        <div className="landing-teal">
          <DriverPay />
          <FreightLine />
          <div className="landing-ans">
            <FigureLabel>{hero.balance}</FigureLabel>
            <Figure value={LEFTOVER} wdth={57} />
          </div>
        </div>
        <div className="landing-hojas">
          <StopsSheet />
        </div>
      </article>

      <article className="landing-esc landing-q landing-q-cierre" data-corte="4">
        <div className="landing-base">
          <Ledger />
          <ExpenseBand />
          <FreightLine />
        </div>
        <div className="landing-teal">
          <ClosingNote />
          <FreightLine />
          <div className="landing-ans">
            <h3 className="landing-tq">{account.closing.title}</h3>
            <Figure value={LEFTOVER} wdth={57} />
            <ExampleNote />
          </div>
        </div>
      </article>
    </div>
  );
}

/** Alto a escala del importe. */
const toScale = (amount: number) => ({ "--landing-v": amount }) as CSSProperties;

function FlowAmount({ amount, balance }: { amount: number; balance: number }) {
  return (
    <p className="landing-bz">
      <b className="landing-ba">{pesos(amount)}</b>
      <span className="landing-bs">
        {hero.balance} <b>{pesos(balance)}</b>
      </span>
    </p>
  );
}

function AccountFlow() {
  const driver = EXPENSES[3];
  return (
    <div className="landing-flow">
      <div className="landing-f-teal">
        <h2>
          <SplitTitle title={account.title} />
        </h2>
        <p className="landing-tx">{account.intro}</p>
        <article>
          <h3>{account.booked.title.join(" ")}</h3>
          <Plate>{dates.booked}</Plate>
          <p className="landing-tx">{account.booked.body}</p>
          <RouteSign enters />
          <TripSheet flow />
        </article>
        <article>
          <h3>{account.stamped.title.join(" ")}</h3>
          <Plate>{dates.stamped}</Plate>
          <p className="landing-tx">{account.stamped.body}</p>
          <InvoiceSheet flow />
        </article>
      </div>

      <div className="landing-f-can">
        <article>
          <h3>
            <SplitTitle title={account.spent.title} />
          </h3>
          <Plate>{dates.onRoad}</Plate>
          <p className="landing-tx">{account.spent.body}</p>
        </article>
        {ROAD_EXPENSES.map((expense, index) => {
          const content = (
            <>
              <p className="landing-bh">
                <b>{expense.label}</b>
                <ExpenseStatus />
              </p>
              <p className="landing-bd">
                {expense.paidBy?.replaceAll(" ", "\u00a0")}
              </p>
              <FlowAmount
                amount={expense.amount}
                balance={BALANCES[index + 1]}
              />
            </>
          );
          return (
            <div
              key={expense.key}
              className={`landing-bl landing-b-${expense.key}`}
              style={toScale(expense.amount)}
            >
              {expense.key === "comida" ? (
                // Su alto a escala no alcanza para el texto: va una cinta
                <>
                  <i className="landing-cinta" />
                  <div className="landing-bt">{content}</div>
                </>
              ) : (
                content
              )}
            </div>
          );
        })}
        <article>
          <ArrivalSign as="h3" enters />
          <p className="landing-tx landing-tras">{account.delivered.body}</p>
          <StopsSheet flow />
        </article>
        <div
          className="landing-bl landing-b-operador"
          style={toScale(driver.amount)}
        >
          <p className="landing-bh">
            <b>{driver.label}</b>
          </p>
          <FlowAmount amount={driver.amount} balance={LEFTOVER} />
        </div>
      </div>

      <div className="landing-f-fin" style={toScale(LEFTOVER)}>
        <h3>
          {account.closing.title}{" "}
          <span className="landing-fq">{pesos(LEFTOVER)}</span>
        </h3>
        <p className="landing-tx">{account.closing.note}</p>
        <ExampleNote />
      </div>

      {/* Saldo que acompaña al bajar */}
      <div className="landing-dock" aria-hidden>
        {EXPENSES.map((expense) => (
          <i
            key={expense.key}
            className={`landing-dk landing-s-${expense.key}`}
          />
        ))}
        <div className="landing-dt">
          <p>{hero.balance}</p>
          <div className="landing-cifra">
            <span>{pesos(FREIGHT)}</span>
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}
