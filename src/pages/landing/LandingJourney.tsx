/**
 * «Un viaje, de la salida al cobro» y «Lo que revisas cada semana».
 * Los fragmentos del producto son ilustración: el texto de al lado dice lo
 * mismo, así que no se anuncian al lector de pantalla.
 */
import { landingCopy } from "./landingCopy";

type Tone = "ok" | "info" | "warn";

function Status({ tone, children }: { tone: Tone; children: string }) {
  return (
    <span className="landing-status" data-tone={tone}>
      {children}
    </span>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="landing-ui-row">
      <span>
        {label}
        <small>{hint}</small>
      </span>
      {children}
    </div>
  );
}

export function LandingJourney() {
  const { journey } = landingCopy;
  const { trip } = journey;

  return (
    <section id={journey.id} className="landing-section">
      <div className="landing-shell">
        <div className="landing-section-head">
          <h2>{journey.title}</h2>
          <p>{journey.subtitle}</p>
        </div>

        <div className="landing-journey">
          <ol className="landing-stops">
            {journey.steps.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>

          <div className="landing-ui" aria-hidden>
            <div className="landing-ui-head">
              <p className="landing-ui-code">
                {trip.code} <Status tone="info">{trip.status}</Status>
              </p>
              <p className="landing-ui-muted">{trip.client}</p>
            </div>
            <div className="landing-track">
              {trip.stops.map((stop) => (
                <div key={stop.place}>
                  <b>{stop.place}</b>
                  {stop.time}
                </div>
              ))}
            </div>
            <div className="landing-ui-details">
              {trip.details.map((detail) => (
                <div key={detail.label}>
                  <small>{detail.label}</small>
                  {detail.value}
                </div>
              ))}
            </div>
            {trip.lines.map((line) => (
              <Row key={line.label} label={line.label} hint={line.hint}>
                <Status tone={line.tone}>{line.status}</Status>
              </Row>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function WeeklyCard({
  title,
  body,
  totalLabel,
  total,
  children,
}: {
  title: string;
  body: string;
  totalLabel: string;
  total: string;
  children: React.ReactNode;
}) {
  return (
    <article>
      <h3>{title}</h3>
      <p>{body}</p>
      <div className="landing-ui" aria-hidden>
        <div className="landing-ui-total">
          <span className="landing-ui-muted">{totalLabel}</span>
          <strong>{total}</strong>
        </div>
        {children}
      </div>
    </article>
  );
}

export function LandingWeekly() {
  const { title, receivables, payouts, fleet } = landingCopy.weekly;

  return (
    <section className="landing-section landing-weekly-section">
      <div className="landing-shell">
        <div className="landing-section-head">
          <h2>{title}</h2>
        </div>

        <div className="landing-weekly">
          <WeeklyCard {...receivables}>
            {receivables.aging.map((bucket) => (
              <div key={bucket.label} className="landing-aging">
                <div>
                  <span>{bucket.label}</span>
                  <span className="landing-amount">{bucket.amount}</span>
                </div>
                <i
                  data-late={bucket.late || undefined}
                  style={{ width: `${bucket.share}%` }}
                />
              </div>
            ))}
          </WeeklyCard>

          <WeeklyCard {...payouts}>
            {payouts.rows.map((row) => (
              <Row key={row.name} label={row.name} hint={row.hint}>
                <span className="landing-amount">{row.amount}</span>
              </Row>
            ))}
          </WeeklyCard>

          <WeeklyCard {...fleet}>
            {fleet.rows.map((row) => (
              <Row key={row.name} label={row.name} hint={row.hint}>
                <Status tone={row.tone}>{row.status}</Status>
              </Row>
            ))}
          </WeeklyCard>
        </div>
      </div>
    </section>
  );
}
