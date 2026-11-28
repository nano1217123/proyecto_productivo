"use client";

import { useEffect, useId, useRef, useState } from "react";
import { estadoSuscripcion, formatearFechaColombia } from "@/src/features/payments/lib/payments";
import { simulacionPagosApi } from "./simulacionPagosApi.js";

const TONOS = {
  exito: "border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] text-[#75dfa2]",
  error: "border-[rgba(255,121,121,.42)] bg-[rgba(120,42,42,.18)] text-[#ff9898]",
  neutro: "border-[#41433f] bg-[#171817] text-[#c8cbc5]",
};

// Tarjeta «Simulación de pagos» del Centro de reportes. Solo se monta para
// super_admin y solo se muestra si el backend ofrece la simulación
// (PAGOS_SIMULACION=true y base aislada). No pasa por Wompi: aprueba un pago
// de prueba de la sede elegida con la misma lógica que un pago real.
export default function SimulacionPagos() {
  const id = useId();
  const [sedes, setSedes] = useState(null); // null: cargando o no disponible
  const [disponible, setDisponible] = useState(null);
  const [elegida, setElegida] = useState("");
  const [enCurso, setEnCurso] = useState(false);
  const [resultado, setResultado] = useState(null); // { sede, vigenteHasta }
  const [error, setError] = useState("");
  const bloqueo = useRef(false);
  const avisoRef = useRef(null);

  useEffect(() => {
    const controlador = new AbortController();
    simulacionPagosApi.estado({ signal: controlador.signal })
      .then((datos) => {
        setDisponible(Boolean(datos));
        if (!datos) return;
        setSedes(datos.sedes);
        setElegida((actual) => actual || datos.sedes[0]?.gym_slug || "");
      })
      .catch((err) => { if (err?.name !== "AbortError") { setDisponible(true); setError(err.message); } });
    return () => controlador.abort();
  }, []);

  useEffect(() => { if (resultado) avisoRef.current?.focus(); }, [resultado]);

  if (disponible === false) return null;

  const sede = sedes?.find((s) => s.gym_slug === elegida) ?? null;
  const estado = estadoSuscripcion(sede?.suscripcion);
  const vence = formatearFechaColombia(sede?.suscripcion?.vigente_hasta);

  async function simular() {
    if (bloqueo.current || !sede) return;
    bloqueo.current = true;
    setEnCurso(true);
    setError("");
    setResultado(null);
    try {
      const { pago } = await simulacionPagosApi.simular(sede.gym_slug);
      // Solo cambia la vigencia de la sede elegida.
      setSedes((lista) => lista.map((s) => (s.gym_slug === pago.gym_slug
        ? { ...s, suscripcion: { ...s.suscripcion, estado: pago.suscripcion.estado, vigente_hasta: pago.suscripcion.vigente_hasta } }
        : s)));
      setResultado({ sede: sede.nombre, vigenteHasta: pago.suscripcion.vigente_hasta });
    } catch (err) {
      setError(err.message);
    } finally {
      bloqueo.current = false;
      setEnCurso(false);
    }
  }

  return (
    <section aria-labelledby={id + "-titulo"} className="rounded-2xl border border-[#41433f] bg-[var(--surface)] p-4 sm:p-6">
      <div className="rounded-xl border border-[#41433f] bg-[#212320] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id={id + "-titulo"} className="text-2xl font-bold text-[#f2f4ef]">Simulación de pagos</h2>
          <span className="rounded border border-[rgba(255,196,87,.45)] bg-[rgba(120,86,20,.2)] px-2.5 py-1 text-[11px] font-extrabold tracking-widest text-[#ffcf70]">
            SOLO ENSAYO
          </span>
        </div>
        <p className="mt-2 text-sm text-[#a9afa7]">
          Aprueba un pago de prueba de la suscripción de una sede, sin pasar por Wompi ni cobrar. La vigencia se
          extiende un mes con la misma regla que un pago real.
        </p>

        {!sedes && !error && <p role="status" className="mt-4 text-sm text-[#a9afa7]">Cargando sedes…</p>}

        {sedes && (
          <div className="mt-5 flex flex-wrap items-end gap-4">
            <div className="flex flex-col gap-1">
              <label htmlFor={id + "-sede"} className="text-sm text-[#f2f4ef]">Sede</label>
              <select id={id + "-sede"} value={elegida} disabled={enCurso}
                onChange={(e) => { setElegida(e.target.value); setResultado(null); setError(""); }}
                className="rounded-md border border-[#41463f] bg-[#151714] px-3 py-2 text-white">
                {sedes.map((s) => <option key={s.gym_slug} value={s.gym_slug}>{s.nombre}</option>)}
              </select>
            </div>
            <button type="button" onClick={simular} disabled={enCurso || !sede} aria-busy={enCurso}
              className="rounded-md bg-[var(--lime)] px-4 py-2 font-bold text-[#151714] disabled:opacity-60">
              {enCurso ? "Simulando pago..." : "Simular pago aprobado"}
            </button>
          </div>
        )}

        {sede && (
          <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[#c8cbc5]" aria-live="polite">
            <span className="text-[#a9afa7]">Vigencia actual:</span>
            <span className={`rounded border px-2 py-0.5 text-xs font-extrabold ${TONOS[estado.tono]}`}>{estado.etiqueta}</span>
            <span>{vence ? `${sede.suscripcion.estado === "activa" ? "vence el" : "venció el"} ${vence}` : "sin pagos aprobados"}</span>
          </p>
        )}

        {resultado && (
          <div ref={avisoRef} tabIndex={-1} role="status"
            className="mt-4 rounded-md border border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] p-3.5 text-sm text-[#75dfa2] outline-none">
            <p className="m-0 font-extrabold">Pago simulado</p>
            <p className="m-0 mt-1 text-[#c8cbc5]">{resultado.sede} queda vigente hasta el {formatearFechaColombia(resultado.vigenteHasta)}</p>
          </div>
        )}

        {error && <p role="alert" className="mt-4 text-sm text-[#ff9898]">{error}</p>}
      </div>
    </section>
  );
}
