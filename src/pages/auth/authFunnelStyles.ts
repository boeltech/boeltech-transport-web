/** Clases compartidas por las páginas de acceso. */

const linkTone = "text-primary-700 dark:text-primary font-medium";

/** «Volver al inicio» y «Contactar soporte»: sin subrayado en reposo. */
export const authFunnelPlainLink = `${linkTone} underline-offset-4 hover:underline`;

export const authFunnelLink = `${linkTone} underline underline-offset-4 decoration-1`;

/** Dentro de un párrafo: agranda el área para el dedo sin mover el texto. */
export const authFunnelInlineLink = `${authFunnelLink} -my-3 inline-block py-3`;
