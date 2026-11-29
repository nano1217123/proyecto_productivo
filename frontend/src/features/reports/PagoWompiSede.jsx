"use client";

import { useEffect, useId, useRef, useState } from "react";
import { HttpError } from "@/src/lib/api/httpClient";
import { paymentsApi } from "@/src/features/payments/api/paymentsApi";
import {
  esUrlCheckoutWompi,
  estadoSuscripcion,
  formatearCop,
  formatearFechaColombia,
  formatearTasa,
  guardarUltimaReferencia,
  nombrePeriodo,
} from "@/src/features/payments/lib/payments";

const TONOS = {
  exito: "border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] text-[#75dfa2]",
  error: "border-[rgba(255,121,121,.42)] bg-[rgba(120,42,42,.18)] text-[#ff9898]",
  neutro: "border-[var(--line)] bg-[#171817] text-[#c8cbc5]",
};

const formatoUsd = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

// «150 USD/mes»: precio de catálogo del plan de sede.
export function precioPlan(opcion) {
  if (!Number.isFinite(opcion?.precio_usd_centavos)) return "—";
  return `${formatoUsd.format(opcion.precio_usd_centavos / 100)} USD/${nombrePeriodo(opcion.periodo)}`;
}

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

// «Último pago de la sede»: estado guardado y consulta a Wompi del mismo intento.
export function UltimoPago({ ultimo, consulta, bloqueado, onConsultar }) {
  const estado = estadoUltimoPago(ultimo);
  const cargando = Boolean(consulta?.cargando);
  const aviso = consulta?.aviso;
  return (
    <div className="reports-last-payment mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-sm font-bold">Último pago de la sede</p>
          <p className="m-0 mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
            <span className={`rounded border px-2 py-0.5 text-xs font-extrabold ${TONOS[estado.tono]}`}>{estado.etiqueta}</span>
            <span>Iniciado el {formatearFechaColombia(ultimo.creado_en)}</span>
            <span className="break-all font-mono text-xs">{ultimo.referencia}</span>
          </p>
        </div>
        <button type="button" onClick={onConsultar} disabled={cargando || bloqueado} aria-busy={cargando}
          className="min-h-11 rounded-lg border border-[#41463f] bg-[#151714] px-4 py-2 font-semibold text-[var(--ink)] enabled:cursor-pointer enabled:hover:bg-[var(--green-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lime)] disabled:cursor-not-allowed disabled:opacity-60">
          {cargando ? "Consultando..." : "Consultar último pago"}
        </button>
      </div>
      {ultimo.estado === "PENDIENTE" && !aviso && (
        <p className="m-0 mt-2 text-xs text-[var(--muted)]">Consúltalo antes de iniciar otro pago para no pagar dos veces.</p>
      )}
      {/* Último resultado de Wompi; se mantiene mientras se consulta o si la consulta falla. */}
      <p role="status" className={aviso ? `m-0 mt-3 rounded-lg border p-3 text-sm ${TONOS[aviso.tono]}` : "sr-only"}>
        {aviso?.texto ?? (cargando ? "Consultando el pago con Wompi…" : "")}
      </p>
      {consulta?.error && (
        <p role="alert" className={`m-0 mt-3 rounded-lg border p-3 text-sm ${TONOS.error}`}>{consulta.error}</p>
      )}
    </div>
  );
}

function textoVencimiento(suscripcion) {
  const vence = formatearFechaColombia(suscripcion?.vigente_hasta);
  if (!vence) return "Sin pagos aprobados";
  return `${suscripcion.estado === "activa" ? "Vence el" : "Venció el"} ${vence}`;
}

// Opciones de pago de sede (GET /api/pagos/opciones): para super_admin, una
// por sede del catálogo con el importe COP que calcula el backend.
function useOpcionesSede(activa, recargas) {
  const [estado, setEstado] = useState({ opciones: null, error: "" });
  useEffect(() => {
    if (!activa) return undefined;
    let cancelado = false;
    paymentsApi.getOptions()
      .then((opciones) => !cancelado && setEstado({ opciones, error: "" }))
      .catch((err) => !cancelado && setEstado({ opciones: null, error: err.message }));
    return () => { cancelado = true; };
  }, [activa, recargas]);
  return estado;
}

// Bloque «Pago de la sede» de Reportes → Membresías (solo super_admin). Paga
// con el checkout firmado de Wompi la suscripción de la sede elegida en
// «Sede del reporte»; con el alcance consolidado la acción queda
// deshabilitada. Crear el checkout solo registra un intento PENDIENTE: la
// vigencia cambia cuando el backend verifica la aprobación (webhook o
// conciliación). `opcionesIniciales` evita la consulta (pruebas).
export default function PagoWompiSede({ sede, consolidado, opcionesIniciales }) {
  const id = useId();
  const [recargas, setRecargas] = useState(0);
  const consultadas = useOpcionesSede(!opcionesIniciales, recargas);
  const opciones = opcionesIniciales ?? consultadas.opciones;
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState(null); // { slug, mensaje }
  const [consulta, setConsulta] = useState(null); // { referencia, aviso, error, cargando }
  const enviando = useRef(false);

  // Al volver desde Wompi con «Atrás», el navegador puede restaurar la página
  // desde su caché con el botón aún bloqueado.
  useEffect(() => {
    function alRestaurar(evento) {
      if (!evento.persisted) return;
      enviando.current = false;
      setProcesando(false);
      setRecargas((n) => n + 1);
    }
    window.addEventListener("pageshow", alRestaurar);
    return () => window.removeEventListener("pageshow", alRestaurar);
  }, []);

  const slug = consolidado ? null : sede?.id ?? null;
  const opcion = slug && opciones ? opciones.find((o) => o.gym_slug === slug) ?? null : null;
  const estado = estadoSuscripcion(opcion?.suscripcion);
  const tasa = formatearTasa(opcion?.tasa_usd_cop);
  const fallo = error?.slug === slug ? error.mensaje : "";
  const puedePagar = Boolean(opcion?.disponible) && !procesando;

  // Concilia con Wompi el último intento de la sede: no crea otro pago.
  async function consultarUltimoPago() {
    const ultimo = opcion?.ultimo_pago;
    if (!ultimo || consulta?.cargando) return;
    const { referencia } = ultimo;
    setConsulta((previa) => iniciarConsulta(previa, referencia));
    try {
      const resultado = await paymentsApi.reconcilePayment(referencia);
      setConsulta(consultaRespondida(referencia, resultado, sede?.nombre ?? opcion.gym_slug));
      setRecargas((n) => n + 1); // vigencia y último pago actualizados
    } catch (err) {
      // Se conserva el estado anterior: sin recargar y sin borrar el último aviso.
      setConsulta((previa) => consultaFallida(previa, referencia, err));
    }
  }

  async function pagarConWompi() {
    if (enviando.current || !opcion?.disponible) return;
    enviando.current = true;
    setProcesando(true);
    setError(null);
    try {
      const { pago, checkoutUrl } = await paymentsApi.startWompiCheckout({
        gymSlug: opcion.gym_slug,
        montoEnCentavos: opcion.monto_en_centavos,
      });
      if (!esUrlCheckoutWompi(checkoutUrl) || pago?.gym_slug !== opcion.gym_slug
        || pago?.monto_en_centavos !== opcion.monto_en_centavos) {
        throw new Error("No se pudo preparar el pago. Intenta de nuevo.");
      }
      guardarUltimaReferencia(pago.referencia);
      // El bloqueo se mantiene: el navegador ya está saliendo hacia Wompi.
      window.location.assign(checkoutUrl);
    } catch (err) {
      enviando.current = false;
      setProcesando(false);
      setError({ slug: opcion.gym_slug, mensaje: err.message || "No se pudo iniciar el pago." });
      // El importe cambió: se recargan las opciones antes de volver a pagar.
      if (err instanceof HttpError && err.status === 409) setRecargas((n) => n + 1);
    }
  }

  return (
    <section aria-labelledby={id + "-titulo"} className="reports-site-payment" aria-busy={procesando}>
      <h3 id={id + "-titulo"}>Pago de la sede</h3>
      <p className="mt-1 text-sm text-[var(--muted)]">Paga con Wompi la suscripción de la sede elegida en «Sede del
        reporte». La vigencia solo cambia cuando Wompi confirma el pago aprobado.</p>

      {consolidado ? (
        <p className="mt-4 text-sm text-[#c8cbc5]" role="status">
          El alcance incluye todas las sedes. Elige «Gimnasio específico» y una sede para pagar su suscripción.
        </p>
      ) : opcion ? (
        <dl className="reports-site-payment-data mt-4" aria-live="polite">
          <div><dt>Sede</dt><dd>{sede?.nombre ?? opcion.gym_slug}</dd></div>
          <div><dt>Estado</dt><dd>
            <span className={`rounded border px-2 py-0.5 text-xs font-extrabold ${TONOS[estado.tono]}`}>{estado.etiqueta}</span>
          </dd></div>
          <div><dt>Vencimiento actual</dt><dd>{textoVencimiento(opcion.suscripcion)}</dd></div>
          <div><dt>Plan</dt><dd>{precioPlan(opcion)}</dd></div>
          <div><dt>Importe a pagar</dt><dd>
            {opcion.disponible ? `${formatearCop(opcion.monto_en_centavos)} ${opcion.moneda}` : "No disponible"}
            {opcion.disponible && tasa && <small className="block font-normal text-[var(--muted)]">Tasa de prueba: 1 USD = {tasa} COP</small>}
          </dd></div>
        </dl>
      ) : (
        <p className="mt-4 text-sm text-[#c8cbc5]" role={consultadas.error ? "alert" : "status"}>
          {consultadas.error || (!opciones ? "Cargando el importe de la suscripción…"
            : slug ? "Esta sede no admite pagos de suscripción." : "Elige una sede para pagar su suscripción.")}
        </p>
      )}

      {!consolidado && opcion?.ultimo_pago && (
        <UltimoPago ultimo={opcion.ultimo_pago} bloqueado={procesando} onConsultar={consultarUltimoPago}
          consulta={consulta?.referencia === opcion.ultimo_pago.referencia ? consulta : null} />
      )}

      {opcion && !opcion.disponible && !consolidado && (
        <p className="mt-3 text-sm text-[#ff9898]" role="alert">{opcion.motivo_no_disponible}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        {!consolidado && opcion?.ambiente === "test" && (
          <p className="reports-test-payment m-0" id={id + "-prueba"}>
            <strong>Pago de prueba · Sin cobro real</strong>
            <span>Wompi Sandbox: usa las tarjetas de prueba; no se debita dinero.</span>
          </p>
        )}
        <button type="button" onClick={pagarConWompi} disabled={!puedePagar} aria-busy={procesando}
          aria-describedby={opcion?.ambiente === "test" && !consolidado ? id + "-prueba" : undefined}
          className="min-h-11 rounded-lg bg-[var(--lime)] px-4 py-2 font-bold text-[#151714] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lime)] disabled:cursor-not-allowed disabled:opacity-60 enabled:cursor-pointer">
          {procesando ? "Conectando con Wompi..." : "Pagar con Wompi"}
        </button>
      </div>

      {fallo && <p role="alert" className="mt-4 text-sm text-[#ff9898]">{fallo}</p>}
    </section>
  );
}
