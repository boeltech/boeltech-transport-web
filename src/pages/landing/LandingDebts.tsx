/** Lo que queda abierto después de entregar: lo que debes, lo que te deben y la cartera. */
import type { CSSProperties } from "react";
import { landingCopy } from "./landingCopy";
import { landingExample, minus, pesos, plus } from "./landingExample";
import { SplitTitle } from "./LandingTripPieces";

const { account, debts, exampleData } = landingCopy;
const { settlement, invoice, receivables } = landingExample;

export function LandingDebts() {
  return (
    <section className="landing-deudas" aria-labelledby="t-deudas">
      <h2 data-entra="" id="t-deudas">
        <SplitTitle title={debts.title} />
      </h2>
      <p className="landing-ejd">{exampleData}</p>

      <div data-entra="" className="landing-deu landing-deu-j">
        <i className="landing-hueco" />
        <div className="landing-dtx">
          <h3>{debts.driver.title}</h3>
          <p>{debts.driver.body}</p>
        </div>
        <dl className="landing-ren">
          <div>
            <dt>{debts.driver.perKm}</dt>
            <dd>{pesos(settlement.perKm)}</dd>
          </div>
          <div>
            <dt>{debts.driver.refund}</dt>
            <dd>{plus(settlement.refund)}</dd>
          </div>
          <div>
            <dt>{debts.driver.advance}</dt>
            <dd>{minus(settlement.advance)}</dd>
          </div>
        </dl>
        <p className="landing-dci">
          <span>{debts.driver.amountLabel}</span>
          <b>{pesos(settlement.total)}</b>
        </p>
      </div>

      <div data-entra="" className="landing-deu landing-deu-m">
        <div className="landing-dtx">
          <h3>{debts.client.title}</h3>
          <p>{debts.client.body}</p>
          <dl className="landing-ren">
            <div>
              <dt>{account.sheets.total}</dt>
              <dd>{pesos(invoice.total)}</dd>
            </div>
            <div>
              <dt>{debts.client.payment}</dt>
              <dd>{minus(invoice.payment)}</dd>
            </div>
          </dl>
        </div>
        <div className="landing-hueco">
          <p className="landing-dci">
            <span>{debts.client.amountLabel}</span>
            <b>{pesos(invoice.balance)}</b>
            <span className="landing-plate">{invoice.due}</span>
          </p>
        </div>
      </div>

      <div data-entra="" className="landing-deu landing-deu-c">
        <div className="landing-dtx">
          <h3>{debts.receivables.title}</h3>
          <p className="landing-dci">
            <span>{debts.receivables.amountLabel}</span>
            <b>{pesos(receivables.total)}</b>
          </p>
        </div>
        <dl className="landing-cart">
          {receivables.aging.map(({ label, amount }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <i
                  className="landing-barra"
                  style={
                    {
                      "--landing-p": (100 * amount) / receivables.total,
                    } as CSSProperties
                  }
                />
                <b>{pesos(amount)}</b>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
