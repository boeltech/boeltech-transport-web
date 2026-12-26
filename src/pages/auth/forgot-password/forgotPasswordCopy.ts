/**
 * Copy de recuperación de contraseña (forgot).
 * Namespace: forgotPassword.copy.*
 */
export const forgotPasswordCopy = {
  title: "Recuperar contraseña",
  description: "Te enviamos un enlace para crear una nueva. Vence en 1 hora.",
  fields: {
    email: "Correo electrónico",
    emailPlaceholder: "tu@empresa.com",
  },
  submit: "Enviar enlace",
  submitting: "Enviando…",
  validationSummaryTitle: "Revisa los datos del formulario",
  backToLogin: "Volver a iniciar sesión",
  success: {
    title: "Revisa tu correo",
    /** No confirma si la cuenta existe (LA7). */
    body: (email: string, company: string) =>
      `Si ${email} tiene cuenta en ${company}, te llegará el enlace. Vence en 1 hora.`,
    spam: "Si no aparece, busca en correo no deseado.",
    resend: "Enviar de nuevo",
    resending: "Enviando…",
    resent: "Lo pedimos de nuevo. Usa el enlace más reciente.",
    devHint:
      "En desarrollo: si no llega el correo, revisa la consola del servidor de API (entrega de correo).",
  },
} as const;
