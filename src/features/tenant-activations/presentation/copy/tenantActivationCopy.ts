/**
 * Copy de la activación pública del admin inicial (ADR-0073), en el acceso del
 * tenant. Lo común a los enlaces por correo está en `linkCopy`.
 */
export const tenantActivationCopy = {
  /** Lo termina el nombre de la empresa. */
  title: "Activa tu acceso a",
  companyFallback: "tu empresa",
  bodyBeforeEmail: "Entrarás con",
  /** Lo que oye el lector en lugar del correo oculto. */
  emailForReader: "tu correo",
  bodyAfterEmail: "y la contraseña que te entregaron aparte.",
  noPassword: "¿No la tienes? Activa tu acceso y después crea otra.",
  activate: "Activar mi acceso",
  activating: "Activando…",
  success: {
    title: "Tu acceso está listo",
    company: "Tu empresa",
    body: "Guarda este identificador. Entras con él, tu correo y tu contraseña.",
  },
  used: {
    title: ["Tu acceso", "ya está activo"],
    body: "Este enlace ya se usó. Entra con tu correo y tu contraseña.",
  },
  dead: {
    body: "Venció o te enviamos otro. Usa el más reciente o pide uno a soporte.",
    loginPrompt: "¿Ya activaste tu acceso?",
  },
  passwordPrompt: "¿No tienes la contraseña?",
  createPassword: "Crear otra",
} as const;
