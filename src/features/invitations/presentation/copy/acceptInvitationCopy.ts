/**
 * Copy — aceptar invitación (`/accept-invitation`).
 * Namespace: acceptInvitation.copy.*
 * Láminas `Web-Acceso-Invitacion*`; éxito → login sin auto-nav.
 */
export const acceptInvitationCopy = {
  titleFallback: "Únete a tu empresa",
  title: (tenantName: string) => `Únete a ${tenantName}`,
  description: "Completa tus datos para crear tu cuenta.",
  loading: "Revisando tu invitación…",
  fields: {
    email: "Entrarás con este correo",
    emailWithRole: (role: string) => `Entrarás con este correo, como ${role}`,
    firstName: "Nombre",
    firstNamePlaceholder: "Tu nombre",
    lastName: "Apellido",
    lastNamePlaceholder: "Tus apellidos",
    password: "Contraseña",
    passwordPlaceholder: "Crea tu contraseña",
    confirmPassword: "Repite la contraseña",
    confirmPasswordPlaceholder: "La misma de arriba",
  },
  submit: "Crear mi cuenta",
  submitting: "Creando cuenta…",
  submitErrorTitle: "No se pudo crear la cuenta",
  invalid: {
    title: "Esta invitación ya no sirve",
    body: "Pide al administrador de tu empresa que te envíe otra.",
    goLogin: "Ir a iniciar sesión",
    alreadyUsed: "Si ya creaste tu cuenta con ella, solo inicia sesión.",
  },
  /** Falla de red o del servidor: la invitación puede seguir sirviendo. */
  unavailable: {
    title: "No pudimos revisar tu invitación",
    body: "Puede ser tu conexión o una falla nuestra. Intenta de nuevo en un momento.",
    retry: "Intentar de nuevo",
    loginPrompt: "¿Ya tienes cuenta?",
    loginLink: "Iniciar sesión",
    /** Solo para lector de pantalla. */
    stillFailing: "Todavía no pudimos revisarlo.",
  },
  success: {
    title: "Tu cuenta está lista",
    body: "Para entrar, usa tu correo y el identificador de tu empresa.",
    company: "Tu empresa",
    remembered: "Lo recordaremos en este dispositivo.",
    goLogin: "Iniciar sesión",
  },
} as const;
