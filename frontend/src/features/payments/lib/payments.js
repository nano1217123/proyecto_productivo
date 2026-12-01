// Utilidades de presentación del módulo de pagos.
// La autorización real ocurre en el backend; esto solo decide qué mostrar.

export const ROLES_PAGADORES = ["admin", "usuario_particular"];

export function puedePagar(rol) {
  return ROLES_PAGADORES.includes(rol);
}

const NOMBRES_SEDE = {
  "jj-poblado": "JJ GYM El Poblado",
  "power-laureles": "Power Laureles",
  "fit-belen": "Fit Lab Belén",
};

export function nombreSede(slug) {
  return NOMBRES_SEDE[slug] || slug;
}

export function nombrePlan(plan) {
  return plan === "suscripcion_sede"
    ? "Suscripción de sede"
    : "Suscripción personal";
}

const formatoCop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

// Wompi trabaja en centavos: 4000000 centavos = $ 40.000 COP.
export function formatearCop(centavos) {
  if (!Number.isFinite(centavos)) return "—";
  return formatoCop.format(centavos / 100);
}

const formatoUsd = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "USD",
  currencyDisplay: "code",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

// Precio de referencia: 15000 centavos USD = USD 150.
export function formatearUsd(centavos) {
  if (!Number.isFinite(centavos)) return "—";
  return formatoUsd.format(centavos / 100);
}

// Tasa USD → COP con separadores locales: "4000" → "4.000".
export function formatearTasa(tasa) {
  const valor = Number(tasa);
  if (!tasa || !Number.isFinite(valor)) return null;
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: 4 }).format(valor);
}

export function nombrePeriodo(periodo) {
  return periodo === "mensual" ? "mes" : periodo;
}

// --- Suscripción de sede ---------------------------------------------------
// El estado y las fechas vienen del backend. Las fechas se muestran en hora
// de Colombia, la misma zona con la que el backend calcula el vencimiento.
export const ESTADOS_SUSCRIPCION = {
  activa: { etiqueta: "Activa", tono: "exito" },
  vencida: { etiqueta: "Vencida", tono: "error" },
  sin_suscripcion: { etiqueta: "Sin suscripción", tono: "neutro" },
};

export function estadoSuscripcion(suscripcion) {
  return ESTADOS_SUSCRIPCION[suscripcion?.estado] ?? ESTADOS_SUSCRIPCION.sin_suscripcion;
}

// «Renovar» si la sede está vigente; «Pagar» si nunca se pagó o ya venció.
export function accionSuscripcion(suscripcion) {
  return suscripcion?.estado === "activa" ? "Renovar" : "Pagar";
}

const formatoFechaColombia = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

export function formatearFechaColombia(fecha) {
  const d = fecha ? new Date(fecha) : null;
  return d && Number.isFinite(d.getTime()) ? formatoFechaColombia.format(d) : null;
}

// Vencimiento de la sede en hora de Colombia, o null si aún no hay un pago
// aprobado que haya concedido vigencia (no se inventa una fecha).
export const SIN_VENCIMIENTO = "Aún no hay pagos aprobados para esta sede.";

export function vencimientoSuscripcion(suscripcion) {
  const vence = formatearFechaColombia(suscripcion?.vigente_hasta);
  if (!vence) return null;
  return suscripcion.estado === "activa" ? `Vence el ${vence}` : `Venció el ${vence}`;
}

// Texto que explica desde cuándo contará el mes que se va a pagar.
export function explicacionVigencia(suscripcion) {
  const vence = formatearFechaColombia(suscripcion?.vigente_hasta);
  // La fecha puede terminar en «p. m.»: el texto no pone un punto justo después.
  if (suscripcion?.estado === "activa" && vence) {
    return `La sede está vigente hasta el ${vence}; si Wompi aprueba el pago, se suma un mes desde ese vencimiento.`;
  }
  if (suscripcion?.estado === "vencida" && vence) {
    return `La suscripción venció el ${vence}; si Wompi aprueba el pago, la sede queda vigente un mes desde la aprobación.`;
  }
  return "Si Wompi aprueba el pago, la sede queda vigente un mes desde la aprobación.";
}

// Solo se redirige a URLs HTTPS de Wompi.
export function esUrlCheckoutWompi(url) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      (u.hostname === "wompi.co" || u.hostname.endsWith(".wompi.co"))
    );
  } catch {
    return false;
  }
}

// Último pago iniciado en esta pestaña. Se guarda antes de ir a Wompi para
// identificar el pago al volver si la URL de retorno no trae la referencia
// (por ejemplo, en local, donde Wompi no admite redirect-url).
const CLAVE_ULTIMO_PAGO = "jjgym:pagos:ultima-referencia";
const REFERENCIA_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

export function esReferenciaValida(valor) {
  return typeof valor === "string" && REFERENCIA_REGEX.test(valor);
}

export function guardarUltimaReferencia(referencia) {
  try {
    sessionStorage.setItem(CLAVE_ULTIMO_PAGO, referencia);
  } catch {
    // Sin almacenamiento (modo privado estricto): la URL de retorno basta.
  }
}

export function leerUltimaReferencia() {
  try {
    const valor = sessionStorage.getItem(CLAVE_ULTIMO_PAGO);
    return esReferenciaValida(valor) ? valor : null;
  } catch {
    return null;
  }
}

// Presentación de cada estado del intento. El estado siempre viene del
// backend; aquí solo se decide el texto y el color.
export const ESTADOS_PAGO = {
  PENDIENTE: {
    titulo: "Pago pendiente",
    descripcion:
      "Wompi aún no confirma el resultado. Esta página se actualizará sola.",
    tono: "pendiente",
  },
  APROBADO: {
    titulo: "Pago aprobado",
    // Solo el estado del pago: no sugiere que el plan se activó o renovó.
    descripcion: "Wompi confirmó este pago.",
    tono: "exito",
  },
  RECHAZADO: {
    titulo: "Pago rechazado",
    descripcion:
      "La entidad financiera no aprobó el pago. No se realizó ningún cobro; puedes intentarlo de nuevo.",
    tono: "error",
  },
  ANULADO: {
    titulo: "Pago anulado",
    descripcion: "El pago fue anulado después de procesarse.",
    tono: "error",
  },
  ERROR: {
    titulo: "Error en el pago",
    descripcion:
      "Ocurrió un error al procesar el pago en Wompi. Puedes intentarlo de nuevo.",
    tono: "error",
  },
};

export function esEstadoFinal(estado) {
  return estado in ESTADOS_PAGO && estado !== "PENDIENTE";
}

// Dónde se paga: el panel de suscripciones de sedes para un admin, la página
// de pagos para el usuario particular.
function destinoPagos(pago) {
  return pago?.gym_slug
    ? { href: "/dashboard?seccion=suscripcion", volver: "Ver suscripciones de mis sedes" }
    : { href: "/dashboard/pagos", volver: "Volver a la suscripción" };
}

// Qué muestra la página de resultado para un intento consultado al backend:
// etiqueta, título, explicación, una nota opcional y las acciones (la
// principal primero).
// - `consultando`: la página todavía consulta y concilia sola (ventana
//   automática); si no, el usuario usa «Consultar de nuevo», que repite la
//   misma consulta y conciliación sobre el mismo intento y nunca crea otro.
// - `cierreConfirmado`: la última conciliación consultó a Wompi y confirmó
//   que no hay transacciones pendientes ni aprobadas (puede_reintentar). Solo
//   entonces se ofrece «Intentar el pago de nuevo».
// - `errorConciliacion`: la última consulta a Wompi falló.
export function presentacionResultado(pago, { consultando = false, cierreConfirmado = false, errorConciliacion = false } = {}) {
  const destino = destinoPagos(pago);
  const consultar = { tipo: "consultar", texto: "Consultar de nuevo" };
  const reintentar = { tipo: "enlace", texto: "Intentar el pago de nuevo", href: destino.href };
  const volver = { tipo: "enlace", texto: destino.volver, href: destino.href };
  const avisoError = "No pudimos comunicarnos con Wompi para verificarlo. Vuelve a consultar en unos segundos.";

  if (pago.estado === "PENDIENTE" && !pago.transaccion_registrada && !cierreConfirmado) {
    // Sin transacción registrada, pero sin confirmar con Wompi: el pago puede
    // estar aprobado y el webhook venir retrasado. No se ofrece pagar otra vez.
    return {
      etiqueta: "Sin confirmar", tono: "pendiente", titulo: "Aún no pudimos confirmar el estado del pago",
      descripcion: consultando
        ? "Estamos verificando con Wompi si este intento tiene un pago registrado. No inicies otro pago hasta saberlo."
        : "Wompi todavía no nos ha confirmado si este intento tiene un pago registrado. Pulsa «Consultar de nuevo» antes de iniciar otro pago.",
      nota: errorConciliacion ? avisoError : null,
      acciones: [consultar, volver],
    };
  }
  if (pago.estado === "PENDIENTE" && !pago.transaccion_registrada) {
    // Confirmado con Wompi: no hay ningún pago para este intento. No hubo cobro.
    return {
      etiqueta: "Sin completar", tono: "pendiente", titulo: "Pago sin completar",
      descripcion: "Wompi no registra ningún pago para este intento: el checkout se cerró o no se terminó. No se hizo ningún cobro.",
      nota: null,
      acciones: [reintentar, consultar],
    };
  }
  if (pago.estado === "PENDIENTE") {
    return {
      etiqueta: "Pendiente", tono: "pendiente", titulo: "Pago pendiente",
      descripcion: consultando
        ? "Wompi recibió el pago y aún no confirma el resultado. Esta página se actualizará sola."
        : "Wompi recibió el pago y aún no confirma el resultado. Puede tardar; la confirmación llegará al servidor aunque cierres esta página.",
      nota: "No inicies otro pago mientras este siga pendiente: podrías pagar dos veces.",
      acciones: [consultar, volver],
    };
  }
  if (pago.estado === "RECHAZADO" || pago.estado === "ERROR") {
    // Wompi permite reintentar en la misma ventana: hasta confirmar que no
    // hay otra transacción en curso, no se ofrece un pago nuevo.
    const info = ESTADOS_PAGO[pago.estado];
    return {
      etiqueta: pago.estado === "ERROR" ? "Error" : "Rechazado", tono: "error", titulo: info.titulo,
      descripcion: info.descripcion,
      nota: errorConciliacion ? avisoError
        : cierreConfirmado ? "Comprobamos con Wompi que no hay otro pago en curso para este intento."
        : consultando
          ? "Estamos comprobando con Wompi que no hayas vuelto a intentarlo en la misma ventana antes de ofrecerte un pago nuevo."
          : "Si volviste a intentarlo en la misma ventana de Wompi, pulsa «Consultar de nuevo» para verificarlo.",
      acciones: cierreConfirmado ? [reintentar, consultar] : [consultar, volver],
    };
  }
  if (pago.estado === "APROBADO") {
    return { etiqueta: "Aprobado", tono: "exito", ...ESTADOS_PAGO.APROBADO, nota: null, acciones: [volver] };
  }
  // ANULADO u otro estado final.
  const info = ESTADOS_PAGO[pago.estado] ?? { titulo: "Estado del pago", descripcion: "", tono: "error" };
  return { etiqueta: pago.estado === "ANULADO" ? "Anulado" : pago.estado, tono: info.tono, titulo: info.titulo,
    descripcion: info.descripcion, nota: null, acciones: [volver] };
}
