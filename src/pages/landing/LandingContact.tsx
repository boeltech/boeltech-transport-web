/**
 * Llamada: qué sigue después de dejar los datos, y el formulario. Al enviarlo,
 * el teal cubre la sección (`data-exitosa`) y el aviso ocupa su lugar.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  SalesContactForm,
  readSalesContactSource,
} from "@features/sales-contact";
import { landingCopy } from "./landingCopy";
import { SplitTitle } from "./LandingTripPieces";

const { contact } = landingCopy;

type LandingContactProps = {
  fleetUnits: number;
  /** Cambió el alto de la sección. */
  onResize: () => void;
};

export function LandingContact({ fleetUnits, onResize }: LandingContactProps) {
  const { state } = useLocation();
  const sectionRef = useRef<HTMLElement>(null);
  const [isSent, setIsSent] = useState(false);

  useLayoutEffect(() => {
    if (!isSent) return;
    onResize();
    // Sin el formulario la sección se acorta: el aviso se lee desde el inicio.
    const section = sectionRef.current!;
    if (section.getBoundingClientRect().top < 0) section.scrollIntoView();
  }, [isSent, onResize]);

  return (
    <section
      ref={sectionRef}
      data-entra=""
      className="landing-llamada"
      id={contact.id}
      aria-labelledby="t-llamada"
      data-exitosa={isSent ? "" : undefined}
    >
      <div className="landing-ll-base">
        <h2 id="t-llamada">
          <SplitTitle title={contact.title} />
        </h2>
        <p className="landing-promesa">{contact.promise}</p>
        <SalesContactForm
          titleId="t-llamada"
          fleetUnits={fleetUnits}
          source={readSalesContactSource(state)}
          onSent={() => setIsSent(true)}
        />
      </div>
      <div className="landing-ll-teal">
        <p className="landing-ll-h" aria-hidden>
          <SplitTitle title={contact.title} />
        </p>
        <div className="landing-ll-lado">
          <p className="landing-promesa">{contact.promise}</p>
          <ol className="landing-pasos">
            {contact.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
