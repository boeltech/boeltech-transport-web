import { Link } from "react-router-dom";
import { BrandLockup } from "@shared/ui/brand";
import { landingCopy } from "./landingCopy";

export function LandingFooter() {
  const { footer, nav, hero } = landingCopy;
  return (
    <footer className="landing-pie">
      <a className="landing-lock" href={`#${hero.id}`} aria-label={nav.home}>
        <BrandLockup variant="current" markSize={26} decorative />
      </a>
      <p className="landing-by" translate="no">
        {footer.byline}
      </p>
      <nav aria-label={footer.ariaLabel}>
        <Link to="/terms">{footer.terms}</Link>
        <Link to="/privacy">{footer.privacy}</Link>
        <a href={footer.supportHref}>{footer.support}</a>
        <Link to="/login">{nav.login}</Link>
      </nav>
      <p className="landing-cr">{footer.copyright(new Date().getFullYear())}</p>
    </footer>
  );
}
