/**
 * Barra de la landing. Son dos copias, clara y teal, que `landingScroll.ts`
 * recorta igual que el campo que tienen debajo. La copia teal no recibe foco ni
 * cursor. El menú de celular también es del controlador.
 */
import { Link } from "react-router-dom";
import { BrandLockup } from "@shared/ui/brand";
import { usePublicSelfServeRegister } from "@shared/commercial/usePublicSelfServeRegister";
import { markLandingClick } from "../auth/signMotion";
import { landingCopy } from "./landingCopy";
import { LandingIcon } from "./LandingIcons";

const { nav, hero, account, pricing, faq, contact } = landingCopy;

const PANEL_ID = "landing-panel";

const sectionLinks = [
  { href: `#${account.id}`, label: nav.account, twin: "n1" },
  { href: `#${pricing.id}`, label: nav.pricing, twin: "n2" },
  { href: `#${faq.id}`, label: nav.faq, twin: "n3" },
];

/** Al mostrar intención se pide el acceso. Usa la misma letra que esta página. */
function prepareLogin() {
  void import("@/pages/auth/login").catch(() => {});
}

function LoginLink({ className, twin }: { className?: string; twin?: string }) {
  return (
    <Link
      to="/login"
      className={className}
      data-m={twin}
      onPointerEnter={prepareLogin}
      onFocus={prepareLogin}
      onClick={markLandingClick}
    >
      {nav.login}
    </Link>
  );
}

/** Con el registro abierto y confirmado, el mismo botón crea la cuenta. */
function PrimaryAction({
  registrationOpen,
  className,
  twin,
}: {
  registrationOpen: boolean;
  className: string;
  twin?: string;
}) {
  return registrationOpen ? (
    <Link to="/register" className={className} data-m={twin}>
      {nav.register}
    </Link>
  ) : (
    <a href={`#${contact.id}`} className={className} data-m={twin}>
      {nav.contactSales}
    </a>
  );
}

function BarContent({
  registrationOpen,
  onTeal = false,
}: {
  registrationOpen: boolean;
  onTeal?: boolean;
}) {
  return (
    <>
      <a
        className="landing-lock"
        href={`#${hero.id}`}
        data-m="lock"
        aria-label={nav.home}
      >
        <BrandLockup
          variant="current"
          markVariant={onTeal ? "current" : "brand"}
          markSize={26}
          decorative
        />
      </a>
      <span className="landing-links">
        {sectionLinks.map((link) => (
          <a key={link.href} href={link.href} data-m={link.twin}>
            {link.label}
          </a>
        ))}
      </span>
      <span className="landing-acc">
        <LoginLink className="landing-tengo" twin="n4" />
        <PrimaryAction
          registrationOpen={registrationOpen}
          className={
            onTeal ? "landing-btn landing-btn--inverse" : "landing-btn"
          }
          twin="n5"
        />
      </span>
      <button
        className="landing-menu"
        type="button"
        data-m="menu"
        data-cerrar={nav.menuClose}
        aria-controls={onTeal ? undefined : PANEL_ID}
        aria-expanded={onTeal ? undefined : false}
        aria-label={nav.menuOpen}
      >
        <LandingIcon name="menu" />
        <LandingIcon name="close" />
      </button>
    </>
  );
}

export function LandingNav() {
  const { open, resolved } = usePublicSelfServeRegister();
  const registrationOpen = open && resolved;

  return (
    <header className="landing-nav">
      <div className="landing-nav-in landing-n-ink">
        <BarContent registrationOpen={registrationOpen} />
      </div>
      <div className="landing-nav-in landing-n-teal" aria-hidden inert>
        <BarContent registrationOpen={registrationOpen} onTeal />
      </div>
      <nav
        className="landing-panel"
        id={PANEL_ID}
        aria-label={nav.menuLabel}
        hidden
      >
        {sectionLinks.map((link) => (
          <a key={link.href} href={link.href}>
            {link.label}
          </a>
        ))}
        <LoginLink />
        <PrimaryAction
          registrationOpen={registrationOpen}
          className="landing-btn"
        />
      </nav>
    </header>
  );
}
