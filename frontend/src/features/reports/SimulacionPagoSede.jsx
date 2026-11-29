"use client";

import { useEffect, useId, useRef, useState } from "react";
import { estadoSuscripcion, formatearFechaColombia } from "@/src/features/payments/lib/payments";
import { simulacionPagosApi } from "./simulacionPagosApi.js";

const TONOS = {
  exito: "border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] text-[#75dfa2]",
  error: "border-[rgba(255,121,121,.42)] bg-[rgba(120,42,42,.18)] text-[#ff9898]",
  neutro: "border-[var(--line)] bg-[#171817] text-[#c8cbc5]",
};

// Vigencia de las sedes según GET /api/pagos/simulacion. null mientras carga o
// si el backend no ofrece la simulación (404 sin PAGOS_SIMULACION=true o con
// una base compartida; 403 si el rol no es super_admin).
function useSimulacionPagos(activa) {
  const [datos, setDatos] = useState(null);
  useEffect(() => {
    if (!activa) return undefined;
    const controlador = new AbortController();
    simulacionPagosApi.estado({ signal: controlador.signal }).then(setDatos).catch(() => setDatos(null));
    return () => controlador.abort();
  }, [activa]);
  return datos;
}

function textoVencimiento(suscripcion) {
  const vence = formatearFechaColombia(suscripcion?.vigente_hasta);
  if (!vence) return "Sin pagos aprobados";
  return `${suscripcion.estado === "activa" ? "Vence el" : "Venció el"} ${vence}`;
}

// Bloque «Simulación de pago de la sede» de Reportes → Membresías. Trabaja
// sobre la sede elegida en «Sede del reporte»; con el alcance consolidado
// (todas las sedes) la acción queda deshabilitada. El Centro de reportes solo
// lo monta para super_admin, y el bloque solo aparece si el backend ofrece la
// simulación. No pasa por Wompi: aprueba un pago de prueba con la misma lógica
// que un pago real. `datosIniciales` evita la consulta (pruebas).
export default function SimulacionPagoSede({ sede, consolidado, datosIniciales }) {
  const id = useId();
  const consultados = useSimulacionPagos(!datosIniciales);
  const sedes = (datosIniciales ?? consultados)?.sedes;
  const [cambios, setCambios] = useState({}); // gym_slug → suscripción tras simular
  const [enCurso, setEnCurso] = useState(false);
  const [resultado, setResultado] = useState(null); // { slug, nombre, vigenteHasta }
  const [error, setError] = useState(null); // { slug, mensaje }
  const bloqueo = useRef(false);
  const avisoRef = useRef(null);

  useEffect(() => { if (resultado) avisoRef.current?.focus(); }, [resultado]);

  if (!sedes) return null;

  const slug = consolidado ? null : sede?.id ?? null;
  const actual = slug ? sedes.find(s => s.gym_slug === slug) ?? null : null;
  const suscripcion = actual ? cambios[actual.gym_slug] ?? actual.suscripcion : null;
  const estado = estadoSuscripcion(suscripcion);
  const aviso = resultado?.slug === slug ? resultado : null;
  const fallo = error?.slug === slug ? error.mensaje : "";

  async function simular() {
    if (bloqueo.current || !actual) return;
    bloqueo.current = true;
    setEnCurso(true);
    setError(null);
    setResultado(null);
    try {
      const { pago } = await simulacionPagosApi.simular(actual.gym_slug);
      // Solo cambia la vigencia de la sede del pago.
      setCambios(previos => ({ ...previos, [pago.gym_slug]: {
        ...actual.suscripcion, estado: pago.suscripcion.estado, vigente_hasta: pago.suscripcion.vigente_hasta,
      } }));
      setResultado({ slug: pago.gym_slug, nombre: actual.nombre, vigenteHasta: pago.suscripcion.vigente_hasta });
    } catch (err) {
      setError({ slug: actual.gym_slug, mensaje: err.message || "No se pudo simular el pago." });
    } finally {
      bloqueo.current = false;
      setEnCurso(false);
    }
  }

  return (
    <section aria-labelledby={id + "-titulo"} className="reports-simulation">
      <h3 id={id + "-titulo"}>Simulación de pago de la sede</h3>
      <p className="mt-1 text-sm text-[var(--muted)]">Solo ensayo. Aprueba un pago de prueba de la sede elegida en
        «Sede del reporte», sin pasar por Wompi ni cobrar. La vigencia se extiende un mes con la misma regla que un
        pago real.</p>

      {consolidado ? (
        <p className="mt-4 text-sm text-[#c8cbc5]" role="status">
          El alcance incluye todas las sedes. Elige «Gimnasio específico» y una sede para simular su pago.
        </p>
      ) : actual ? (
        <dl className="reports-simulation-data mt-4" aria-live="polite">
          <div><dt>Sede</dt><dd>{actual.nombre}</dd></div>
          <div><dt>Estado</dt><dd>
            <span className={`rounded border px-2 py-0.5 text-xs font-extrabold ${TONOS[estado.tono]}`}>{estado.etiqueta}</span>
          </dd></div>
          <div><dt>Vencimiento actual</dt><dd>{textoVencimiento(suscripcion)}</dd></div>
        </dl>
      ) : (
        <p className="mt-4 text-sm text-[#c8cbc5]" role="status">
          {slug ? "Esta sede no admite pagos simulados." : "Elige una sede para simular su pago."}
        </p>
      )}

      <div className="mt-4 flex justify-end">
        <button type="button" onClick={simular} disabled={!actual || enCurso} aria-busy={enCurso}
          className="min-h-11 rounded-lg bg-[var(--lime)] px-4 py-2 font-bold text-[#151714] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lime)] disabled:cursor-not-allowed disabled:opacity-60 enabled:cursor-pointer">
          {enCurso ? "Simulando pago..." : "Simular pago aprobado"}
        </button>
      </div>

      {aviso && (
        <div ref={avisoRef} tabIndex={-1} role="status"
          className="mt-4 rounded-lg border border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] p-3.5 text-sm text-[#75dfa2] outline-none">
          <p className="m-0 font-extrabold">Pago simulado</p>
          <p className="m-0 mt-1 text-[#c8cbc5]">{aviso.nombre} queda vigente hasta el {formatearFechaColombia(aviso.vigenteHasta)}</p>
        </div>
      )}

      {fallo && <p role="alert" className="mt-4 text-sm text-[#ff9898]">{fallo}</p>}
    </section>
  );
}
