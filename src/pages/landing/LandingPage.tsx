/**
 * Landing pública (`/welcome`), siempre en claro.
 * Portada → recorrido del viaje → lo de cada semana → precios → preguntas →
 * contacto → pie. Láminas `Web-Landing*`.
 */
import { useEffect, useId, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { BrandLockup, Wordmark } from "@shared/ui/brand";
import { cn } from "@shared/lib/utils/cn";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { landingCopy } from "./landingCopy";
import { FLEET_UNITS_DEFAULT } from "./fleetPricing";
import { LandingContact } from "./LandingContact";
import { LandingFaq } from "./LandingFaq";
import { LandingHeroVisual } from "./LandingHeroVisual";
import { LandingJourney, LandingWeekly } from "./LandingJourney";
import { LandingPricing } from "./LandingPricing";
import "./landing.css";

const { nav } = landingCopy;

const contactHref = `#${landingCopy.contact.id}`;

const sectionLinks = [
  { href: `#${landingCopy.journey.id}`, label: nav.product },
  { href: `#${landingCopy.pricing.id}`, label: nav.pricing },
  { href: `#${landingCopy.faq.id}`, label: nav.faq },
];

/** `/welcome#contacto` desde otra pantalla: el router no baja a la sección. */
function useScrollToHash() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
}

/** Si el elemento se ve en pantalla; `initial` hasta la primera medición. */
function useInView(selector: string, initial: boolean): boolean {
  const [inView, setInView] = useState(initial);
  useEffect(() => {
    const target = document.querySelector(selector);
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setInView(entry.isIntersecting);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [selector]);
  return inView;
}

const LandingPage = () => {
  const [fleetUnits, setFleetUnits] = useState(FLEET_UNITS_DEFAULT);
  const pastHero = !useInView("[data-landing-hero]", true);
  useScrollToHash();

  return (
    <div className="landing-root">
      <a href="#contenido" className="landing-skip sr-only focus:not-sr-only">
        {landingCopy.skipLink}
      </a>

      <main id="contenido">
        <LandingHero stuck={pastHero} />
        <LandingJourney />
        <LandingWeekly />
        <LandingPricing
          fleetUnits={fleetUnits}
          onFleetUnitsChange={setFleetUnits}
        />
        <LandingFaq />
        <LandingContact fleetUnits={fleetUnits} />
      </main>
      <LandingFooter />
      <LandingStickyCta pastHero={pastHero} />
    </div>
  );
};

/** Barra única: sobre la foto en la portada, fija y clara al bajar. */
function LandingBar({ stuck }: { stuck: boolean }) {
  const { open: registrationOpen } = usePublicSelfServeRegister();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className={cn("landing-bar", (stuck || menuOpen) && "is-stuck")}>
      <div className="landing-shell">
        <Link to="/welcome" aria-label={landingCopy.brand} onClick={closeMenu}>
          <BrandLockup variant="current" decorative markSize={28} />
        </Link>

        <nav className="landing-bar-nav" aria-label={nav.sectionsLabel}>
          {sectionLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="landing-bar-actions">
          <Link to="/login">{nav.login}</Link>
          {registrationOpen ? (
            <Link to="/register" className="landing-cta">
              {nav.register}
            </Link>
          ) : (
            <a href={contactHref} className="landing-cta-secondary">
              {nav.contactSales}
            </a>
          )}
          <button
            type="button"
            className="landing-menu-trigger"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? nav.menuClose : nav.menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id={menuId}
          className="landing-menu"
          aria-label={nav.sectionsLabel}
        >
          {[
            ...sectionLinks,
            { href: contactHref, label: nav.contactSales },
          ].map((link) => (
            <a key={link.href} href={link.href} onClick={closeMenu}>
              {link.label}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  );
}

function LandingHero({ stuck }: { stuck: boolean }) {
  const { brand, hero, trust, journey } = landingCopy;
  const { open: registrationOpen } = usePublicSelfServeRegister();

  return (
    <section className="landing-hero" data-landing-hero>
      <LandingHeroVisual />
      <div className="landing-hero-scrim" aria-hidden />
      <LandingBar stuck={stuck} />

      <div className="landing-hero-copy">
        <p className="landing-hero-brand">
          <Wordmark variant="current" decorative />
          <span className="sr-only">{brand}</span>
        </p>
        <h1>{hero.title}</h1>
        <p className="landing-hero-support">{hero.subtitle}</p>
        <div className="landing-hero-actions">
          <a href={contactHref} className="landing-cta">
            {nav.contactSales}
          </a>
          <a href={`#${journey.id}`} className="landing-cta-secondary">
            {hero.ctaSecondary}
          </a>
        </div>
        <p className="landing-hero-hint">
          {registrationOpen ? hero.hintOpen : hero.hintClosed}
        </p>
      </div>

      <ul className="landing-hero-trust" aria-label={trust.ariaLabel}>
        {trust.items.map((item) => (
          <li key={item.label}>
            <b>{item.label}</b> {item.hint}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Barra inferior en celular; se quita al llegar al formulario. */
function LandingStickyCta({ pastHero }: { pastHero: boolean }) {
  const { open: registrationOpen } = usePublicSelfServeRegister();
  const atContact = useInView(contactHref, false);
  const visible = pastHero && !atContact;

  return (
    <div
      className={cn("landing-sticky-cta", visible && "is-visible")}
      data-landing-sticky-cta
      inert={!visible}
    >
      {registrationOpen ? (
        <Link to="/register" className="landing-cta">
          {nav.register}
        </Link>
      ) : (
        <a href={contactHref} className="landing-cta">
          {nav.contactSales}
        </a>
      )}
      <a href={`#${landingCopy.pricing.id}`}>{nav.pricing}</a>
    </div>
  );
}

function LandingFooter() {
  const { footer } = landingCopy;
  return (
    <footer className="landing-footer">
      <div className="landing-shell">
        <Link to="/welcome" aria-label={landingCopy.brand}>
          <BrandLockup variant="current" decorative markSize={22} />
        </Link>
        <nav aria-label={footer.ariaLabel}>
          <Link to="/terms">{footer.terms}</Link>
          <Link to="/privacy">{footer.privacy}</Link>
          <a href={footer.supportHref}>{footer.support}</a>
          <Link to="/login">{nav.login}</Link>
        </nav>
        <p>{footer.copyright(new Date().getFullYear())}</p>
      </div>
    </footer>
  );
}

export default LandingPage;
