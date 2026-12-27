/**
 * Preguntas. En ancho van todas abiertas; en celular `landingScroll.ts` las
 * pliega y deja abierta la del diésel.
 */
import { Link } from "react-router-dom";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { getLandingFaqItems, landingCopy } from "./landingCopy";
import { LandingIcon } from "./LandingIcons";

export function LandingFaq() {
  const { faq } = landingCopy;
  const { open, resolved } = usePublicSelfServeRegister();

  return (
    <section
      className="landing-preguntas"
      id={faq.id}
      aria-labelledby="t-preg"
    >
      <h2 data-entra="" id="t-preg">
        {faq.title}
      </h2>
      {getLandingFaqItems(open && resolved).map((item) => (
        <details
          key={item.question}
          data-entra=""
          className="landing-det landing-faq"
          open
        >
          <summary>
            <h3>{item.question}</h3>
            <LandingIcon name="plus" className="landing-mas" />
            <LandingIcon name="minus" className="landing-menos" />
          </summary>
          <p>{item.answer}</p>
          {item.link ? (
            <p>
              <Link className="landing-link" to={item.link.to}>
                {item.link.label}
              </Link>
            </p>
          ) : null}
        </details>
      ))}
    </section>
  );
}
