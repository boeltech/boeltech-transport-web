/**
 * Copy de login público.
 * Namespace: login.copy.*
 */
export const loginCopy = {
  title: "Iniciar sesión",
  /** Solo la primera vez; con empresa recordada no hace falta. */
  description: "Entra a la cuenta de tu empresa.",
  fields: {
    subdomainHint: "Viene en tu correo de invitación.",
    findCompany: "No sé cuál es",
    email: "Correo electrónico",
    emailPlaceholder: "tu@empresa.com",
    password: "Contraseña",
    passwordPlaceholder: "Tu contraseña",
    forgotPassword: "¿Olvidaste tu contraseña?",
  },
  submit: "Entrar",
  submitting: "Entrando…",
  validationSummaryTitle: "Revisa tus credenciales",
  registerPrompt: "¿Aún no tienes cuenta?",
  registerLink: "Crear cuenta de empresa",
  contactSales: "Contactar ventas",
  invalidCredentials:
    "Los datos no coinciden. Revisa la empresa, el correo y la contraseña.",
  sessionExpired:
    "Tu sesión expiró o dejó de ser válida. Vuelve a iniciar sesión para continuar.",
  offline: "Error de conexión. Verifica tu internet.",
  mfa: {
    title: "Verificación en dos pasos",
    description:
      "Paso 2 de 2. Ingresa el código de 6 dígitos de tu app de autenticación, o un código de recuperación.",
    /** aria-live al entrar al paso MFA (inline, misma página). */
    stepAnnouncement:
      "Paso 2 de 2: verificación en dos pasos. Ingresa el código de tu app de autenticación.",
    codeLabel: "Código",
    codePlaceholder: "000000",
    codeRequired: "Ingresa el código de 6 dígitos.",
    submit: "Verificar",
    submitting: "Verificando…",
    back: "Volver",
  },
} as const;
