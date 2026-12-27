/**
 * Copy compartido del shell del embudo auth (login / registro / recuperación).
 * Namespace: auth.funnel.copy.*
 * Láminas `Web-Acceso-*` (pedido 2026-12-26-landing-acceso-rediseno).
 */
import { BRAND } from "@shared/ui/brand";

export const authFunnelCopy = {
  brand: BRAND.productName,

  /** Skip-link → #auth-form (paridad landing / LayoutShell). */
  skipLink: "Saltar al formulario",

  helpLink: "Contactar soporte",
  helpLinkShort: "Soporte",
  helpHref: "mailto:soporte@boeltech.com",
  homeAria: `${BRAND.productName}, inicio`,
  backHome: "Volver al inicio",
  backHomeHref: "/welcome",
  /** «Pedir una llamada» del acceso: el formulario de la landing. */
  salesHref: "/welcome#contacto",
  legal: {
    ariaLabel: "Información legal",
    terms: "Términos",
    termsHref: "/terms",
    privacy: "Privacidad",
    privacyHref: "/privacy",
  },
  company: {
    label: "Empresa",
    placeholder: "mi-empresa",
    change: "Cambiar",
    changeAria: "Cambiar de empresa",
    hint: "Viene en tu correo de invitación.",
    findCompany: "No sé cuál es",
  },
  /** En «Revisa tu correo». */
  wrongEmail: "¿Te equivocaste de correo?",
  correctEmail: "Corregir correo",
  captchaRequired: "Completa la verificación de seguridad para continuar.",
  captchaNotLoaded:
    "No pudimos cargar la verificación de seguridad. Intenta de nuevo. Si vuelve a pasar, desactiva tu bloqueador de anuncios o prueba en otro dispositivo.",
  captchaRejected:
    "No se aprobó la verificación de seguridad. Intenta de nuevo.",
  /** El servidor no pudo consultar a Cloudflare. */
  captchaUnavailable:
    "No pudimos comprobar la verificación de seguridad. Es una falla nuestra: intenta de nuevo en un momento.",
  captchaVerifying: "Verificando…",
  /** Solo `RATE_LIMIT_EXCEEDED`: la api limita por minuto y conexión. */
  rateLimit: "Demasiados intentos. Espera 1 minuto e intenta de nuevo.",
  validationSummaryTitle: "Revisa estos datos",
  showPassword: "Mostrar contraseña",
  hidePassword: "Ocultar contraseña",
} as const;
