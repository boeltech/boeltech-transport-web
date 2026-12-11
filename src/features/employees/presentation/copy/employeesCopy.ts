/**
 * Namespace: employees.copy.*
 * `list` = catálogo. `detail` / `form` no se reescriben en este pedido.
 */
export const employeesCopy = {
  list: {
    page: {
      title: "Empleados",
      description: "Gestiona el personal de la empresa",
      descriptionManager:
        "Si el conductor no tiene empleado, primero dalo de alta aquí.",
      refreshSuccess: "Lista actualizada",
    },
    actions: {
      create: "Nuevo empleado",
      import: "Importar",
      importAria: "Importar empleados desde archivo",
      clearFilters: "Limpiar filtros",
    },
    filter: {
      showFilters: "Filtros",
      searchPlaceholder: "Nombre, RFC, CURP o número",
      statusLabel: "Estado",
      statusAll: "Todos",
      typeLabel: "Contrato",
      typeAll: "Todos",
      positionLabel: "Puesto",
      positionAll: "Todos",
    },
    table: {
      employee: "Empleado",
      contact: "Contacto",
      department: "Departamento / puesto",
      contract: "Contrato",
      hireDate: "Ingreso",
      status: "Estado",
    },
    chip: {
      status: (label: string) => `Estado: ${label}`,
      type: (label: string) => `Contrato: ${label}`,
      position: (label: string) => `Puesto: ${label}`,
    },
    empty: {
      title: "No se encontraron empleados",
      descriptionClear: "Comienza registrando el primer empleado",
      descriptionFiltered:
        "Nada coincide. Prueba otro nombre, RFC o número, o limpia los recortes.",
    },
    card: {
      actionsAria: "Abrir menú de acciones",
    },
  },
  detail: {
    title: {
      fallback: "Empleado",
    },
    state: {
      notFoundTitle: "Empleado no encontrado",
      notFoundDescription:
        "El empleado que buscas no existe o fue eliminado del catálogo.",
      backToList: "Volver a empleados",
      terminatedRegistration: "Registro dado de baja",
    },
    stat: {
      tenure: {
        title: "Antigüedad",
        descriptionUntilTermination: "Hasta fecha de baja",
      },
      baseSalary: {
        title: "Salario base",
        description:
          "Importe base del corte operativo (caja a dispersar; no es recibo de nómina)",
      },
      contractType: {
        title: "Tipo de contrato",
        description: "Relación laboral declarada",
      },
      imss: {
        title: "Estatus IMSS",
        withNss: "Con registro NSS",
        withoutNss: "Sin NSS",
        descriptionWithNss: "Declarado en nómina",
        descriptionWithoutNss: "Sin número de seguridad social",
      },
    },
    tab: {
      /** NL7 — catálogo: primer tab = «Datos». */
      personal: "Datos",
      contact: "Contacto",
      employment: "Laboral",
      compensation: "Compensación",
    },
    actions: {
      viewDetail: "Ver detalle",
      edit: "Editar",
      terminate: "Dar de baja",
      terminating: "Dando de baja…",
      more: "Más",
      moreAria: "Más acciones",
      cancel: "Cancelar",
      terminateTitle: "¿Dar de baja a este empleado?",
      terminateDescription: (name: string) =>
        `El empleado ${name} quedará marcado como dado de baja. Esta acción no se puede deshacer desde el padrón.`,
      terminateDriverNote:
        "Si está registrado como conductor y no tiene viajes activos ni está en viaje, su rol de conductor se dará de baja automáticamente.",
      terminateTripsHintPrefix: "Si la baja falla por viajes pendientes, revise",
      terminateTripsHintOr: "o",
      linkTrips: "Viajes",
      linkDrivers: "Conductores",
      terminateErrorTitle: "No se pudo dar de baja",
      terminateErrorDriverHint:
        "Puede revisar el módulo Conductores o la lista de Viajes.",
      terminateSuccess: "Empleado dado de baja correctamente",
      terminationDate: "Fecha de baja *",
      terminationReason: "Motivo (opcional)",
      terminationReasonPlaceholder: "Renuncia voluntaria, fin de contrato...",
    },
    alert: {
      goToEdit: "Editar",
      goToDriver: "Ver conductor",
      nssMissing: {
        title: "NSS sin registrar",
        body: "No hay número de seguridad social capturado. Es obligatorio para nómina e IMSS.",
      },
      rfcMissing: {
        title: "RFC pendiente para Carta Porte",
        body: "Puede operar sin RFC. Si figura en un viaje con Carta Porte, complétalo antes de timbrar.",
        chip: "RFC pendiente",
        fieldHint:
          "Opcional en el padrón; necesario al timbrar Carta Porte si va como figura.",
      },
      terminationPlanned: {
        title: "Baja programada próxima",
        body: (days: number) =>
          `La fecha de baja registrada es en ${days} día${days === 1 ? "" : "s"}. Verifica fechas y documentación.`,
      },
      eventualContract: {
        title: "Contrato eventual",
        body: "Controla vigencia y renovaciones según política interna y registro ante IMSS.",
      },
      driverRole: {
        linkConductores: "Conductores",
        linkViajes: "Viajes",
        footerPrefix: "Ver ficha en",
        footerOrTrips: "o revisar",
        pendingTitle: "Conductor con operación pendiente",
        activeTitle: "Registrado como conductor activo",
        statusLine: (statusLabel: string) =>
          `Estado operativo del conductor: ${statusLabel}.`,
        activeTripsLine: (
          count: number,
          codesSuffix: string,
        ) =>
          `Tiene ${count} viaje${count === 1 ? "" : "s"} activo${count === 1 ? "" : "s"} como conductor${codesSuffix}.`,
        blockOnTrip:
          "No podrá darse de baja como empleado hasta finalizar o cancelar el viaje En Ruta, o actualizar el estado en Conductores.",
        blockActiveTrips:
          "No podrá darse de baja como empleado hasta completar o cancelar esos viajes.",
        autoDeactivate:
          "Al dar de baja al empleado, el rol de conductor se desactivará automáticamente si no hay viajes activos ni está en viaje.",
      },
    },
    section: {
      personal: {
        title: "Información personal",
        description:
          "Datos demográficos y de identidad registrados en el expediente.",
      },
      fiscal: {
        title: "Datos fiscales y gobierno",
        description:
          "Identificadores oficiales para nómina, IMSS y obligaciones laborales.",
      },
      medicalNotes: {
        title: "Notas médicas",
        description: "Observaciones de salud relevantes para operación o nómina.",
      },
      contact: {
        title: "Datos de contacto",
        description: "Correo y teléfonos para comunicación operativa.",
      },
      address: {
        title: "Domicilio",
        description:
          "Domicilio personal con códigos SAT cuando el expediente los incluye.",
      },
      emergency: {
        title: "Contacto de emergencia",
        description: "Persona a contactar en incidentes o urgencias.",
      },
      employment: {
        title: "Información laboral",
        description:
          "Contrato, puesto, ubicación y fechas de ingreso o baja en la empresa.",
      },
      notes: {
        title: "Notas internas",
        description: "Observaciones del expediente no visibles en otros módulos.",
      },
      compensation: {
        title: "Sueldo y forma de pago",
        description:
          "Salario base y frecuencia para el corte operativo; el método de pago es de referencia.",
      },
      banking: {
        title: "Datos bancarios",
        description: "Cuenta y CLABE para dispersión del pago al operador.",
        /** F5 R4 — Gerente no edita CLABE (Roles.dc.html). */
        readOnlyReason:
          "La CLABE es a donde se manda el dinero: solo la editan Administrador o Contador.",
      },
      tariff: {
        title: "Tarifa",
        readOnlyBadge: "solo lectura",
        description:
          "La tarifa, su historial y sus pagos se administran en Pagos a operadores.",
        empty: "Sin tarifa asignada",
        viewInOperators: "Ver en Operadores",
        inUse: "En uso",
        nextChange: "Próximo cambio",
        lastPayment: "Último pago",
        from: (date: string) => `desde ${date}`,
        version: (name: string, version: number | null | undefined) =>
          version != null ? `${name} v${version}` : name,
      },
    },
    label: {
      fullName: "Nombre completo",
      birthDate: "Fecha de nacimiento",
      gender: "Género",
      maritalStatus: "Estado civil",
      nationality: "Nacionalidad",
      birthPlace: "Lugar de nacimiento",
      bloodType: "Tipo de sangre",
      curp: "CURP",
      rfc: "RFC",
      nss: "NSS",
      infonavit: "Infonavit",
      email: "Correo electrónico",
      phone: "Teléfono",
      mobilePhone: "Celular",
      street: "Calle",
      neighborhood: "Colonia",
      cityState: "Ciudad / estado",
      postalCode: "C.P.",
      country: "País",
      satLocality: "Localidad SAT",
      reference: "Referencia",
      latitude: "Latitud",
      longitude: "Longitud",
      emergencyName: "Nombre",
      emergencyPhone: "Teléfono",
      emergencyRelationship: "Parentesco",
      employmentType: "Tipo de contrato",
      department: "Departamento",
      position: "Puesto",
      jobTitle: "Título del trabajo",
      workLocation: "Sucursal",
      hireDate: "Fecha de ingreso",
      terminationDate: "Fecha de baja",
      terminationReason: "Motivo de baja",
      baseSalary: "Sueldo",
      salaryType: "Ritmo",
      paymentMethod: "Método de pago",
      account: "Cuenta",
      bankName: "Banco",
      bankAccount: "No. de cuenta",
      bankClabe: "CLABE",
      employeeNumber: "Número de empleado",
    },
    hint: {
      empty: "Sin registrar",
      emptyOptional: "No especificado",
      countryMexico: "México",
    },
    format: {
      headerLine: (
        employeeNumber: string,
        position: string | null,
        department: string | null,
      ) => {
        const parts = [employeeNumber];
        if (position?.trim()) parts.push(position.trim());
        if (department?.trim()) parts.push(department.trim());
        return parts.join(" · ");
      },
      activeTripCodesSuffix: (
        codes: string[],
        maxVisible = 5,
      ): string => {
        if (codes.length === 0) return "";
        const visible = codes.slice(0, maxVisible).join(", ");
        const ellipsis = codes.length > maxVisible ? ", …" : "";
        return ` (${visible}${ellipsis})`;
      },
      localityWithCode: (name: string, code: string | null | undefined) =>
        code ? `${name} (${code})` : name,
    },
  },
  form: {
    edit: {
      title: "Editar empleado",
      subtitle: (
        fullName: string,
        employeeNumber: string,
        position: string | null,
        department: string | null,
      ) => {
        const parts = [fullName, employeeNumber];
        if (position?.trim()) parts.push(position.trim());
        if (department?.trim()) parts.push(department.trim());
        return parts.join(" · ");
      },
      toast: {
        successTitle: "Empleado actualizado",
        successDescription: "Los cambios se guardaron correctamente.",
        errorTitle: "No se pudo guardar",
        addressPartialTitle: "Empleado actualizado, pero falló el domicilio",
        addressPartialDescription:
          "Se guardaron los datos del empleado, pero no se pudo guardar el domicilio. Reintenta desde edición.",
      },
      identityBanner: {
        title: "Número de empleado fijo",
        description:
          "El identificador interno no se puede cambiar después del alta. Actualiza datos personales, contacto y nómina en las secciones siguientes.",
        viewDetail: "Ver detalle del empleado",
      },
    },
    create: {
      title: "Nuevo empleado",
      subtitle: "Completa los pasos para registrar un empleado",
      backLabel: "Volver al listado",
      submit: "Registrar empleado",
      submittingLabel: "Registrando...",
      toast: {
        successTitle: "Empleado registrado",
        addressPartialTitle: "Empleado creado, pero falló el domicilio",
        addressPartialDescription:
          "El empleado se creó correctamente, pero no se pudo guardar el domicilio. Completa el domicilio desde edición.",
        errorRegister: "Error al registrar",
      },
      wizardAriaLabel: "Pasos para registrar un empleado",
    },
    sidebar: {
      title: "Secciones",
      errorsTitle: (count: number, label: string) =>
        `${count} error${count === 1 ? "" : "es"} en ${label}`,
      errorsAria: (count: number) => `${count} errores`,
    },
    section: {
      personal: {
        nav: "Personal",
        title: "Datos personales",
        description: "Nombre, datos demográficos y tipo de sangre.",
      },
      fiscal: {
        title: "Datos fiscales y gobierno",
        description: "CURP, RFC, NSS e Infonavit para nómina e IMSS.",
      },
      contact: {
        nav: "Contacto",
        title: "Datos de contacto",
        description: "Correo y teléfonos para comunicación operativa.",
      },
      address: {
        title: "Domicilio personal (opcional)",
        infoMessage:
          "Uso interno de RRHH. No se usa en viajes ni en Carta Porte. Puedes dejarlo en blanco.",
      },
      emergency: {
        title: "Contacto de emergencia",
        description: "Persona a contactar en incidentes o urgencias.",
      },
      employment: {
        nav: "Laboral",
        title: "Información laboral",
        description: "Contrato, puesto, ubicación y fecha de ingreso.",
      },
      notes: {
        title: "Notas internas",
        description: "Observaciones generales y notas médicas del expediente.",
      },
      compensation: {
        nav: "Compensación",
        title: "Salario y pago",
        description:
          "Salario base y frecuencia del corte operativo (no recibo de nómina).",
      },
      banking: {
        title: "Datos bancarios",
        description: "Cuenta y CLABE para dispersión del pago al operador.",
        /** F5 R4 — Gerente no edita CLABE (Roles.dc.html). */
        readOnlyReason:
          "La CLABE es a donde se manda el dinero: solo la editan Administrador o Contador.",
      },
      review: {
        title: "Revisión",
        description: "Confirma los datos antes de registrar al empleado.",
      },
    },
    label: {
      firstName: "Nombre(s)",
      lastName: "Apellido paterno",
      secondLastName: "Apellido materno",
      birthDate: "Fecha de nacimiento",
      gender: "Género",
      maritalStatus: "Estado civil",
      bloodType: "Tipo de sangre",
      nationality: "Nacionalidad",
      birthPlace: "Lugar de nacimiento",
      curp: "CURP",
      rfc: "RFC",
      nss: "NSS (IMSS)",
      infonavit: "No. Infonavit",
      email: "Correo electrónico",
      phone: "Teléfono",
      mobilePhone: "Celular",
      emergencyName: "Nombre completo",
      emergencyPhone: "Teléfono",
      emergencyRelationship: "Parentesco",
      hireDate: "Fecha de ingreso",
      employmentType: "Tipo de contrato",
      department: "Departamento",
      position: "Puesto",
      jobTitle: "Título del trabajo",
      workLocation: "Sucursal",
      notes: "Notas generales",
      medicalNotes: "Notas médicas",
      baseSalary: "Salario base",
      salaryType: "Frecuencia de pago",
      paymentMethod: "Método de pago",
      bankName: "Banco",
      bankAccount: "Número de cuenta",
      bankClabe: "CLABE interbancaria",
      reviewName: "Nombre",
      reviewHire: "Ingreso / tipo",
      reviewEmail: "Correo",
      reviewAddress: "Domicilio",
    },
    placeholder: {
      firstName: "Juan",
      lastName: "García",
      secondLastName: "López",
      nationality: "Mexicana",
      birthPlace: "Ciudad, estado",
      curp: "GARC850101HDFRZN01",
      rfc: "GARJ850101AB1",
      nss: "12345678901",
      email: "correo@ejemplo.com",
      phone: "55 1234 5678",
      mobilePhone: "55 1234 5678",
      emergencyName: "María García",
      jobTitle: "Operador de transporte",
      notes: "Observaciones o notas adicionales…",
      medicalNotes: "Alergias, condiciones especiales…",
      bankName: "BBVA",
      bankAccount: "012345678901234",
      bankClabe: "012345678901234567",
      select: "Seleccionar",
    },
    hint: {
      legacyOption: (value: string) => `${value} (guardada)`,
      legacyWorkLocation: (value: string) =>
        `Ubicación anterior registrada: ${value}`,
      noBranches:
        "No hay sucursales registradas. Crea al menos una para asignar empleados.",
      reviewEmpty: "—",
    },
    action: {
      cancel: "Cancelar",
      save: "Guardar cambios",
      saving: "Guardando…",
      createBranch: "Crear sucursal",
    },
    validation: {
      summaryEdit: "Revisa los siguientes campos",
      summaryCreate: "Revisa los datos del empleado",
    },
    state: {
      notFoundTitle: "Empleado no encontrado",
      notFoundDescription:
        "El empleado que intentas editar no existe o fue eliminado.",
      backToList: "Volver a empleados",
    },
  },
} as const;

export type EmployeesCopy = typeof employeesCopy;
