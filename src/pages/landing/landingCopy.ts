/**
 * Copy de la landing pública (`/welcome`).
 * Láminas `Web-Landing*` (pedido 2026-12-26-landing-acceso-rediseno).
 * Precios y cupos salen de `usePublicOperationalPlans`, nunca de aquí.
 * Los fragmentos del producto son datos de ejemplo fijos.
 */
import { BRAND } from "@shared/ui/brand";

export type LandingFaqItem = {
  question: string;
  answer: string;
};

export const landingCopy = {
  brand: BRAND.productName,
  skipLink: "Saltar al contenido",

  nav: {
    product: "Cómo funciona",
    pricing: "Precios",
    faq: "Preguntas",
    login: "Ya tengo cuenta",
    register: "Probar gratis",
    contactSales: "Contactar ventas",
    menuOpen: "Abrir menú",
    menuClose: "Cerrar menú",
    sectionsLabel: "Secciones",
  },

  hero: {
    title: "Opera tu flota y factura en México.",
    subtitle:
      "El viaje, la Carta Porte, la factura, el cobro y el pago a tus operadores, en un solo lugar.",
    ctaSecondary: "Ver cómo funciona",
    hintClosed: "Te damos de alta con el equipo de ventas.",
    /** Solo con el registro abierto. */
    hintOpen:
      "14 días · 15 timbres de prueba · sin tarjeta · empiezas en Operación Micro",
  },

  trust: {
    ariaLabel: "Facturación fiscal mexicana",
    items: [
      { label: "CFDI 4.0", hint: "Con tu CSD" },
      { label: "Carta Porte 3.1", hint: "Sale con el viaje" },
      { label: "REP", hint: "Al registrar el pago" },
    ],
  },

  journey: {
    id: "evidencia",
    title: "Un viaje, de la salida al cobro",
    subtitle:
      "Capturas el viaje una vez. La Carta Porte, la factura y el cobro salen de ahí.",
    steps: [
      {
        title: "Programas el viaje",
        body: "Unidad, operador, paradas y cargas en el mismo registro.",
      },
      {
        title: "Sale con Carta Porte",
        body: "Se timbra con los datos del viaje y con tu CSD.",
      },
      {
        title: "Facturas",
        body: "El CFDI queda ligado al viaje y se lo envías a tu cliente por correo.",
      },
      {
        title: "Cobras",
        body: "Registras el pago, se emite el REP y baja el saldo del cliente.",
      },
    ],
    trip: {
      code: "TRP-261117-0003",
      status: "En ruta",
      client: "Abarrotes del Centro, S.A. de C.V.",
      stops: [
        { place: "Monterrey", time: "Salió 06:10" },
        { place: "Saltillo", time: "Llegó 07:35" },
        { place: "Torreón", time: "Llega 14:30" },
      ],
      details: [
        { label: "Unidad", value: "TR-104 · Kenworth T680" },
        { label: "Operador", value: "Juan Pérez Ramírez" },
      ],
      lines: [
        {
          label: "Carta Porte 3.1",
          hint: "Con los datos del viaje",
          status: "Timbrada",
          tone: "ok",
        },
        {
          label: "Factura F-1187",
          hint: "$31,920.00",
          status: "Timbrada",
          tone: "ok",
        },
        {
          label: "Cobro",
          hint: "Crédito del cliente",
          status: "Por cobrar",
          tone: "warn",
        },
      ],
    },
  },

  weekly: {
    title: "Lo que revisas cada semana",
    receivables: {
      title: "Cartera",
      body: "Quién te debe, cuánto y desde cuándo.",
      totalLabel: "Por cobrar",
      total: "$173,940.00",
      aging: [
        { label: "0–30 días", amount: "$148,740.00", share: 100, late: false },
        { label: "31–60 días", amount: "$22,000.00", share: 15, late: true },
        { label: "61–90 días", amount: "$3,200.00", share: 3, late: true },
      ],
    },
    payouts: {
      title: "Pagos a operadores",
      body: "El corte se arma con los viajes, los anticipos y los descuentos.",
      totalLabel: "Corte semanal · A pagar",
      total: "$34,050.00",
      rows: [
        { name: "Pedro Ortiz", hint: "5 viajes", amount: "$12,410.00" },
        { name: "Luis Ñuzco", hint: "5 viajes", amount: "$11,240.00" },
        { name: "Héctor Vázquez", hint: "8 viajes", amount: "$10,400.00" },
      ],
    },
    fleet: {
      title: "Flota",
      body: "Qué unidad está lista y cuál anda en viaje.",
      totalLabel: "Tractocamiones",
      total: "3 unidades",
      rows: [
        {
          name: "TR-104",
          hint: "Kenworth T680",
          status: "En viaje",
          tone: "info",
        },
        {
          name: "TR-108",
          hint: "Freightliner Cascadia",
          status: "Disponible",
          tone: "ok",
        },
        {
          name: "TR-112",
          hint: "International LT",
          status: "Disponible",
          tone: "ok",
        },
      ],
    },
  },

  pricing: {
    id: "pricing",
    title: "Pagas por motriz, sin cargo fijo",
    subtitle:
      "Todos los planes hacen lo mismo. Cambian el precio por motriz y los cupos.",
    fleetLabel: "¿Cuántas motrices operas?",
    fleetHint: "No cuentan remolques ni dollies.",
    decrease: "Quitar una motriz",
    increase: "Agregar una motriz",
    perMonth: "al mes",
    perUnit: "por motriz al mes",
    custom: "A la medida",
    matchSuffix: "tu plan",
    planWord: "plan",
    noTax: "sin IVA",
    features: {
      users: "Usuarios",
      branches: "Sucursales",
      stamps: "Timbres por motriz",
      history: "Historial",
    },
    annualNote:
      "Precios en MXN, sin IVA. Para pago anual, consulta con ventas.",
    optionalsNote:
      "En preparación: combustible, mantenimiento y GPS. Se contratarán aparte.",
  },

  faq: {
    id: "faq",
    title: "Preguntas frecuentes",
    items: [
      {
        question: "¿Necesito mi CSD para empezar?",
        answer:
          "No. Puedes operar viajes, flota y clientes desde el alta. Para timbrar facturas y Carta Porte sí necesitas cargarlo.",
      },
      {
        question: "¿Qué es una motriz?",
        answer:
          "El tractocamión o vehículo motriz que opera viajes. No cuenta remolques ni dollies.",
      },
      {
        question: "¿Hay cargo fijo de cuenta?",
        answer: "No. Pagas por motriz al mes.",
      },
      {
        question: "¿Combustible, GPS o mantenimiento están incluidos?",
        answer: "No. Son opcionales aparte y aún no se contratan.",
      },
    ] satisfies readonly LandingFaqItem[],
    /** Solo con el registro abierto; van después del CSD. */
    trialItems: [
      {
        question: "¿Qué incluye la prueba?",
        answer:
          "14 días · sin tarjeta · 15 timbres de prueba · empiezas en Operación Micro.",
      },
      {
        question: "¿Qué pasa al día 15?",
        answer:
          "Habla con ventas para continuar en un plan Operación. La prueba no se convierte sola en un plan de pago.",
      },
    ] satisfies readonly LandingFaqItem[],
  },

  contact: {
    id: "contacto",
    title: "Abrimos tu cuenta contigo",
    lead: "Déjanos tus datos y ventas te busca para el alta.",
    steps: [
      {
        title: "Hablamos de tu operación",
        body: "Te contactamos en menos de 1 hora, en horario laboral.",
      },
      {
        title: "Te llega la invitación",
        body: "Por correo, para crear tu contraseña y entrar.",
      },
      {
        title: "Cargas tu CSD",
        body: "Desde ese momento puedes timbrar.",
      },
    ],
    /** Con el registro abierto, la prueba va primero y ventas queda al lado. */
    open: {
      title: `Prueba ${BRAND.productName} en tu operación`,
      lead: "Crea tu empresa y opera sin tarjeta. Si prefieres hablar antes, déjanos tus datos.",
      hint: "14 días · 15 timbres · sin tarjeta",
    },
  },

  footer: {
    ariaLabel: "Pie de página",
    terms: "Términos",
    privacy: "Privacidad",
    support: "Soporte",
    supportHref: "mailto:soporte@boeltech.com",
    copyright: (year: number) => `© ${year} ${BRAND.companyName}`,
  },
} as const;

/** Preguntas visibles: las de la prueba solo con el registro abierto. */
export function getLandingFaqItems(
  registrationOpen: boolean,
): readonly LandingFaqItem[] {
  const { items, trialItems } = landingCopy.faq;
  if (!registrationOpen) return items;
  return [items[0], ...trialItems, ...items.slice(1)];
}
