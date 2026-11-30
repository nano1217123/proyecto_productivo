// «Último pago de la sede»: estado del último intento de Wompi de una sede
// (ultimo_pago en GET /api/pagos/opciones) y resultado de consultarlo con
// POST /api/pagos/conciliar. Solo lo usa el admin para sus sedes asignadas.
import { formatearFechaColombia } from "./payments.js";

// Estado del último intento de la sede, tal como lo guarda el backend.
export function estadoUltimoPago(ultimo) {
  if (!ultimo) return null;
  if (ultimo.estado === "PENDIENTE") {
    return ultimo.transaccion_registrada
      ? { etiqueta: "En proceso en Wompi", tono: "neutro" }
      : { etiqueta: "Sin confirmar", tono: "neutro" };
  }
  return {
    APROBADO: { etiqueta: "Aprobado", tono: "exito" },
    RECHAZADO: { etiqueta: "Rechazado", tono: "error" },
    ERROR: { etiqueta: "Con error", tono: "error" },
    ANULADO: { etiqueta: "Anulado", tono: "error" },
  }[ultimo.estado] ?? { etiqueta: ultimo.estado, tono: "neutro" };
}

// Mensaje tras conciliar el último intento con Wompi (POST /api/pagos/conciliar).
export function mensajeConsulta({ pago, conciliacion }, nombreSede) {
  const vence = formatearFechaColombia(pago?.suscripcion?.vigente_hasta);
  if (conciliacion === "en_espera") {
    return { tono: "neutro", texto: "Este pago se consultó con Wompi hace unos segundos. Vuelve a intentarlo en un momento." };
  }
  if (pago.estado === "APROBADO") {
    // La fecha termina en «p. m.»: no se añade otro punto después.
    return { tono: "exito", texto: vence ? `Pago aprobado: ${nombreSede} está vigente hasta el ${vence}` : `Pago aprobado: ${nombreSede} quedó al día.` };
  }
  if (pago.estado === "RECHAZADO" || pago.estado === "ERROR") {
    return { tono: "error", texto: `El último pago ${pago.estado === "ERROR" ? "terminó con error" : "fue rechazado"}. La vigencia no cambió.` };
  }
  if (pago.estado === "ANULADO") return { tono: "error", texto: "El último pago fue anulado." };
  if (!pago.transaccion_registrada) {
    return { tono: "neutro", texto: "Wompi aún no registra una transacción para este intento. Si completaste el pago, consulta de nuevo antes de pagar otra vez." };
  }
  return { tono: "neutro", texto: "Wompi todavía no confirma el resultado de este pago. Consulta de nuevo en unos segundos antes de iniciar otro." };
}

// Estado de la consulta del último pago: `aviso` es el mensaje de la última
// consulta que respondió y `error`, aparte, el de la última que falló. Un
// fallo no borra el aviso anterior ni recarga la vigencia.
export function iniciarConsulta(previa, referencia) {
  const misma = previa?.referencia === referencia ? previa : null;
  return { referencia, aviso: misma?.aviso ?? null, error: null, cargando: true };
}

export function consultaRespondida(referencia, resultado, nombreSede) {
  return { referencia, aviso: mensajeConsulta(resultado, nombreSede), error: null, cargando: false };
}

export function consultaFallida(previa, referencia, err) {
  return { ...iniciarConsulta(previa, referencia), cargando: false,
    error: err?.message || "No se pudo consultar el pago con Wompi. Intenta de nuevo." };
}
