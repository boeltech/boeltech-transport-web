/** Preguntas frecuentes: acordeón de una abierta a la vez. */
import { useId, useState } from "react";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { getLandingFaqItems, landingCopy } from "./landingCopy";

export function LandingFaq() {
  const { faq } = landingCopy;
  const { open: registrationOpen } = usePublicSelfServeRegister();
  const items = getLandingFaqItems(registrationOpen);
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id={faq.id} className="landing-section">
      <div className="landing-shell landing-faq">
        <h2>{faq.title}</h2>

        <div className="landing-faq-list">
          {items.map((item, index) => {
            const isOpen = openIndex === index;
            const panelId = `${baseId}-panel-${index}`;
            const buttonId = `${baseId}-btn-${index}`;

            return (
              <div key={item.question} className="landing-faq-item">
                <h3>
                  <button
                    type="button"
                    id={buttonId}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                  >
                    {item.question}
                    <span aria-hidden>{isOpen ? "–" : "+"}</span>
                  </button>
                </h3>
                <p
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                >
                  {item.answer}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
