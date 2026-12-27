/**
 * Copy de restablecimiento de contraseña (reset con token).
 * Namespace: resetPassword.copy.*
 */
export const resetPasswordCopy = {
  /** Título del letrero, por renglón. */
  title: ["Crea tu nueva", "contraseña"],
  /** En la placa; el identificador va entre los dos. */
  forCompanyBefore: "Es para entrar a ",
  forCompanyAfter: ".",
  /** Si el enlace no trae la empresa. */
  description: "La usarás la próxima vez que entres.",
  fields: {
    password: "Nueva contraseña",
    passwordPlaceholder: "Tu nueva contraseña",
    confirmPassword: "Repite la contraseña",
    confirmPasswordPlaceholder: "La misma de arriba",
  },
  submit: "Guardar contraseña",
  submitting: "Guardando…",
  loading: "Revisando el enlace…",
  backToLogin: "Volver a iniciar sesión",
  invalid: {
    title: "Este enlace ya no sirve",
    body: "Vence una hora después de pedirlo y solo se usa una vez.",
    requestNew: "Pedir otro enlace",
    backToLogin: "Volver a iniciar sesión",
  },
  /** Falla de red o del servidor: el enlace puede seguir sirviendo. */
  unavailable: {
    title: "No pudimos revisar el enlace",
    body: "Puede ser tu conexión o una falla nuestra. Intenta de nuevo en un momento.",
    retry: "Intentar de nuevo",
    backToLogin: "Volver a iniciar sesión",
    /** Solo para lector de pantalla. */
    stillFailing: "Todavía no pudimos revisarlo.",
  },
  success: {
    title: "Contraseña guardada",
    body: "Ya puedes entrar con ella.",
    goLogin: "Iniciar sesión",
  },
} as const;
