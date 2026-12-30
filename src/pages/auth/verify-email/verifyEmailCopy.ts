/** Copy — verificación de correo (`/verify-email`). Lo común, en `linkCopy`. */
export const verifyEmailCopy = {
  success: {
    title: ["Correo", "verificado"],
    body: "No tienes que hacer nada más. Puedes cerrar esta página.",
    goDashboard: "Ir al panel",
  },
  dead: "Venció o pediste otro. Usa el más reciente o pide uno desde «Mi cuenta».",
} as const;
