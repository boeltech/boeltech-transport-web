/** Un registro, tres lecturas. `landingScroll.ts` alumbra la zona que se lee. */
import { landingCopy } from "./landingCopy";
import {
  FREIGHT,
  LEFTOVER,
  landingExample,
  minus,
  pesos,
} from "./landingExample";
import { SplitTitle } from "./LandingTripPieces";

const { readings, account } = landingCopy;
const { trip, invoice, settlement } = landingExample;

type ReadingRow = { label: string; value: string; strong?: boolean };

const zones: { title: string; question: string; rows: ReadingRow[] }[] = [
  {
    ...readings.operations,
    rows: trip.stops.map((stop) => ({ label: stop.place, value: stop.actual })),
  },
  {
    ...readings.admin,
    rows: [
      {
        label: `${account.sheets.invoice} ${invoice.code}, ${readings.admin.invoice}`,
        value: pesos(invoice.total),
      },
      { label: readings.admin.payment, value: minus(invoice.payment) },
      {
        label: readings.admin.balance,
        value: pesos(invoice.balance),
        strong: true,
      },
      {
        label: readings.admin.settlement,
        value: pesos(settlement.total),
        strong: true,
      },
    ],
  },
  {
    ...readings.management,
    rows: [
      { label: readings.management.freight, value: pesos(FREIGHT) },
      { label: readings.management.cost, value: minus(FREIGHT - LEFTOVER) },
    ],
  },
];

export function LandingReadings() {
  return (
    <section className="landing-lecturas" aria-labelledby="t-lect">
      <h2 data-entra="" id="t-lect">
        <SplitTitle title={readings.title} />
      </h2>
      <div
        data-entra=""
        className="landing-lec"
        role="group"
        aria-label={readings.label}
      >
        <i className="landing-noche" />
        <i className="landing-luz" />
        <div className="landing-lh">
          <b>
            {account.sheets.trip} {trip.code}
          </b>
          <span>{trip.route}</span>
          <span className="landing-lf">{landingCopy.exampleData}</span>
        </div>
        {zones.flatMap((zone, index) => [
          <button
            key={`${zone.title}-pregunta`}
            className={`landing-preg landing-p${index}`}
            type="button"
            aria-pressed={false}
          >
            <b>{zone.title}</b>
            <span>{zone.question}</span>
          </button>,
          <div
            key={`${zone.title}-zona`}
            className={`landing-zona landing-z${index}`}
          >
            <dl className="landing-ren">
              {zone.rows.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.strong ? <b>{row.value}</b> : row.value}</dd>
                </div>
              ))}
            </dl>
            {index === 2 ? (
              <p className="landing-zu">
                <span>{readings.management.leftover}</span>
                <b>{pesos(LEFTOVER)}</b>
              </p>
            ) : null}
          </div>,
        ])}
      </div>
    </section>
  );
}
