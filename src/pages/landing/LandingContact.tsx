/** Cierre: qué sigue después de dejar los datos, y el formulario. */
import { Link, useLocation } from "react-router-dom";
import {
  SalesContactForm,
  readSalesContactSource,
} from "@features/sales-contact";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { landingCopy } from "./landingCopy";

const { contact, nav } = landingCopy;

export function LandingContact({ fleetUnits }: { fleetUnits: number }) {
  const { state } = useLocation();
  const { open: registrationOpen } = usePublicSelfServeRegister();

  return (
    <section id={contact.id} className="landing-section landing-contact">
      <div className="landing-shell">
        {registrationOpen ? (
          <div>
            <h2>{contact.open.title}</h2>
            <p className="landing-contact-lead">{contact.open.lead}</p>
            <Link to="/register" className="landing-cta">
              {nav.register}
            </Link>
            <p className="landing-contact-hint">{contact.open.hint}</p>
          </div>
        ) : (
          <div>
            <h2>{contact.title}</h2>
            <p className="landing-contact-lead">{contact.lead}</p>
            <ol className="landing-next">
              {contact.steps.map((step) => (
                <li key={step.title}>
                  <b>{step.title}</b>
                  {step.body}
                </li>
              ))}
            </ol>
          </div>
        )}
        <SalesContactForm
          fleetUnits={fleetUnits}
          source={readSalesContactSource(state)}
        />
      </div>
    </section>
  );
}
