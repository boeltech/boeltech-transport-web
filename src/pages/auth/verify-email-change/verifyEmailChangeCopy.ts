/**
 * Copy — confirmación de cambio de correo (`/verify-email-change`). Lo común a
 * los enlaces por correo está en `linkCopy`.
 */
export const verifyEmailChangeCopy = {
  pending: {
    title: ["Confirma", "tu nuevo correo"],
    warning: "Se cerrarán todas tus sesiones. Guarda antes tus cambios.",
    body: "Al confirmar, entrarás con el correo donde recibiste este enlace.",
    confirm: "Confirmar cambio",
    confirming: "Confirmando…",
  },
  success: {
    title: "Tu correo cambió",
    label: "Ahora entras con",
    body: "Tu contraseña es la misma. Cerramos tus sesiones; entra de nuevo.",
  },
  dead: "Si ya confirmaste el cambio, entra con tu correo nuevo. Si no, pide otro desde «Mi cuenta».",
  taken: {
    /** En celular se parte antes de «ya». */
    title: "Ese correo ya\u00a0está en\u00a0uso",
    body: "Otra cuenta de tu empresa entra con él. Tu correo no cambió; elige otro en «Mi cuenta».",
  },
} as const;
