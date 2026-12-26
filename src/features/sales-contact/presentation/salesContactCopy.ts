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
    rateLimit:
      "Hiciste varios intentos seguidos. Tus datos siguen aquí: espera unos minutos e intenta de nuevo.",
    captcha:
      "Falta la verificación de seguridad. Tus datos siguen aquí: complétala e intenta de nuevo.",
  },
  privacy: "Usamos tus datos solo para contactarte.",
  privacyLink: "Política de privacidad",
  success: {
    title: "Recibimos tus datos",
    body: (phone: string) =>
      `Ventas te llamará al ${phone} en menos de 1 hora, en horario laboral.`,
  },
} as const;
