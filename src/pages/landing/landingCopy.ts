/**
 * Textos de la landing pública (`/welcome`), versión B.
 * Origen: `handoff-prd-b.md` (pedido 2026-12-27-landing-propuesta-nueva).
 * Los importes de plan salen de `usePublicOperationalPlans` y los del viaje de
 * ejemplo, de `landingExample.ts`: aquí no se escribe ninguno, salvo el pago
 * del operador, que va dentro de una frase y se arma con el ejemplo.
 */
import { BRAND } from "@shared/ui/brand";
import { landingExample, pesos } from "./landingExample";

export type LandingFaqItem = {
  question: string;
  answer: string;
  /** Enlace que acompaña a la respuesta. */
  link?: { label: string; to: string };
};

/** Un título en dos partes: la segunda baja de renglón o sigue, según el ancho. */
export type LandingSplitTitle = readonly [string, string];

/**
 * Rótulo de lo que deja el viaje. Va igual en la portada, el cierre y
 * Dirección. No usar «Utilidad estimada»: en Costos del viaje ese nombre
 * muestra otra cifra, sin restar al operador.
 */
const LEFTOVER_LABEL = "Te quedaron";

export const landingCopy = {
  brand: BRAND.productName,
  skipLink: "Ir al contenido",
  exampleData: "Datos de ejemplo",

  head: {
    title: "tlamx: ¿cuánto te dejó el viaje?",
    /** La misma que `index.html`. */
    description:
      "Sistema para empresas de transporte de carga en México: registras el viaje y ahí mismo llevas la Carta Porte, los gastos, el pago del operador y el cobro.",
  },

  nav: {
    home: "tlamx, inicio",
    account: "La cuenta",
    pricing: "Precio",
    faq: "Preguntas",
    login: "Ya tengo cuenta",
    /** Solo con el registro abierto y confirmado. */
    register: "Crear cuenta",
    contactSales: "Pedir una llamada",
    menuOpen: "Abrir menú",
    menuClose: "Cerrar menú",
    menuLabel: "Menú",
  },

  hero: {
    id: "inicio",
    label: "Cuánto te dejó el viaje",
    title: ["¿Cuánto te dejó", "el viaje", "a Monterrey?"],
    subtitle:
      "tlamx es el sistema para empresas de transporte de carga en México. Registras el viaje y ahí mismo llevas la Carta Porte, los gastos, el pago del operador y el cobro.",
    ctaSecondary: "Ver la cuenta completa",
    freight: "Flete",
    balance: "Saldo",
    leftover: LEFTOVER_LABEL,
  },

  account: {
    id: "cuenta",
    title: ["Así se hace", "la cuenta"],
    intro:
      "Un viaje de tres paradas, desde que se reserva hasta que sabes qué quedó.",
    booked: {
      title: ["Se reserva", "el viaje"],
      body: "Cliente, unidad, operador, paradas y cargas quedan en un solo folio.",
    },
    stamped: {
      title: ["Se timbra", "antes de salir"],
      body: "La factura toma los datos del viaje y lleva el complemento Carta Porte 3.1. Se timbra con tu CSD.",
      calm: "Timbrar no baja tu flete.",
      calmHint: "Aún no hay gastos en el viaje.",
    },
    spent: {
      title: ["En el camino", "se gasta"],
      body: "Cada gasto se registra con su comprobante y con quién lo pagó. En Finanzas cuenta al aprobarse.",
    },
    delivered: {
      title: ["Se entrega", "en Monterrey"],
      body: `Con ${landingExample.trip.distance} recorridos, al operador le tocan ${pesos(landingExample.settlement.perKm)} según su tarifa.`,
    },
    closing: {
      title: LEFTOVER_LABEL,
      note: "Margen operativo en Finanzas, 44.5\u00a0% del flete. Es antes de impuestos, sueldos fijos y otros gastos de tu empresa, sin el IVA ni la retención de la factura.",
    },
    sheets: {
      trip: "Viaje",
      client: "Cliente",
      unit: "Unidad",
      driver: "Operador",
      stops: "Paradas",
      invoice: "Factura",
      stamped: "Timbrada",
      tax: "IVA 16 %",
      withheld: "Retención de IVA 4 %",
      total: "Total de la factura",
      complement: "Complemento Carta Porte 3.1",
      complementHint: "Tres ubicaciones, 2 cargas y T-12 con 1 remolque.",
      expenses: "Gastos del viaje",
      inReview: "En revisión",
      approved: "Aprobado",
      tripStops: "Paradas del viaje",
      stop: "Parada",
      plan: "Plan",
      actual: "Real",
      ledger: "Cuenta del viaje",
      amount: "Importe",
    },
  },

  debts: {
    title: ["Ya se entregó.", "Falta pagar y cobrar."],
    driver: {
      title: "Le debes a Julián",
      body: "El corte semanal suma sus viajes y reembolsos, y descuenta los anticipos. Lo revisas antes de mandarlo a autorización. Es antes de impuestos y no sustituye el recibo de nómina.",
      perKm: "Pago por kilómetro",
      refund: "Reembolso de comida",
      advance: "Anticipo en efectivo del 8\u00a0dic",
      amountLabel: "A pagar por este viaje",
    },
    client: {
      title: `Te debe ${landingExample.trip.clientShort}`,
      body: "Registras el pago, se emite el REP y baja el saldo.",
      payment: "Pago del 14 dic",
      amountLabel: "Saldo de la factura",
    },
    receivables: {
      title: "Quién te debe, cuánto y\u00a0desde cuándo.",
      amountLabel: "Por cobrar",
    },
  },

  readings: {
    title: ["Se captura una vez", "y le sirve a los tres"],
    label: "Quién lee el viaje",
    operations: { title: "Operación", question: "¿Dónde va y qué sigue?" },
    admin: {
      title: "Administración",
      question: "¿Qué falta timbrar, cobrar o pagar?",
      invoice: "timbrada",
      balance: "Saldo después del pago",
      settlement: "Corte de Julián, 7 al 13 dic",
    },
    management: {
      title: "Dirección",
      question: "¿Convino?",
      freight: "Flete",
      cost: "Costo",
      leftover: LEFTOVER_LABEL,
    },
  },

  pricing: {
    id: "pricing",
    title: ["¿Cuántas motrices", "tienes?"],
    subtitle:
      "Pagas por motriz al mes, sin cargo fijo. Todos los planes hacen lo mismo; cambian el precio y los cupos.",
    fleetLabel: "Número de motrices",
    fleetHint:
      "Cuentan los tractocamiones y vehículos motrices. Remolques y dollies no.",
    decrease: "Una motriz menos",
    increase: "Una motriz más",
    slider: "Mover motrices",
    units: (count: number) => `${count} ${count === 1 ? "motriz" : "motrices"}`,
    perMonth: "al mes",
    custom: "A la medida",
    customTotal: "Lo armamos contigo",
    noTax: "MXN, sin IVA",
    optionalsNote:
      "No incluye módulos de combustible, mantenimiento ni GPS. Están en preparación y se contratarán aparte.",
    showRanges: "Ver los cuatro rangos",
    features: {
      units: "Motrices",
      price: "Por motriz al mes",
      users: "Usuarios",
      branches: "Sucursales",
      stamps: "Timbres por motriz",
      history: "Historial",
    },
    /** Cupos en una frase, para celular. */
    summary: {
      stamps: (count: string) => `${count} timbres por motriz`,
      history: (months: string) => `${months} de historial`,
      custom: "Usuarios, sucursales e historial a la medida",
    },
  },

  faq: {
    id: "faq",
    title: "Antes de pedir la llamada",
    items: [
      {
        question: "¿Tengo que capturar lo mismo varias veces?",
        answer:
          "No. La factura, la Carta Porte, el pago del operador y la cartera toman los datos del viaje.",
      },
      {
        question: "¿Necesito mi CSD para empezar?",
        answer:
          "No. Puedes registrar viajes, flota y clientes desde el alta. Para timbrar facturas y Carta Porte sí necesitas cargarlo.",
      },
      {
        question: "Si registro el diésel, ¿ya tengo el módulo de combustible?",
        answer:
          "No. Hoy registras el diésel como gasto del viaje, con litros, importe y comprobante. El módulo de combustible está en preparación y se contratará aparte, igual que mantenimiento y GPS.",
      },
      {
        question: "¿Hay cargo fijo?",
        answer:
          "No. Pagas por motriz al mes. Los precios son en MXN y sin IVA.",
      },
    ] satisfies readonly LandingFaqItem[],
    /** La última pregunta depende del registro público. */
    signup: {
      question: "¿Puedo crear mi cuenta en línea?",
      closed:
        "Por ahora no. Ventas te da de alta y te manda la invitación por correo.",
      open: "Sí. Puedes crearla en línea o pedir que te llamemos.",
    },
  },

  contact: {
    id: "contacto",
    title: ["Platícanos", "de tu flota"],
    promise:
      "Déjanos cuatro datos. Te llamamos en menos de 1\u00a0hora, en horario laboral.",
    steps: [
      "Hablamos de tu operación.",
      "Te llega la invitación por correo y creas tu contraseña.",
      "Cargas tu CSD y empiezas a timbrar.",
    ],
  },

  footer: {
    ariaLabel: "Pie",
    byline: BRAND.productByline,
    terms: "Términos",
    privacy: "Privacidad",
    support: "Soporte",
    supportHref: `mailto:${BRAND.supportEmail}`,
    copyright: (year: number) => `© ${year} ${BRAND.companyName}`,
  },
} as const;

/** Con el registro abierto cambia la respuesta de la última pregunta. */
export function getLandingFaqItems(
  registrationOpen: boolean,
): readonly LandingFaqItem[] {
  const { items, signup } = landingCopy.faq;
  return [
    ...items,
    registrationOpen
      ? {
          question: signup.question,
          answer: signup.open,
          link: { label: landingCopy.nav.register, to: "/register" },
        }
      : { question: signup.question, answer: signup.closed },
  ];
}
