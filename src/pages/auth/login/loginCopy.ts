import { SESSION_ENDED_MESSAGE } from "@shared/api/sessionEndedError";

/**
 * Copy de login público.
 * Namespace: login.copy.*
 */
export const loginCopy = {
  /** Título del letrero, por renglón. En celular va en uno solo. */
  title: ["Entra a", "tu empresa"],
  /** Bajo el letrero, solo sin empresa recordada. */
  invitedHint:
    "¿Te invitaron y aún no creas tu cuenta? Abre el enlace de tu correo de invitación.",
  fields: {
    email: "Correo electrónico",
    emailPlaceholder: "tu@empresa.com",
    password: "Contraseña",
    passwordPlaceholder: "Tu contraseña",
    forgotPassword: "¿Olvidaste tu contraseña?",
  },
  submit: "Entrar",
  submitting: "Entrando…",
  registerPrompt: "¿Aún no tienes cuenta?",
  registerLink: "Crear cuenta de empresa",
  contactSales: "Pedir una llamada",
  invalidCredentials:
    "Los datos no coinciden. Revisa la empresa, el correo y la contraseña.",
  /** `ACCOUNT_LOCKED`. La hora es la del dispositivo, en 24 horas. */
  locked: {
    today: (time: string) =>
      `Demasiados intentos fallidos. Puedes intentar de nuevo a las ${time}.`,
    tomorrow: (time: string) =>
      `Demasiados intentos fallidos. Puedes intentar de nuevo mañana a las ${time}.`,
    unknown:
      "Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo.",
  },
  sessionExpired: SESSION_ENDED_MESSAGE,
  offline: "No hay conexión. Revisa tu internet e intenta de nuevo.",
  /** Lámina «Ya tienes una sesión abierta». */
  openSession: {
    title: "Ya tienes una sesión abierta",
    bodyBeforeCurrent: "Estás en ",
    /** Si el nombre ya termina en punto («C.V.») no se agrega otro. */
    bodyBetween: (currentName: string) =>
      `${currentName.trimEnd().endsWith(".") ? "" : "."} Para entrar a `,
    bodyAfterTarget: ", cierra esa sesión.",
    unsavedChanges:
      "Si tienes cambios sin guardar en otra pestaña, guárdalos antes.",
    closeAndContinue: "Cerrar sesión y continuar",
    closing: "Cerrando sesión…",
    stay: (currentName: string) => `Seguir en ${currentName}`,
  },
  mfa: {
    title: ["Verificación", "en dos pasos"],
    description:
      "Paso 2 de 2. Ingresa el código de 6 dígitos de tu app de autenticación, o un código de recuperación.",
    /** aria-live al entrar al paso MFA (inline, misma página). */
    stepAnnouncement:
      "Paso 2 de 2: verificación en dos pasos. Ingresa el código de tu app de autenticación.",
    codeLabel: "Código",
    codePlaceholder: "000000",
    codeRequired: "Escribe el código de 6 dígitos o uno de recuperación.",
    invalid:
      "El código no es correcto. Revisa tu app o usa un código de recuperación.",
    expired:
      "La verificación ya no es válida. Entra de nuevo con tu contraseña.",
    submit: "Verificar",
    submitting: "Verificando…",
    back: "Volver",
  },
} as const;
