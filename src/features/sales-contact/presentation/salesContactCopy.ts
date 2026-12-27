/**
 * Textos del formulario de contacto.
 * Láminas `Web-Landing` y `Web-Landing-Contacto-Estados`. Lo que menciona
 * WhatsApp llega con F5, cuando exista el número.
 */
export const salesContactCopy = {
  title: "Cuéntanos de tu flota",
  fields: {
    name: { label: "Tu nombre", placeholder: "Rosa Alcántara" },
    company: { label: "Empresa", placeholder: "Transportes Alcántara" },
    phone: { label: "Teléfono", placeholder: "55 0000 0000" },
    fleetUnits: { label: "Motrices", placeholder: "10" },
  },
  errors: {
    name: "Escribe tu nombre.",
    company: "Escribe el nombre de tu empresa.",
    phone: "Escribe los 10 dígitos.",
    fleetUnits: "Escribe un número del 1 al 9999.",
  },
  submit: "Enviar mis datos",
  submitting: "Enviando…",
  retry: "Intentar de nuevo",
  failure: {
    generic: "No pudimos enviar tus datos. Siguen aquí: intenta de nuevo.",
    unconfirmed:
      "No pudimos confirmar si tus datos llegaron. Siguen aquí: intenta de nuevo.",
    rateLimit:
      "Demasiados intentos. Tus datos siguen aquí: espera hasta 10 minutos e intenta de nuevo.",
    /** Con F5, la última frase ofrece WhatsApp. */
    captchaNotLoaded:
      "No pudimos cargar la verificación de seguridad y tus datos no se enviaron. Siguen aquí: intenta de nuevo. Si vuelve a pasar, desactiva tu bloqueador de anuncios o prueba en otro dispositivo.",
    captchaRequired:
      "Falta la verificación de seguridad. Tus datos siguen aquí: completa el recuadro de abajo e intenta de nuevo.",
    captchaRejected:
      "No se aprobó la verificación de seguridad. Tus datos siguen aquí: intenta de nuevo.",
  },
  privacy: "Usamos tus datos solo para contactarte.",
  privacyLink: "Política de privacidad",
  success: {
    title: "Recibimos tus datos",
    body: (phone: string) =>
      `Ventas te llamará al ${phone} en menos de 1 hora, en horario laboral.`,
  },
  /** Lámina `Web-Landing-Corregir-Telefono`. */
  correction: {
    question: "¿Te equivocaste de número?",
    open: "Corregir teléfono",
    title: "Corrige tu teléfono",
    submit: "Enviar corrección",
    cancel: "Cancelar",
    samePhone: "Escribe un número distinto.",
    failure: {
      generic: "No pudimos enviar la corrección. Intenta de nuevo.",
      unconfirmed:
        "No pudimos confirmar si la corrección llegó. Intenta de nuevo.",
      rateLimit:
        "Demasiados intentos. Espera hasta 10 minutos e intenta de nuevo.",
    },
    successTitle: "Corregimos tu teléfono",
  },
} as const;
