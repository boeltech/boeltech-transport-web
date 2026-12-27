/**
 * Copy de «No sé cuál es» (`/login/find-company`). Lámina `Web-Acceso-Estados`.
 */
export const findCompanyCopy = {
  title: "Encuentra tu empresa",
  description: "Te enviamos el identificador al correo con el que entras.",
  /** El ejemplo va entre los dos y no se parte. */
  supportBeforeExample: "El identificador se escribe así: ",
  supportExample: "mi-empresa",
  supportAfterExample:
    ". Si tu correo está en varias empresas, te llegan todas.",
  fields: {
    email: "Correo electrónico",
    emailPlaceholder: "tu@empresa.com",
  },
  submit: "Enviar a mi correo",
  submitting: "Enviando…",
  /** La api limita por conexión (10 min) y por correo (1 hora). */
  rateLimit:
    "Demasiados intentos. Espera hasta 1 hora para pedirlo de nuevo. Mientras, busca en correo no deseado o pregunta al administrador de tu empresa.",
  backToLogin: "Volver a iniciar sesión",
  success: {
    title: "Revisa tu correo",
    /** No confirma si la cuenta existe. El correo va entre los dos. */
    bodyBeforeEmail: "Si",
    bodyAfterEmail: "tiene cuenta, te llegará el identificador de tu empresa.",
    spam: "Si no aparece, busca en correo no deseado o pregunta al administrador de tu empresa.",
    resend: "Enviar de nuevo",
    resending: "Enviando…",
    resent: "Lo pedimos de nuevo. Puede tardar unos minutos.",
  },
} as const;
