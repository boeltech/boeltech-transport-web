/**
 * Precios: cuánto paga una flota al mes y los cuatro planes.
 * Los importes salen del catálogo de planes (`/onboarding/plans`).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { usePublicOperationalPlans } from "@shared/commercial/usePublicOperationalPlans";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { landingCopy } from "./landingCopy";
import {
  FLEET_UNITS_MAX,
  findPlanForFleet,
  fleetRangeLabel,
  formatPlanPrice,
  planFeatures,
} from "./fleetPricing";

const { pricing } = landingCopy;

type LandingPricingProps = {
  fleetUnits: number;
  onFleetUnitsChange: (fleetUnits: number) => void;
};

export function LandingPricing({
  fleetUnits,
  onFleetUnitsChange,
}: LandingPricingProps) {
  const { plans } = usePublicOperationalPlans();
  const { open: registrationOpen } = usePublicSelfServeRegister();
  /** Texto a medio escribir; `null` = se muestra el valor vigente. */
  const [draft, setDraft] = useState<string | null>(null);

  const match = findPlanForFleet(plans, fleetUnits);
  const unitPrice = match?.pricePerMotrizCents ?? null;
  const planLabel = match ? ` · ${pricing.planWord} ${match.shortName}` : "";

  const step = (delta: number) => {
    setDraft(null);
    onFleetUnitsChange(
      Math.min(FLEET_UNITS_MAX, Math.max(1, fleetUnits + delta)),
    );
  };

  const handleInput = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    setDraft(digits);
    if (Number(digits) >= 1) onFleetUnitsChange(Number(digits));
  };

  return (
    <section id={pricing.id} className="landing-section landing-pricing">
      <div className="landing-shell">
        <div className="landing-section-head">
          <h2>{pricing.title}</h2>
          <p>{pricing.subtitle}</p>
        </div>

        <div className="landing-calc">
          <div className="landing-calc-question">
            <label htmlFor="landing-fleet-units">
              {pricing.fleetLabel}
              <small>{pricing.fleetHint}</small>
            </label>
            <div className="landing-stepper">
              <button
                type="button"
                aria-label={pricing.decrease}
                disabled={fleetUnits <= 1}
                onClick={() => step(-1)}
              >
                −
              </button>
              <input
                id="landing-fleet-units"
                inputMode="numeric"
                autoComplete="off"
                value={draft ?? String(fleetUnits)}
                onChange={(event) => handleInput(event.target.value)}
                onBlur={() => setDraft(null)}
              />
              <button
                type="button"
                aria-label={pricing.increase}
                disabled={fleetUnits >= FLEET_UNITS_MAX}
                onClick={() => step(1)}
              >
                +
              </button>
            </div>
          </div>

          <p className="landing-calc-result" aria-live="polite">
            {unitPrice !== null ? (
              <>
                <strong>
                  {formatPlanPrice(unitPrice * fleetUnits)}
                  <em> {pricing.perMonth}</em>
                </strong>
                <span>
                  {fleetUnits} × {formatPlanPrice(unitPrice)}
                  {planLabel} · {pricing.noTax}
                </span>
              </>
            ) : (
              <>
                <strong className="landing-calc-custom">
                  {pricing.custom}
                </strong>
                <span>
                  {fleetUnits} motrices{planLabel}
                </span>
              </>
            )}
          </p>

          {registrationOpen && unitPrice !== null ? (
            <Link to="/register" className="landing-cta">
              {landingCopy.nav.register}
            </Link>
          ) : (
            <a href={`#${landingCopy.contact.id}`} className="landing-cta">
              {landingCopy.nav.contactSales}
            </a>
          )}
        </div>

        <ul className="landing-plans">
          {plans.map((plan) => {
            const isMatch = plan.code === match?.code;
            const range = fleetRangeLabel(plan.unitsLabel);
            return (
              <li
                key={plan.code}
                className="landing-plan"
                data-plan-code={plan.code}
                data-match={isMatch || undefined}
              >
                <p className="landing-plan-range">
                  {isMatch ? `${range} · ${pricing.matchSuffix}` : range}
                </p>
                <h3>{plan.shortName}</h3>
                {plan.pricePerMotrizCents !== null ? (
                  <p className="landing-plan-price">
                    {formatPlanPrice(plan.pricePerMotrizCents)}{" "}
                    <small>{pricing.perUnit}</small>
                  </p>
                ) : (
                  <p className="landing-plan-price landing-plan-custom">
                    {pricing.custom}
                  </p>
                )}
                <dl>
                  {planFeatures(plan).map((feature) => (
                    <div key={feature.label}>
                      <dt>{feature.label}</dt>
                      <dd>{feature.value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>

        <div className="landing-pricing-notes">
          <p>{pricing.annualNote}</p>
          <p>{pricing.optionalsNote}</p>
        </div>
      </div>
    </section>
  );
}
