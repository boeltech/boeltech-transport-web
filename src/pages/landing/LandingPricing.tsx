/**
 * Precio: el área es la mensualidad, motrices por tarifa. Escalones, marcas,
 * rangos y total salen del catálogo (`usePublicOperationalPlans`).
 *
 * `landingScroll.ts` pone clases en la gráfica: su estado va en `data-suave`.
 */
import {
  useId,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { usePublicOperationalPlans } from "@shared/commercial/usePublicOperationalPlans";
import {
  FLEET_UNITS_MAX,
  findPlanForFleet,
  formatPlanPrice,
  planBands,
  planFeatures,
  planSummary,
} from "./fleetPricing";
import { landingCopy } from "./landingCopy";
import { LandingIcon } from "./LandingIcons";
import { SplitTitle } from "./LandingTripPieces";

const { pricing, nav, contact } = landingCopy;

type LandingPricingProps = {
  fleetUnits: number;
  onFleetUnitsChange: (fleetUnits: number) => void;
  /** Cambió el alto de la sección. */
  onResize: () => void;
};

export function LandingPricing({
  fleetUnits,
  onFleetUnitsChange,
  onResize,
}: LandingPricingProps) {
  const { plans, isFromApi } = usePublicOperationalPlans();
  const hintId = useId();
  /** Texto a medio escribir; `null` = se muestra el valor vigente. */
  const [draft, setDraft] = useState<string | null>(null);
  /** Con botones y teclado el área se mueve con transición; al arrastrar, no. */
  const [isSmooth, setIsSmooth] = useState(false);
  /** El detalle del rango entra animado desde el primer cambio de rango. */
  const [hasChangedPlan, setHasChangedPlan] = useState(false);

  useLayoutEffect(() => onResize(), [isFromApi, onResize]);

  const bands = planBands(plans);
  const steps = bands.filter((band) => band.to !== null);
  const plan = findPlanForFleet(plans, fleetUnits);
  const price = plan?.pricePerMotrizCents ?? null;
  /** Fin del eje: la primera motriz sin precio publicado. */
  const axis = (steps.at(-1)?.to ?? 0) + 1;
  const onAxis = Math.min(fleetUnits, axis);
  const total =
    price === null ? pricing.customTotal : formatPlanPrice(price * fleetUnits);
  const units = pricing.units(fleetUnits);

  const change = (next: number) => {
    const clamped = Math.min(FLEET_UNITS_MAX, Math.max(1, next));
    if (findPlanForFleet(plans, clamped) !== plan) setHasChangedPlan(true);
    onFleetUnitsChange(clamped);
  };
  const step = (delta: number) => {
    setDraft(null);
    setIsSmooth(true);
    change(fleetUnits + delta);
  };
  const type = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    setDraft(digits);
    setIsSmooth(true);
    if (Number(digits) >= 1) change(Number(digits));
  };
  const stepWithArrows = (event: KeyboardEvent) => {
    const delta = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!delta) return;
    event.preventDefault();
    step(delta);
  };

  const totalText = (
    <p className="landing-total">
      <b className="landing-t-n">{total}</b>{" "}
      <span className="landing-t-m">{pricing.perMonth}</span>
    </p>
  );
  const priceOf = (cents: number | null) =>
    cents === null ? pricing.custom : formatPlanPrice(cents);
  const rows = bands.map((band) => ({
    ...band,
    isCurrent: band.plan === plan,
    cells: [
      { label: pricing.features.units, value: band.label },
      {
        label: pricing.features.price,
        value: priceOf(band.plan.pricePerMotrizCents),
      },
      ...planFeatures(band.plan),
    ],
  }));

  return (
    <section
      className="landing-precio"
      id={pricing.id}
      aria-labelledby="t-precio"
      data-medida={price === null ? "" : undefined}
      style={
        {
          "--landing-eje": axis,
          "--landing-mot": onAxis,
          "--landing-tar":
            (price ?? steps.at(-1)?.plan.pricePerMotrizCents ?? 0) / 100,
        } as CSSProperties
      }
    >
      <h2 data-entra="" id="t-precio">
        <SplitTitle title={pricing.title} />
      </h2>
      <p className="landing-p-tx">{pricing.subtitle}</p>
      <div className="landing-campo">
        <button
          type="button"
          className="landing-b-menos"
          aria-label={pricing.decrease}
          onClick={() => step(-1)}
        >
          <LandingIcon name="minus" />
        </button>
        <input
          className="landing-n-mot"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          aria-label={pricing.fleetLabel}
          aria-describedby={hintId}
          value={draft ?? String(fleetUnits)}
          onChange={(event) => type(event.target.value)}
          onKeyDown={stepWithArrows}
          onBlur={() => setDraft(null)}
        />
        <button
          type="button"
          className="landing-b-mas"
          aria-label={pricing.increase}
          onClick={() => step(1)}
        >
          <LandingIcon name="plus" />
        </button>
      </div>
      <p className="landing-p-ay" id={hintId}>
        {pricing.fleetHint}
      </p>

      <div
        data-entra=""
        className="landing-graf"
        data-suave={isSmooth ? "" : undefined}
      >
        {steps.map((band, index) => (
          <i
            key={band.plan.code}
            className={`landing-esc${index + 1}`}
            style={
              {
                "--landing-desde": band.from - 1,
                "--landing-hasta": index === steps.length - 1 ? axis : band.to,
                "--landing-tarifa": (band.plan.pricePerMotrizCents ?? 0) / 100,
              } as CSSProperties
            }
          />
        ))}
        {totalText}
        <div className="landing-tinta" aria-hidden>
          {totalText}
        </div>
        <input
          className="landing-r-mot"
          type="range"
          min={1}
          max={axis}
          step={1}
          aria-label={pricing.slider}
          aria-valuetext={
            price === null
              ? `${units}, ${pricing.custom.toLowerCase()}`
              : `${units}, ${total} ${pricing.perMonth}`
          }
          value={onAxis}
          onPointerDown={() => setIsSmooth(false)}
          onKeyDown={() => setIsSmooth(true)}
          onChange={(event) => {
            setDraft(null);
            change(Number(event.target.value));
          }}
        />
      </div>
      <p className="landing-marcas" aria-hidden>
        {bands.map((band) => (
          <span
            key={band.plan.code}
            style={{ "--landing-n": band.from } as CSSProperties}
          >
            {band.from}
          </span>
        ))}
      </p>
      <p className="landing-p-ren" aria-live="polite">
        <b className="landing-sr">{units}</b>
        <span className="landing-r-c">
          {price === null
            ? pricing.custom
            : `${fleetUnits} × ${formatPlanPrice(price)}`}
        </span>
        <span>{pricing.noTax}</span>
      </p>
      <div className="landing-p-acl">
        <p>{pricing.optionalsNote}</p>
        <a className="landing-btn" href={`#${contact.id}`}>
          {nav.contactSales}
        </a>
      </div>

      <div
        className="landing-r-cel"
        data-cambia={hasChangedPlan ? "" : undefined}
      >
        {rows.map(({ plan: { code }, isCurrent, cells }) => (
          <dl
            key={code}
            data-plan-code={code}
            className={isCurrent ? "landing-ract landing-on" : "landing-ract"}
          >
            {cells.map((cell) => (
              <div key={cell.label}>
                <dt>{cell.label}</dt>
                <dd>{cell.value}</dd>
              </div>
            ))}
          </dl>
        ))}
        <details className="landing-det" onToggle={onResize}>
          <summary>
            {pricing.showRanges}
            <LandingIcon name="plus" className="landing-mas" />
            <LandingIcon name="minus" className="landing-menos" />
          </summary>
          <table className="landing-rangos">
            <thead>
              <tr>
                {Object.values(pricing.features).map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ plan: { code }, isCurrent, cells }) => (
                <tr key={code} className={isCurrent ? "landing-on" : undefined}>
                  {cells.map(({ label, value }, index) =>
                    index === 0 ? (
                      <th key={label} scope="row">
                        {value}
                      </th>
                    ) : (
                      <td key={label}>{value}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <ul>
            {bands.map((band) => (
              <li key={band.plan.code}>
                <p>
                  <b>{band.label}</b>
                  <b>{priceOf(band.plan.pricePerMotrizCents)}</b>
                </p>
                <p>{planSummary(band.plan)}</p>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
