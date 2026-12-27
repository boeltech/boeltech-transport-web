/**
 * Portada y escena de la cuenta. En escritorio y tableta es un escenario fijo
 * que `landingScroll.ts` mueve con el scroll; lo que lleva `landing-viva` solo
 * existe ahí y repite, oculto para lectores, lo que `LandingTripAccount` dice en
 * texto. En celular queda solo la portada.
 */
import { landingCopy } from "./landingCopy";
import {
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
  ExpenseRow,
  ExpensesSheet,
  FoodLabel,
  FreightLine,
  InvoiceSheet,
  Ledger,
  Moment,
  ROAD_EXPENSES,
  RouteSign,
  SplitTitle,
  StopsSheet,
  TripSheet,
} from "./LandingTripPieces";

const { hero, account, nav, contact } = landingCopy;
const { dates } = landingExample;

/** Va dos veces, sobre claro y sobre teal; el corte decide cuál se ve. */
function HeroCopy({ twin = false }: { twin?: boolean }) {
  const Title = twin ? "p" : "h1";
  return (
    <div className="landing-copy" aria-hidden={twin || undefined} inert={twin}>
      <Title className="landing-h1">
        <span>{hero.title[0]}</span>{" "}
        <span>
          {hero.title[1]} <i>{hero.title[2]}</i>
        </span>
      </Title>
      <p className="landing-sub">{hero.subtitle}</p>
      <p className="landing-acts">
        <a
          className={twin ? "landing-btn landing-btn--inverse" : "landing-btn"}
          href={`#${contact.id}`}
          data-m="h1"
        >
          {nav.contactSales}
        </a>
        <a className="landing-link" href={`#${account.id}`} data-m="h2">
          {hero.ctaSecondary}
        </a>
      </p>
    </div>
  );
}

function FreightLabel({ className }: { className: string }) {
  return (
    <p className={className}>
      {hero.freight} <b>{pesos(FREIGHT)}</b>
    </p>
  );
}

export function LandingHero() {
  return (
    <div className="landing-pista" id={hero.id}>
      <section className="landing-esc landing-hero" aria-label={hero.label}>
        <div className="landing-base">
          <HeroCopy />
          <div className="landing-viva" aria-hidden>
            <div className="landing-intro">
              <p className="landing-ih">{account.title.join(" ")}</p>
            </div>
            <div className="landing-m landing-m2">
              <p className="landing-mh">
                <SplitTitle title={account.spent.title} />
              </p>
            </div>
            <Ledger />
          </div>
          <FreightLabel className="landing-flete" />
          <ExpenseBand amounts />
          <FreightLine />
          <FoodLabel />
        </div>

        <div className="landing-teal">
          <i className="landing-foto" aria-hidden />
          <HeroCopy twin />
          <p className="landing-ruta">{landingExample.trip.route}</p>
          <div className="landing-viva" aria-hidden>
            <AccountIntro as="p" />
            <Moment
              index={0}
              title={account.booked.title}
              date={dates.booked}
              body={account.booked.body}
            />
            <Moment
              index={1}
              title={account.stamped.title}
              date={dates.stamped}
              body={account.stamped.body}
            />
            <Moment
              index={2}
              title={account.spent.title}
              date={dates.onRoad}
              body={account.spent.body}
            />
            <DriverPay />
            <ClosingNote />
          </div>
          <FreightLine />
          <div className="landing-viva" aria-hidden>
            {ROAD_EXPENSES.map(({ key, label }) => (
              <div key={key} className={`landing-pend landing-p-${key}`}>
                {key === "comida" ? null : <b>{label}</b>}
              </div>
            ))}
          </div>
          <div className="landing-ans">
            <FreightLabel className="landing-ans-flete" />
            <ExpenseRow />
            <p className="landing-lab">
              <span className="landing-l-u">{hero.leftover}</span>
              <span className="landing-l-f landing-viva" aria-hidden>
                {hero.freight}
              </span>
              <span className="landing-l-s landing-viva" aria-hidden>
                {hero.balance}
              </span>
            </p>
            <p className="landing-tq landing-viva" aria-hidden>
              {account.closing.title}
            </p>
            <p className="landing-sr">{pesos(LEFTOVER)}</p>
            <div className="landing-cifra" aria-hidden>
              <span>{pesos(LEFTOVER)}</span>
              <span />
            </div>
            <CalmNote live />
            <ExampleNote />
          </div>
        </div>

        <div className="landing-viva landing-hojas" aria-hidden>
          <RouteSign />
          <ArrivalSign />
          <TripSheet />
          <ExpensesSheet />
          <StopsSheet />
        </div>
        <div className="landing-viva landing-alta" aria-hidden>
          <InvoiceSheet />
        </div>
      </section>
      <span className="landing-ancla" id={account.id} />
    </div>
  );
}
