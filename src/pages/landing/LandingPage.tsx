/**
 * Landing pública (`/welcome`), versión B, siempre en claro.
 * Portada → la cuenta de un viaje → lo que queda abierto → tres lecturas →
 * precio → preguntas → llamada → pie.
 *
 * El movimiento es de `landingScroll.ts`; React no cambia `className` en los
 * nodos que ese controlador toca.
 */
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useForcedLight } from "@shared/hooks/useForcedLight";
import { captureWebException } from "@shared/observability/sentry";
import { FLEET_UNITS_DEFAULT } from "./fleetPricing";
import { LandingContact } from "./LandingContact";
import { LandingDebts } from "./LandingDebts";
import { LandingFaq } from "./LandingFaq";
import { LandingFooter } from "./LandingFooter";
import { LandingHero } from "./LandingHero";
import { LandingNav } from "./LandingNav";
import { LandingPricing } from "./LandingPricing";
import { LandingReadings } from "./LandingReadings";
import { LandingTripAccount } from "./LandingTripAccount";
import { landingCopy } from "./landingCopy";
import { iniciarLanding, type LandingScroll } from "./landingScroll";
import { useLandingHead } from "./useLandingHead";
import "@shared/ui/brand-fonts/brandFonts.css";
import "./landing.css";

/** Antes del primer pintado, para que la página no salte de un modo a otro. */
function useLandingScroll() {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<LandingScroll | null>(null);
  const { hash } = useLocation();
  /** Solo cuenta cómo se llegó: un cambio de ancla no reinicia la portada. */
  const arrivedWithHash = useRef(hash !== "");

  useLayoutEffect(() => {
    try {
      scrollRef.current = iniciarLanding(rootRef.current!, {
        animarPortada: !arrivedWithHash.current,
      });
    } catch (error) {
      // La página fija se queda completa: se lee todo, sin movimiento.
      captureWebException(error);
    }
    return () => {
      scrollRef.current?.destruir();
      scrollRef.current = null;
    };
  }, []);

  // Después del controlador: la pista mide varias pantallas y bajar antes
  // dejaría a media página a quien llega con `/welcome#contacto`.
  useLayoutEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (!target) return;
    target.scrollIntoView();
    // Al llegar desde otra ruta la letra aún no está y, al entrar, mueve lo de
    // arriba: se corrige una vez, salvo que la persona ya se haya movido.
    const abort = new AbortController();
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      window.addEventListener(type, () => abort.abort(), {
        passive: true,
        signal: abort.signal,
      });
    }
    void document.fonts.ready.then(() => {
      if (!abort.signal.aborted) target.scrollIntoView();
      abort.abort();
    });
    return () => abort.abort();
  }, [hash]);

  /** Precio y llamada avisan cuando cambian de alto. */
  const remeasure = useCallback(() => scrollRef.current?.remedir(), []);

  return { rootRef, remeasure };
}

const LandingPage = () => {
  /** Lo comparten precio y formulario. */
  const [fleetUnits, setFleetUnits] = useState(FLEET_UNITS_DEFAULT);
  const { rootRef, remeasure } = useLandingScroll();
  useLandingHead();
  useForcedLight();

  return (
    <div className="landing-root" ref={rootRef}>
      <a className="landing-salta" href="#contenido">
        {landingCopy.skipLink}
      </a>
      <LandingNav />
      <main className="landing-cont" id="contenido">
        <LandingHero />
        <LandingTripAccount />
        <LandingDebts />
        <LandingReadings />
        <LandingPricing
          fleetUnits={fleetUnits}
          onFleetUnitsChange={setFleetUnits}
          onResize={remeasure}
        />
        <LandingFaq />
        <LandingContact fleetUnits={fleetUnits} onResize={remeasure} />
      </main>
      <LandingFooter />
    </div>
  );
};

export default LandingPage;
