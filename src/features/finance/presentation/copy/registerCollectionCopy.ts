/**
 * Copy — formulario único «Registrar cobro» (F1 · C6–C10, C16 · F1b H2–H4).
 */

export const registerCollectionCopy = {
  title: "Registrar cobro",
  channelChip: {
    with_invoice: "Con factura",
    without_invoice: "Sin factura",
  },
  whatYouCollect: "Qué cobras",
  whatYouCollectHint:
    "Un cobro cubre un solo canal. Elige facturas a crédito o viajes Sin factura.",
  /** H2: numeración + subtítulo V3. */
  sectionPayment: {
    number: "1 ·",
    title: "Pago del cliente",
    subtitle: "Lo que recibiste, tal como llegó.",
  },
  /** H2: numeración + subtítulo V3. */
  sectionCoverage: {
    number: "2 ·",
    title: "Qué cubre",
    subtitleWithInvoice: "Facturas a crédito del cliente con saldo.",
    subtitleWithoutInvoice: "Viajes Sin factura del cliente con saldo.",
  },
  zonePayment: "Pago del cliente",
  zoneCoverage: "Qué cubre",
  zoneEffects: "Al registrar",
  amount: "Monto recibido",
  paymentForm: "Forma de pago",
  paymentFormPlaceholder: "Selecciona forma de pago",
  reference: "Referencia",
  referenceOptional: "Opcional",
  paymentDate: "Fecha del cobro",
  paymentTime: "Hora",
  paymentTimeHint: "Va en el comprobante de pago",
  note: "Nota",
  notePlaceholder: "Referencia interna…",
  truncatedOpenPpd:
    "Esta lista no muestra todas las facturas abiertas del cliente. Ajusta el filtro o contacta soporte si faltan documentos.",
  effects: {
    emitsRep: "Se emite 1 comprobante de pago (REP)",
    emitsRepDetail: "Se timbra en segundo plano para el cliente.",
    noRep: "No se emite comprobante de pago (REP)",
    noRepDetail: "Cobro operativo sin factura ni complemento.",
    settled: (labels: string) => `${labels} quedan saldadas`,
    settledDetail: "Salen de Facturas a crédito.",
    partialLeft: (label: string, balance: string) =>
      `${label} queda con saldo de ${balance}`,
    partialLeftDetail: "Sigue en Pago parcial.",
  },
  balanceCard: {
    /** Saldo de documentos elegidos en «Qué cubre» — no AR total del cliente. */
    title: "Saldo de los elegidos",
    dueToday: "Pendiente",
    thisCollection: "Este cobro",
    remaining: "Queda por cubrir",
  },
  /** Paridad sin factura (`OPERATIONAL_RECEIPT_BATCH_BALANCE_CHANGED`). */
  balanceChangedAlert:
    "Los saldos cambiaron mientras capturabas. Ya los actualizamos; revisa el reparto antes de registrar.",
  /** 409 cuando la misma key se reutilizó con fingerprint distinto. */
  paymentIdempotencyConflict:
    "Este intento de cobro ya se usó con otros datos. Cierra y vuelve a abrir Registrar cobro.",
  /** Aviso de cobro repetido (HS-50); textos firmados 2026-12-28. */
  duplicatePayment: {
    title: (n: number) =>
      n === 1 ? "Ya hay un cobro igual" : `Ya hay ${n} cobros iguales`,
    support: (p: {
      paymentCount: number;
      invoiceCount: number;
      /** null: no se sabe cuántas facturas coinciden. */
      matchedCount: number | null;
    }) => {
      const review =
        p.paymentCount === 1
          ? "Revisa si es el mismo pago antes de registrar otro."
          : "Revisa si alguno es el mismo pago antes de registrar otro.";
      if (p.invoiceCount <= 1 || p.matchedCount === null) return review;
      return p.matchedCount === 1
        ? `Coincide 1 de las ${p.invoiceCount} facturas de este cobro. ${review}`
        : `Coinciden ${p.matchedCount} de las ${p.invoiceCount} facturas de este cobro. ${review}`;
    },
    listLabel: "Cobros iguales ya registrados",
    fields: {
      invoice: "Factura",
      amount: "Monto",
      paymentDate: "Fecha de pago",
      paymentForm: "Forma de pago",
      reference: "Referencia",
      createdBy: "Registrado por",
    },
    noReference: "Sin referencia",
    unknownUser: "Usuario no disponible",
    more: (n: number) => `y ${n} más`,
    consequence: (p: {
      invoiceCount: number;
      /** La única factura que coincide; null si son varias o no se sabe. */
      matchedLabel: string | null;
      emitsComplement: boolean;
    }) => {
      const effect = p.emitsComplement
        ? "bajará otra vez el saldo y se generará otro complemento de pago."
        : "bajará otra vez el saldo.";
      const noVoid = "Un cobro con factura no se puede anular en tlamx.";
      if (p.invoiceCount <= 1) return `Si lo registras, ${effect} ${noVoid}`;
      const where = p.matchedLabel
        ? `En ${p.matchedLabel}`
        : "En las que coinciden";
      return `Si lo registras, se guardará el cobro completo de las ${p.invoiceCount} facturas. ${where} ${effect} ${noVoid}`;
    },
    back: "Volver y revisar",
    confirm: "Registrar otro cobro",
    saving: "Guardando...",
  },
  /** Factura de contado (HS-51); textos firmados 2026-12-28. */
  pue: {
    coverageSubtitle: "Factura de contado (PUE).",
    amountHint:
      "Aquí se registra el pago completo. Si al cierre del mes solo pagó una parte, sustitúyela por PPD y registra ahí lo recibido. Si la pagó completa en varios depósitos, no la sustituyas: consulta a tu contador.",
    noRepDetail: "Es una factura de contado (PUE).",
    settled: (label: string) => `${label} queda saldada`,
    success: (amount: string, label: string) => `${amount} en ${label}.`,
    paymentForm: {
      mismatchTitle: "La forma de pago no coincide",
      mismatchBody: (formLabel: string) =>
        `La factura dice ${formLabel}. Si el cliente pagó de otra forma, sustitúyela con la forma real y registra ahí el cobro.`,
      undefinedTitle: "Falta la forma de pago real",
      undefinedBody: (deadline: string | null, closed: boolean) => {
        const paid = deadline
          ? `Si el cliente ya pagó el total a más tardar el ${deadline}`
          : "Si el cliente ya pagó el total";
        const late = closed
          ? " Si no pagó el total a tiempo, sustitúyela por PPD."
          : "";
        return `Esta factura dice “99 · Por definir”. ${paid}, sustitúyela por otra PUE con la forma real y registra ahí el cobro.${late}`;
      },
      substitute: "Sustituir con la forma real",
      askAdmin: "Pide a un administrador o gerente que la sustituya.",
    },
    referencePlaceholder: "Número de transferencia, cheque…",
    paymentDateHint: (deadline: string) =>
      `Usa la fecha en que llegó el dinero, no la de hoy. Debe ser a más tardar el ${deadline}. Si fue cheque y se cobró en otro mes, consulta a tu contador.`,
    validation: {
      dateInFuture: "La fecha del cobro no puede ser posterior a hoy.",
      dateAfterDeadline: (deadline: string) =>
        `El plazo de esta factura terminó el ${deadline}. Si el pago llegó después, sustitúyela por PPD y registra el cobro en la nueva.`,
      dateAfterOriginalDeadline: (month: string, deadline: string) =>
        `Esta factura sustituye a una de ${month}. El pago debía recibirse a más tardar el ${deadline}. Sustitúyela por PPD y registra ahí el cobro.`,
      referenceRequired: (deadline: string) =>
        `El plazo de cobro terminó el ${deadline}. Captura la referencia del pago para registrarlo.`,
    },
    notCollectable: {
      paidTitle: "Esta factura ya está cobrada",
      paidDescription: "No tiene saldo por cobrar.",
      partialTitle: "Esta factura ya tiene un cobro",
      partialDescription:
        "Una factura de contado (PUE) se cobra completa en un solo registro.",
      viewInvoice: "Ver factura",
    },
    loadErrorTitle: "No se pudo cargar la factura",
  },
  columns: {
    invoice: "Factura",
    issued: "Emisión",
    trips: "Viajes",
    balance: "Saldo (MXN)",
    allocation: "Abono (MXN)",
    after: "Saldo después (MXN)",
  },
  footer: {
    selectedPending: "Saldo de los elegidos",
    allocated: "Repartido",
    unallocated: "Por repartir",
    unallocatedIdle: "Captura el monto para repartir",
    /** H3: "facturas" / "viajes" en vez de "documentos"; label forma de pago, no código SAT. */
    channelSummary: (channel: string, n: number, docWord: string, formLabel: string) =>
      `Cobro ${channel} · ${n} ${docWord} · ${formLabel}`,
  },
  resetSuggest: "Volver a sugerir",
  noAllocation: "Sin abono",
  submitIdle: "Registrar cobro",
  submit: (amountLabel: string, n: number, docWord: string) =>
    n === 1
      ? `Registrar ${amountLabel} en 1 ${docWord}`
      : `Registrar ${amountLabel} en ${n} ${docWord}`,
  docWord: {
    with_invoice: { one: "factura", many: "facturas" },
    without_invoice: { one: "viaje", many: "viajes" },
  },
  submitting: "Registrando…",
  cancel: "Cancelar",
  emptyInvoicesTitle: "Sin facturas a crédito con saldo",
  emptyInvoicesDescription:
    "Este cliente no tiene facturas PPD abiertas por cobrar. Las facturas de contado (PUE) se cobran desde la factura.",
  loadErrorTitle: "No se pudieron cargar los documentos",
  loadErrorRetry: "Reintentar",
  missingClientTitle: "Falta el cliente",
  missingClientDescription:
    "Abre Registrar cobro desde la bandeja, la ficha o una factura.",
  validation: {
    amountRequired: "Indica el monto del cobro",
    amountPositive: "El monto debe ser mayor a cero",
    paymentFormRequired: "Selecciona la forma de pago",
    paymentDateRequired: "Indica la fecha del cobro",
    paymentDateFormat: "Usa el formato AAAA-MM-DD",
    /** Pedido 2026-12-07-cobro-fecha-emision · PPD: cobro ≥ emisión más reciente (CDMX). */
    paymentDateBeforeIssuance: (invoiceLabel: string, issuedDateLabel: string) =>
      `La fecha del cobro no puede ser anterior a la emisión de la factura ${invoiceLabel} (${issuedDateLabel}).`,
    paymentTimeFormat: "Usa el formato HH:mm",
    referenceMax: "La referencia no puede exceder 100 caracteres",
    noteMax: "La nota no puede exceder 500 caracteres",
    atLeastOne: "Asigna un abono a al menos un documento",
    unallocatedShort: (x: string) => `Faltan ${x} por repartir`,
    unallocatedOver: (x: string) => `Sobran ${x} por repartir`,
    lineMax: (pendingLabel: string) => `Máximo ${pendingLabel}`,
  },
  excessAlert: (excessLabel: string, pendingLabel: string) =>
    `El cobro excede por ${excessLabel} el saldo de los documentos elegidos (${pendingLabel}). Ajusta el monto o elige más documentos. No se registra saldo a favor: la nota es solo referencia interna y no contabiliza el excedente.`,
  toast: {
    successTitle: "Cobro registrado",
    successWithRep: (amount: string) =>
      `${amount} registrado. El comprobante de pago (REP) se timbra en segundo plano.`,
    successWithoutRep: (n: number) =>
      n === 1 ? "Cobro registrado · 1 viaje" : `Cobro registrado · ${n} viajes`,
    viewCollection: "Ver cobro",
    error: "No se pudo registrar el cobro",
  },
} as const;
