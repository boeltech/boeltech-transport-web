import type { DispatchRunStatus } from "../../domain/billingDispatchRun.types";

export const dispatchRunsCopy = {
  workbench: {
    title: "Envíos",
    description:
      "Manda por correo facturas y comprobantes de pago ya timbrados. Un correo por cliente con enlace para descargar PDF y XML. No factura ni cobra.",
    bucketsAriaLabel: "Etapas de envíos",
    armPeriodCta: "Armar lista del periodo",
    frequenciesCta: "Frecuencias de envío",
    frequenciesAria: "Ir a frecuencias de envío",
    buckets: {
      pending: "Por enviar",
      sent: "Enviados",
      period: "Correo del periodo",
    },
    bucketDescriptions: {
      pending: "Documentos por mandar o reenviar",
      sent: "Ya se mandaron por correo",
      period: "Listas por revisar o con errores",
    },
    /** A1-12 / P2-14 — meta del pipe bajo el conteo. */
    bucketMeta: {
      pending: (invoices: number, reps: number, failed: number) => {
        const inv =
          invoices === 1 ? "1 factura" : `${invoices} facturas`;
        const rep =
          reps === 1 ? "1 comprobante" : `${reps} comprobantes`;
        if (failed > 0) {
          const fail = failed === 1 ? "1 falló" : `${failed} falló`;
          return `${inv} · ${rep} · ${fail}`;
        }
        return `${inv} · ${rep}`;
      },
      sentMonth: (monthLabel: string) => monthLabel,
      periodNeedsAction: (count: number) =>
        count === 1 ? "lista por revisar" : "listas por revisar",
    },
    periodLinkAria: "Ver correo del periodo",
    relatedConfig: {
      label: "Frecuencias de envío",
      description: "Define cada cuánto se agrupa el correo a cada cliente.",
      href: "/settings/billing-schemes",
    },

    /** EN1–EN4 — «Cómo sale». */
    howItSends: {
      filterLabel: "Cómo sale",
      filterAll: "Todos",
      auto: "Sale solo",
      confirm: "Lo confirmas tú",
      none: "Sin frecuencia",
      chip: (label: string) => `Cómo sale: ${label}`,
      nextCut: (label: string) => `Sale solo · ${label}`,
      schemeHint: (scheme: string) => scheme,
      failedLabel: "Falló el envío",
      failedFallback: "Falló el envío automático",
      notSent: "Sin enviar",
      noRecipients: "Sin destinatarios",
      noRecipientsCta: "Agregar en la ficha",
      groupDocs: (count: number) =>
        count === 1 ? "1 documento" : `${count} documentos`,
      sendGroup: "Enviar",
      footerHint:
        "Puedes marcar documentos de varios clientes: sale un correo por cliente.",
      autoOmitHint:
        "Saldrían solos en el próximo corte; si los mandas hoy, el corte los omite.",
    },
    /**
     * R2 (pedido envíos-receptor-vs-cliente-viaje, P3/P5): receptor fuera del
     * padrón → el correo va a los contactos del cliente del viaje.
     */
    receiverFallback: {
      notice: (tripClientName: string) =>
        `Este RFC no está en tus clientes. El correo irá a los contactos de ${tripClientName}.`,
      /** P12 — sin nombre del cliente del viaje (evita «de el»). */
      noticeWithoutClient:
        "Este RFC no está en tus clientes. El correo irá a los contactos del cliente del viaje.",
      addAsClient: "Agregar como cliente",
      /** P10 — alta precargada: en la URL solo viaja el id de la factura. */
      addAsClientHref: (invoiceId: string | null) =>
        invoiceId
          ? `/clients/new?fromInvoice=${encodeURIComponent(invoiceId)}`
          : "/clients/new",
      addAsClientAria: (rfc: string) =>
        `Agregar como cliente: ${rfc} (se abre en otra pestaña)`,
    },
    /** P7 — grupo `fallback:` con RFC genérico (XAXX/XEXX). */
    groupHeading: {
      genericRfcLabels: {
        XAXX010101000: "Público en general",
        XEXX010101000: "Extranjero",
      } as Readonly<Record<string, string>>,
      genericRfc: (label: string, rfc: string) => `${label} (${rfc})`,
    },
    /** P8 — pierna (`split_leg`) con receptor no genérico ≠ RFC de la pierna. */
    splitLegReceiver: {
      notice: (legClientName: string) =>
        `Esta factura está a nombre de otro RFC. El correo irá a los contactos de ${legClientName}, el cliente de esta parte del viaje.`,
      noticeWithoutClient:
        "Esta factura está a nombre de otro RFC. El correo irá a los contactos del cliente de esta parte del viaje.",
    },
    /** Etiquetas tipadas de fila / sheet (F0: anti-redundancia REP). */
    documentLabels: {
      invoice: (folio: string) => folio,
      invoiceFallback: "Factura",
      /** Documento = seudofolio API; sin prefijo largo. */
      rep: (folio: string) => folio,
      repFallback: "REP",
      /** A4 / W5 (`Operate-Envios-PorEnviar`): «P-0312 · Comprobante de pago». */
      repWithSerieFolio: (serieFolio: string) =>
        `${serieFolio} · Comprobante de pago`,
      typeInvoice: "Factura",
      typeRep: "REP",
      /** Aria / tooltip del badge Tipo (explicación larga). */
      typeRepLong: "Comprobante de pago (REP)",
    },
    typeFilter: {
      showFilters: "Filtros",
      label: "Tipo",
      all: "Todos",
      invoice: "Facturas",
      rep: "REPs",
      chip: (label: string) => `Tipo: ${label}`,
      ariaLabel: "Filtrar por tipo de documento",
    },
    pending: {
      searchPlaceholder: "Cliente o folio",
      searchAriaLabel: "Buscar por cliente o folio",
      entityLabelPlural: "documentos",
      loadErrorTitle: "No se pudo cargar la cola",
      loadError: "Error al cargar los documentos por enviar",
      retry: "Reintentar",
      selectAllAria: "Seleccionar todos los documentos de esta página",
      selectDocument: (label: string) => `Seleccionar ${label}`,
      columns: {
        document: "Documento",
        client: "Cliente",
        issuedAt: "Emisión",
        total: "Total (MXN)",
        howItSends: "Cómo sale / estado",
        type: "Tipo",
      },
      selectedHint:
        "Puedes marcar documentos de varios clientes: sale un correo por cliente.",
      sendCta: (count: number) =>
        count === 1 ? "Enviar 1 documento" : `Enviar ${count} documentos`,
      clearSelection: "Quitar selección",
      empty: {
        title: "Todos los documentos listos ya fueron enviados",
        description:
          "No hay facturas ni comprobantes de pago por enviar. Revisa Enviados o Correo del periodo.",
        ctaSent: "Ver enviados",
        noResultsTitle: "Sin resultados",
        withFilters:
          "No hay documentos por enviar con los filtros actuales. Prueba otro folio, cliente, tipo o cómo sale.",
        clearFilters: "Limpiar filtros",
      },
    },
    /** Cola Enviados del workbench. */
    sent: {
      searchPlaceholder: "Cliente o folio",
      searchAriaLabel: "Buscar por cliente o folio",
      entityLabelPlural: "documentos",
      loadErrorTitle: "No se pudo cargar la cola",
      loadError: "Error al cargar los documentos enviados",
      retry: "Reintentar",
      selectAllAria: "Seleccionar todos los documentos de esta página",
      selectDocument: (label: string) => `Seleccionar ${label}`,
      rowActionsAria: (label: string) => `Acciones de ${label}`,
      columns: {
        document: "Documento",
        client: "Cliente",
        sentAt: "Enviado",
        recipients: "A quién",
        how: "Cómo salió",
        result: "Resultado",
        issuedAt: "Fecha emisión",
        total: "Total",
        type: "Tipo",
        actions: "Acciones",
      },
      howPeriodAuto: "Correo del periodo · salió solo",
      howPeriodConfirm: "Correo del periodo · lo confirmaste",
      howFromInvoice: (actor: string) => `Desde la factura · ${actor}`,
      howFromInvoiceNoActor: "Desde la factura",
      howFromPending: (actor: string) => `Por enviar · ${actor}`,
      howFromPendingNoActor: "Por enviar",
      howManual: "Envío manual",
      howUnknown: "—",
      recipientsEmpty: "—",
      recipientsMore: (first: string, extra: number) => `${first} +${extra}`,
      resultSent: "Enviado",
      resultPartial: (email: string) => `Parcial · ${email} rebotó`,
      resultPartialFallback: "Parcial",
      resultFailed: "Falló",
      resultUnknown: "—",
      actions: {
        resend: "Reenviar",
        view: "Ver factura",
      },
      filters: {
        monthLabel: "Mes",
        monthAll: "Todos los meses",
        monthChip: (label: string) => `Mes: ${label}`,
        dateRangeHeading: "Periodo de emisión",
        dateRangePlaceholder: "Filtrar por fecha de emisión",
        chipFrom: (value: string) => `Desde: ${value}`,
        chipTo: (value: string) => `Hasta: ${value}`,
      },
      selectedHint:
        "Puedes marcar documentos de varios clientes: sale un correo por cliente.",
      resendCta: (count: number) =>
        count === 1 ? "Reenviar 1 documento" : `Reenviar ${count} documentos`,
      empty: {
        title: "Aún no hay documentos enviados por correo",
        description:
          "Cuando mandes facturas o comprobantes de pago desde Por enviar, aparecerán aquí para consultar o reenviar.",
        ctaPending: "Ir a Por enviar",
        noResultsTitle: "Sin resultados",
        withFilters:
          "No hay enviados con los filtros actuales. Prueba otra búsqueda, mes o tipo.",
        clearFilters: "Limpiar filtros",
      },
    },

    /** Sheet de confirmación multi-cliente (mixto factura + REP). */
    confirmSheet: {
      title: "Confirmar envío",
      titleResend: "Confirmar reenvío",
      description:
        "Se enviará un correo por cliente con la lista de facturas y comprobantes de pago, y un enlace para descargar PDF y XML. No se regeneran los archivos.",
      /**
       * P2-12 — un solo aviso pre-envío (enlace + segundo plano; en reenvío
       * incluye el aviso de duplicado).
       */
      combinedNotice: {
        title: "Antes de mandar",
        send: [
          "Los archivos se descargan desde el correo (enlace), no van adjuntos.",
          "Sale un correo por cliente con los documentos marcados.",
          "Se procesa en segundo plano: el resultado queda en Enviados y lo que falle vuelve a Por enviar.",
        ] as const,
        resend: [
          "Estos documentos ya se enviaron antes. Reenviar puede duplicar el correo y genera un enlace nuevo; el enlace anterior de este mismo paquete deja de funcionar. No regenera PDF ni XML.",
          "Los archivos se descargan desde el correo (enlace), no van adjuntos.",
          "Se procesa en segundo plano: el resultado queda en Enviados y lo que falle vuelve a Por enviar.",
        ] as const,
      },
      /** @deprecated P2-12 — fusionado en combinedNotice; se conserva por tests viejos. */
      alConfirmar: {
        title: "Al confirmar",
        oneMail:
          "Sale un correo por cliente con los documentos marcados y el enlace de descarga.",
        background:
          "Se procesa en segundo plano: el resultado queda en Enviados y lo que falle vuelve a Por enviar.",
      },
      resendWarning:
        "Estos documentos ya se enviaron antes. Reenviar puede duplicar el correo en la bandeja del cliente y genera un enlace nuevo; el enlace anterior de este mismo paquete deja de funcionar. No se regenera el PDF ni el XML.",
      /** P12 — hint único (sin umbral >4). */
      linkHint:
        "Los archivos se descargan desde el correo (enlace), no van adjuntos.",
      summary: (documentCount: number, clientCount: number) => {
        const docs =
          documentCount === 1
            ? "1 documento"
            : `${documentCount} documentos`;
        const clientes =
          clientCount === 1 ? "1 cliente" : `${clientCount} clientes`;
        return `${docs} · ${clientes}`;
      },
      groupTotal: (amountLabel: string) => `Total ${amountLabel}`,
      groupFolioCount: (n: number) =>
        n === 1 ? "1 documento" : `${n} documentos`,
      recipientsHeading: "Destinatarios",
      recipientsHint:
        "Correo de facturación y contactos que reciben facturas. Puedes desmarcar alguno para este envío.",
      recipientsSelected: (selected: number) =>
        selected === 1
          ? "1 destinatario seleccionado"
          : `${selected} destinatarios seleccionados`,
      zeroSelected: "Marca al menos un destinatario para enviar este cliente.",
      noRecipientsTitle: "Sin destinatarios",
      noRecipients:
        "El cliente no tiene correo de facturación ni contactos que reciban facturas. Los demás clientes sí se pueden enviar.",
      clientLink: "Ir a la ficha del cliente",
      loadingRecipients: "Cargando destinatarios…",
      loadRecipientsError: "No se pudieron cargar los destinatarios.",
      retryRecipients: "Reintentar",
      clientFallback: (shortId: string) => `Cliente ${shortId}`,
      rfcOnlyLabel: "Sin cliente vinculado",
      progress: (current: number, total: number) =>
        total <= 1
          ? "Preparando el correo…"
          : `Preparando el correo ${current} de ${total}…`,
      confirm: "Confirmar envío",
      confirmResend: "Confirmar reenvío",
      cancel: "Cancelar",
      close: "Cerrar",
      submitting: "Preparando…",
      nothingSendable:
        "No hay documentos listos para enviar. Agrega destinatarios o marca al menos un correo por cliente.",
      resultTitle: "Resultado",
      resultOk: "Preparado",
      resultFail: "Error",
      resultSkipped: "Omitido",
      /** P13 — ack inmediato; no afirmar «enviadas». */
      toastQueued: (documentCount: number, clientCount: number) => {
        const docs =
          documentCount === 1
            ? "1 documento"
            : `${documentCount} documentos`;
        const clientes =
          clientCount === 1 ? "1 cliente" : `${clientCount} clientes`;
        return `Correo preparado · ${docs} · ${clientes}`;
      },
      toastQueuedResend: (documentCount: number, clientCount: number) => {
        const docs =
          documentCount === 1
            ? "1 documento"
            : `${documentCount} documentos`;
        const clientes =
          clientCount === 1 ? "1 cliente" : `${clientCount} clientes`;
        return `Reenvío preparado · ${docs} · ${clientes}`;
      },
      toastPartial: (okClients: number, failClients: number) =>
        `Parcial: ${okClients} cliente${okClients === 1 ? "" : "s"} preparados, ${failClients} con error. Revisa el detalle.`,
      toastAllFailed: "No se pudo preparar el envío a ningún cliente",
    },
  },
  tab: {
    title: "Correo del periodo",
    subtitle:
      "Arma la lista del último corte, revisa Facturas y Comprobantes de pago, y manda un correo por cliente. No genera documentos nuevos.",
    executeCta: "Armar lista del periodo",
    backToWorkbench: "Volver a envíos",
    /** Atajo page-local (no ListPageShell.relatedConfig) → Configuración. */
    relatedConfig: {
      label: "Frecuencias de envío",
      description:
        "Define cada cuánto se agrupa el correo a cada cliente.",
      href: "/settings/billing-schemes",
    },
    entityLabelPlural: "listas",
    loadError: "Error al cargar el correo del periodo",
    /** Checklist Operate dismissible (localStorage). */
    checklist: {
      title: "Para mandar el correo del periodo",
      steps: [
        "Frecuencia de envío",
        "Asignar en el cliente",
        "Armar el día de corte",
      ] as const,
      dismiss: "Entendido",
      dismissAriaLabel: "Cerrar guía rápida",
    },
    filters: {
      showFilters: "Filtros",
      statusLabel: "Estado",
      statusAll: "Todos",
      schemeLabel: "Frecuencia de envío",
      schemeAll: "Todas",
      statusPlaceholder: "Estado",
      schemePlaceholder: "Frecuencia de envío",
      all: "Todos",
      chipStatus: (label: string) => `Estado: ${label}`,
      chipScheme: (name: string) => `Frecuencia: ${name}`,
      /** Default on: oculta scheduled+cancelled (automático sin envío). */
      hideEmptyScheduledOn: "Ocultar automáticos sin envío",
      hideEmptyScheduledOff: "Incluir automáticos sin envío",
      hideEmptyScheduledAria: "Ocultar envíos automáticos sin documentos",
    },
    empty: {
      title: "Aún no hay listas del periodo",
      description:
        "Cuando armes el corte o el automático encuentre documentos listos, aparecerán aquí.",
      noSchemesTitle: "Aún no hay frecuencias de envío",
      noSchemesDescription:
        "Agrupa y manda por correo facturas y comprobantes de pago ya emitidos, según el ritmo de cada cliente.",
      noSchemesCta: "Crear frecuencia de envío",
      autoEmptyTitle: "El envío automático no mandó nada",
      autoEmptyDescription:
        "En el corte no había facturas ni comprobantes de pago listos. Cuando ya estén emitidos, arma la lista del periodo. El automático no vuelve a intentar el mismo corte.",
      recorteTitle: "Ninguna lista con estos filtros",
      withFilters:
        "No hay listas con los filtros actuales. Prueba otro estado o frecuencia de envío.",
      clearFilters: "Limpiar filtros",
    },
    table: {
      period: "Periodo",
      scheme: "Frecuencia",
      origin: "Origen",
      documents: "Documentos",
      status: "Estado",
      createdAt: "Creada",
      actions: "Acciones",
      periodCalendar: (inclusiveStart: string, cutDate: string) =>
        `${inclusiveStart} — corte ${cutDate}`,
      periodEvent: (hours: number) => `Últimas ${hours} h`,
    },
    /** A1-18 — columna Documentos. */
    documents: {
      empty: "Nada listo",
      summary: (invoices: number, reps: number, clients: number) => {
        const inv =
          invoices === 1 ? "1 factura" : `${invoices} facturas`;
        const rep =
          reps === 1 ? "1 comprobante" : `${reps} comprobantes`;
        const cli =
          clients === 1 ? "1 cliente" : `${clients} clientes`;
        return `${inv} · ${rep} · ${cli}`;
      },
      /** Q-15 — sin ceros sobrantes. */
      summaryOmitZero: (invoices: number, reps: number, clients: number) => {
        const parts: string[] = [];
        if (invoices > 0) {
          parts.push(invoices === 1 ? "1 factura" : `${invoices} facturas`);
        }
        if (reps > 0) {
          parts.push(reps === 1 ? "1 comprobante" : `${reps} comprobantes`);
        }
        if (clients > 0) {
          parts.push(clients === 1 ? "1 cliente" : `${clients} clientes`);
        }
        return parts.join(" · ") || "Nada listo";
      },
    },
    actions: {
      open: "Abrir",
      reviewAndSend: "Revisar y mandar",
      viewResult: "Ver resultado",
      view: "Ver",
      cancel: "Cancelar envío",
      menuAria: (periodLabel: string) => `Acciones del envío ${periodLabel}`,
    },

    cancelDialog: {
      title: "¿Cancelar este envío?",
      body: "El lote queda cancelado y deja de usarse. No se borra. Después puedes armar otro del mismo corte.",
      keepReviewing: "Seguir revisando",
      confirm: "Cancelar envío",
    },
    origin: {
      manual: "Manual",
      scheduled: "Automático",
    },
    createDialog: {
      title: "Armar lista del periodo",
      description:
        "Se arma el último corte ya cerrado de esa frecuencia. No es el periodo en curso y las fechas no se eligen a mano. Si el automático no encontró listos y ya emitiste documentos, arma la lista aquí. En semanal, el siguiente corte no rescata el periodo previo.",
      schemeLabel: "Frecuencia de envío",
      schemeHint:
        "Semanal, cortes del mes o mensual. La lista usa el corte que ya cerró, no el que está corriendo.",
      schemeSummaryLabel: "Resumen de la frecuencia",
      previewTitle: "Qué entra en esta lista",
      previewEmpty: "Elige una frecuencia para ver qué días entran.",
      previewLoading: "Calculando el último corte cerrado…",
      previewError: "No se pudo calcular el corte.",
      previewRetry: "Reintentar",
      submit: "Armar lista",
      cancel: "Cancelar",
      noSchemes: "No hay frecuencias de envío activas.",
      settingsLink: "Crear frecuencia de envío",
      settingsHref: "/settings/billing-schemes",
      alreadyOpen: {
        title: "Ya hay una lista de este corte",
        bodyOnList:
          "Este corte ya tiene una lista en «Por revisar». No se armó otra. Ábrela en esta pantalla.",
        bodyFromWorkbench:
          "Este corte ya tiene una lista en «Por revisar». No se armó otra. Entra a Correo del periodo y ábrela.",
        dismiss: "Entendido",
      },
    },
  },
  status: {
    draft: "Borrador",
    previewed: "Por revisar",
    send_confirmed: "Enviando",
    sending: "Enviando",
    completed: "Enviada",
    failed: "Con errores",
    cancelled: "Cancelada",
  } satisfies Record<DispatchRunStatus, string>,
  /** Presentación: origin=scheduled + status=cancelled (sin status API nuevo). */
  emptyScheduled: {
    label: "Sin documentos",
    tooltip:
      "Envío automático: no había facturas ni comprobantes de pago listos al corte",
  },
  /** EN6 — tarjetas por frecuencia en Correo del periodo. */
  schemeCards: {
    title: "Próximos cortes",
    nextCut: (label: string) => `Próximo corte: ${label}`,
    daily: "Diario",
    clients: (count: number) =>
      count === 1 ? "1 cliente" : `${count} clientes`,
    autoCount: (count: number) =>
      count === 0
        ? "ninguno sale solo"
        : count === 1
          ? "1 sale solo"
          : `${count} salen solos`,
    loading: "Cargando frecuencias…",
  },
  itemStatus: {
    listed: "En lista",
    skipped: "Omitido",
    queued: "En cola",
    sent: "Enviado",
    failed: "Fallido",
  },
  detail: {
    titleFallback: "Lista del periodo",
    titleCalendar: (inclusiveStart: string, inclusiveEnd: string) =>
      `Lista del periodo · ${inclusiveStart}–${inclusiveEnd}`,
    titleEvent: (hours: number) => `Lista del periodo · últimas ${hours} h`,
    /** Lead opcional ≤1 línea; detalle pulido omite subtítulo (CutBar + anclas bastan). */
    pageSubtitle: "",
    /** P2-22 — subtítulo de resultado (automática). */
    subtitleSentAlone: (schemeLabel: string, whenLabel: string) =>
      `${schemeLabel} · salió sola el ${whenLabel}`,
    /** P2-22 — subtítulo de resultado (confirmada a mano). */
    subtitleSentConfirmed: (schemeLabel: string, whenLabel: string) =>
      `${schemeLabel} · salió el ${whenLabel}`,
    subtitleClosedCut: (schemeName: string) =>
      `Último corte cerrado · ${schemeName}`,
    loadErrorTitle: "No se pudo cargar la lista del periodo",
    loadError: "Intenta de nuevo. Si persiste, vuelve a Correo del periodo.",
    retry: "Reintentar",
    i1Banner:
      "Esto solo manda por correo lo ya timbrado. No factura ni cobra.",
    failedResult: {
      title: (failed: number, total: number) =>
        failed === 1 && total === 1
          ? "El cliente no recibió el correo"
          : `${failed} de ${total} clientes no recibieron el correo`,
      body: "Los documentos fallidos volvieron a Por enviar con la causa del rebote.",
      cta: "Ir a Por enviar",
    },
    emptyScheduledAlert: {
      title: "No se mandó nada en el corte automático",
      body: "No había facturas ni comprobantes de pago listos al corte. Si generas documentos después el mismo día, arma la lista del periodo. En corte semanal, el siguiente corte no incluye este periodo.",
      cta: "Armar lista del periodo",
    },
    periodCalendar: (
      inclusiveStart: string,
      inclusiveEnd: string,
      cutDate: string,
    ) =>
      `Viajes que cerraron del ${inclusiveStart} al ${inclusiveEnd}. El ${cutDate} es el día del corte y no entra.`,
    periodEvent: (hours: number) =>
      `Viajes que cerraron en las últimas ${hours} horas, hasta ahora.`,
    periodShortCalendar: (inclusiveStart: string, inclusiveEnd: string) =>
      `${inclusiveStart} – ${inclusiveEnd}`,
    periodShortEvent: (hours: number) => `Últimas ${hours} h`,
    datesFixedNote: "Las fechas las fija la frecuencia; no se pueden cambiar.",
    schemeTypeLabel: (name: string) => `Frecuencia de envío: ${name}`,
    originScheduled: "Sin confirmar (automático)",
    originManual: "Con confirmar",
    refreshPreview: "Actualizar lista",
    cancelRun: "Cancelar envío",
    sendCta: "Mandar el correo del periodo",
    resendCta: "Reenviar seleccionados",
    moreActions: "Más",
    backToList: "Volver a Correo del periodo",
    backToWorkbench: "Volver a envíos",
    backToInvoice: "Volver a la factura",
    cutBar: {
      ariaLabel: "Contexto del corte",
      periodLabel: "Periodo",
      frequencyLabel: "Frecuencia de envío",
      countsAria: "Conteos tipados",
      pendingNote: (count: number) =>
        count === 1
          ? "Falta 1 por generar: no se incluye en este correo."
          : `Faltan ${count} por generar: no se incluyen en este correo.`,
    },
    decisionSummary: (
      invoiceCount: number,
      repCount: number,
      clientCount: number,
      pendingCount: number,
    ) => {
      const parts: string[] = [];
      if (invoiceCount > 0) {
        parts.push(
          invoiceCount === 1
            ? "1 factura lista"
            : `${invoiceCount} facturas listas`,
        );
      }
      if (repCount > 0) {
        parts.push(
          repCount === 1
            ? "1 comprobante de pago listo"
            : `${repCount} comprobantes de pago listos`,
        );
      }
      if (parts.length === 0) {
        parts.push("Nada listo");
      }
      const clientes =
        clientCount === 1 ? "1 cliente" : `${clientCount} clientes`;
      const pendientes =
        pendingCount === 1
          ? "1 pendiente por generar"
          : `${pendingCount} pendientes por generar`;
      return `${parts.join(" · ")} para ${clientes} · ${pendientes}`;
    },
    onlyRepsInBatch: "Solo comprobantes de pago en esta lista.",
    linkHint:
      "Los archivos se descargan desde el correo (enlace), no van adjuntos.",
    zipTooLargeError:
      "El paquete excede el tamaño de correo. Reenvía en lotes menores o envía documentos individuales.",
    sendingBanner: "Envío en curso. Esta pantalla se actualiza sola.",
    footNote:
      "Destinatarios de este envío se confirman al mandar (lista efímera). Un correo por cliente; no borra contactos del maestro.",
    counts: {
      pendingStamp: "Faltan",
      readyToSend: "Listos",
      readyInvoices: "Facturas",
      readyReps: "Comprobantes",
      alreadySent: "Ya enviados",
      /** @deprecated pulido D5 — no badge «Listos»; usar quietCount. */
      readyBadge: "Listos",
      quietReady: (count: number) =>
        count === 1 ? "1 listo" : `${count} listos`,
      /** Completada: sin «Listos»; evidencia de incluidos. */
      quietIncluded: (count: number) =>
        count === 1 ? "1 incluido" : `${count} incluidos`,
    },
    skippedNote: (count: number) =>
      count === 1
        ? "1 documento ya enviado antes (omitido de este correo)."
        : `${count} documentos ya enviados antes (omitidos de este correo).`,
    alreadySent: {
      title: "Ya enviados en este periodo",
      description:
        "No compite con Mandar. Solo reenvía lo ya despachado.",
      collapsedHint: (count: number) =>
        count === 1 ? "· 1 documento" : `· ${count} documentos`,
      expand: "Ver ya enviados",
      collapse: "Ocultar ya enviados",
      selectAll: "Seleccionar todos",
      clearSelection: "Quitar selección",
      selectClient: "Seleccionar del cliente",
      emptyBucket: "Ningún documento ya enviado en este periodo.",
      emptyInvoices: "Ninguna factura ya enviada en este periodo.",
      emptyReps:
        "No hay comprobantes de pago timbrados en este periodo ya enviados.",
    },
    sections: {
      invoices: "Facturas",
      invoicesAnchor: "Viajes que ya cerraron en este periodo",
      reps: "Comprobantes de pago",
      repsAnchor: "Comprobantes timbrados en este periodo",
      /** @deprecated usar repsAnchor — se conserva por tests legacy de hint. */
      repsPeriodHint: "Comprobantes timbrados en este periodo",
      emptyReadyInvoices: "Ninguna factura lista en este periodo.",
      emptyReadyReps:
        "No hay comprobantes de pago timbrados en este periodo.",
      emptyReadyRepsHint:
        "Si faltan, revisa Cobros / pagos timbrados del cliente.",
      expandDocs: "Ver documentos",
      collapseDocs: "Ocultar documentos",
    },
    /** Columnas de tablas densas Facturas / Comprobantes (Mesa de corte). */
    table: {
      folio: "Folio",
      client: "Cliente",
      /** @deprecated pulido D7 — columna Id retirada de la tabla ancla. */
      id: "Id",
      status: "Estado",
      readyStatus: "Listo",
    },
    /**
     * P9 — aviso por fila (documento) cuando el CFDI se emitió a un RFC ≠ al de
     * la ficha del cliente del ítem. {client} = nombre del cliente del ítem; sin
     * nombre → su RFC; sin ninguno → `buckets.clientFallback(shortId)`.
     */
    receiverNotice: {
      /** Sin razón social → solo el RFC. */
      receiver: (name: string, rfc: string) => `${name} · ${rfc}`,
      fallbackPending: (receiver: string, client: string) =>
        `Emitida a ${receiver}, que no está en tus clientes. El correo irá a los contactos de ${client}.`,
      fallbackSent: (receiver: string, client: string) =>
        `Emitida a ${receiver}, que no estaba en tus clientes. El correo se mandó a los contactos de ${client}.`,
      splitPending: (receiver: string, client: string) =>
        `Emitida a ${receiver}. El correo irá a los contactos de ${client}, el cliente de esta parte del viaje.`,
      splitSent: (receiver: string, client: string) =>
        `Emitida a ${receiver}. El correo se mandó a los contactos de ${client}, el cliente de esta parte del viaje.`,
    },
    buckets: {
      pendingTitle: "Faltan por generar",
      pendingNote:
        "No se incluyen en este correo. Genera la factura y actualiza la lista.",
      pendingCollapsedSummary: (count: number) =>
        count === 1
          ? "1 pendiente por generar (no va en este correo)"
          : `${count} pendientes por generar (no van en este correo)`,
      expandPending: "Ver pendientes",
      collapsePending: "Ocultar pendientes",
      readyTitle: "Listos para enviar",
      emptyBucket: "Ninguno en este periodo.",
      stampCta: "Generar factura",
      tripFallback: "Viaje",
      invoiceLabel: (number: string) => `Factura ${number}`,
      invoiceFallback: "Sin número de factura",
      repLabel: (folio: string) => `Comprobante de pago · ${folio}`,
      repFallback: "Comprobante de pago",
      clientFallback: (shortId: string) => `Cliente ${shortId}`,
      clientGroup: (name: string, count: number) =>
        `${name} (${count} documento${count === 1 ? "" : "s"})`,
      clientGroupPending: (name: string, count: number) =>
        `${name} (${count} pendiente${count === 1 ? "" : "s"})`,
      recipientsSelected: (selected: number, total: number) =>
        `${selected} de ${total} destinatario${total === 1 ? "" : "s"}`,
      showMoreFolios: (n: number) =>
        n === 1 ? "Ver 1 más" : `Ver las ${n} restantes`,
      showFewerFolios: "Ver menos",
      zeroRecipientsBadge: "Sin destinatarios",
    },
    recipients: {
      title: "Destinatarios de este envío",
      empty:
        "Sin destinatarios. Agrega correo de facturación o contactos que reciban facturas en el cliente.",
      zeroSelected:
        "Marca al menos un destinatario por cliente antes de mandar.",
      hint:
        "Correo de facturación y contactos que reciben facturas. Los cambios solo aplican a este envío; no borra contactos del maestro.",
      sentTitle: "Enviado a",
      failedTitle: "No se pudo enviar a",
      receiptEmpty: "Sin snapshot de destinatarios.",
    },
    confirm: {
      title: "¿Mandar el correo del periodo?",
      emailNote:
        "Se enviará un correo por cliente con Facturas y/o Comprobantes de pago, y un enlace para descargar PDF y XML en un ZIP. No se regeneran los archivos.",
      summaryClients: (n: number) =>
        n === 1 ? "1 cliente" : `${n} clientes`,
      summaryInvoices: (n: number) =>
        n === 1 ? "1 factura" : `${n} facturas`,
      summaryReps: (n: number) =>
        n === 1
          ? "1 comprobante de pago"
          : `${n} comprobantes de pago`,
      summaryRecipients: (n: number) =>
        n === 1 ? "1 destinatario" : `${n} destinatarios`,
      recipientsNote:
        "Ajusta los destinatarios de este envío. No borra contactos del maestro.",
      pendingWarningTitle: "Faltan por generar",
      pendingWarning:
        "Hay facturas pendientes por generar que no se incluirán. Puedes mandar igualmente o generarlas y actualizar la lista.",
      submit: "Mandar el correo",
      cancel: "Cancelar",
      noReady:
        "No hay facturas ni comprobantes de pago listos. Genera al menos uno o actualiza la lista.",
      recipientsRequired:
        "Hay clientes sin destinatarios. Marca al menos un correo por cliente o corrige el maestro del cliente.",
      recipientKeyInvalid:
        "Algún destinatario ya no es válido. Actualiza la lista e inténtalo de nuevo.",
    },
    resendConfirm: {
      title: "¿Reenviar documentos ya enviados?",
      riskNote:
        "No se regeneran el PDF ni el XML. Solo se reenvía el correo con los archivos ya generados. Por defecto estos documentos se omiten del envío normal.",
      emailNote:
        "Se reenviará un correo por cliente solo con los documentos que marcaste y un enlace nuevo para descargar PDF y XML en un ZIP. El enlace anterior de este mismo paquete deja de funcionar; un envío con otros documentos no afecta ese enlace. No se regeneran los archivos.",
      summaryClients: (n: number) =>
        n === 1 ? "1 cliente" : `${n} clientes`,
      summaryInvoices: (n: number) =>
        n === 1 ? "1 factura" : `${n} facturas`,
      summaryReps: (n: number) =>
        n === 1
          ? "1 comprobante de pago"
          : `${n} comprobantes de pago`,
      summaryRecipients: (n: number) =>
        n === 1 ? "1 destinatario" : `${n} destinatarios`,
      recipientsNote:
        "Destinatarios de este envío (solo clientes del reenvío). No borra contactos del maestro.",
      submit: "Confirmar reenvío",
      cancel: "Cancelar",
      zeroSelected:
        "Marca al menos un destinatario por cliente del reenvío antes de confirmar.",
      forceResendInvalid:
        "Algún documento ya no se puede reenviar en este envío. Actualiza la lista e inténtalo de nuevo.",
      cooldown:
        "Espera unos segundos antes de reenviar estos documentos.",
    },
    result: {
      title: "Envío en curso",
      completed: "El envío terminó. Revisa el detalle por cliente.",
      error: "El envío falló",
      itemError: "Error de envío",
      errorHint:
        "Revisa el resultado por cliente o arma un nuevo envío del periodo para reintentar.",
      byClientTitle: "Resultado por cliente",
      byClientDescription: "A quién se envió y qué documentos iban.",
      colClient: "Cliente",
      colRecipients: "Destinatarios",
      colFolios: "Documentos",
      colStatus: "Resultado",
      statusSent: "Enviado",
      statusFailed: "Fallido",
      statusMixed: "Parcial",
      folioCount: (n: number) =>
        n === 1 ? "1 documento" : `${n} documentos`,
      recipientCount: (n: number) =>
        n === 1 ? "1 destinatario" : `${n} destinatarios`,
      recipientsEmpty: "—",
      recipientsMore: (first: string, extra: number) =>
        `${first} +${extra}`,
      documentsEmpty: "—",
      footerHint:
        "Destinatarios con que salió el correo (fotografía del envío).",
      expandFolios: "Ver documentos",
      noReceipts: "Sin detalle de destinatarios para este cliente.",
    },
  },
  toast: {
    runCreated: "Lista para revisar",
    previewUpdated: "Lista actualizada",
    sendConfirmed: "Envío confirmado",
    sendFailedTitle: "No se pudo enviar las facturas",
    cancelled: "Envío cancelado",
    error: "No se pudo completar la operación",
  },
} as const;
