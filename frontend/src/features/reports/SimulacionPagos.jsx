"use client";

import { useEffect, useId, useRef, useState } from "react";
import { estadoSuscripcion, formatearFechaColombia } from "@/src/features/payments/lib/payments";
import { HomeIcon } from "../dashboard/components/HomePanel.jsx";
import { campoReporte, panelReporte } from "./ReportActions.jsx";
import { simulacionPagosApi } from "./simulacionPagosApi.js";

const TONOS = {
  exito: "border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] text-[#75dfa2]",
  error: "border-[rgba(255,121,121,.42)] bg-[rgba(120,42,42,.18)] text-[#ff9898]",
  neutro: "border-[var(--line)] bg-[#171817] text-[#c8cbc5]",
};

// Panel «Simulación de pagos» del Centro de reportes. Solo se muestra a
// super_admin cuando el backend ofrece la simulación (PAGOS_SIMULACION=true y
// base aislada); `datos` es la respuesta de GET /api/pagos/simulacion. No
// pasa por Wompi: aprueba un pago de prueba de la sede elegida con la misma
// lógica que un pago real.
export default function SimulacionPagos({ datos }) {
  const id = useId();
  const [sedes, setSedes] = useState(datos.sedes);
  const [elegida, setElegida] = useState(datos.sedes[0]?.gym_slug ?? "");
  const [enCurso, setEnCurso] = useState(false);
  const [resultado, setResultado] = useState(null); // { sede, vigenteHasta }
  const [error, setError] = useState("");
  const bloqueo = useRef(false);
  const avisoRef = useRef(null);

  useEffect(() => { if (resultado) avisoRef.current?.focus(); }, [resultado]);

  const sede = sedes.find((s) => s.gym_slug === elegida) ?? null;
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
    <section aria-labelledby={id + "-titulo"} className={panelReporte}>
      <header className="reports-panel-heading">
        <span className="reports-panel-icon"><HomeIcon name="card" /></span>
        <div>
          <h2 id={id + "-titulo"}>Simulación de pagos</h2>
          <p>Solo ensayo. Aprueba un pago de prueba de la suscripción de una sede, sin pasar por Wompi ni cobrar. La
            vigencia se extiende un mes con la misma regla que un pago real.</p>
        </div>
      </header>

      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="grid min-w-0 gap-1 text-sm">
          <label htmlFor={id + "-sede"}>Sede</label>
          <select id={id + "-sede"} value={elegida} disabled={enCurso} className={campoReporte}
            onChange={(e) => { setElegida(e.target.value); setResultado(null); setError(""); }}>
            {sedes.map((s) => <option key={s.gym_slug} value={s.gym_slug}>{s.nombre}</option>)}
          </select>
        </div>
        <button type="button" onClick={simular} disabled={enCurso || !sede} aria-busy={enCurso}
          className="min-h-11 rounded-lg bg-[var(--lime)] px-4 py-2 font-bold text-[#151714] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lime)] disabled:opacity-60 enabled:cursor-pointer">
          {enCurso ? "Simulando pago..." : "Simular pago aprobado"}
        </button>
      </div>

      {sede && (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[#c8cbc5]" aria-live="polite">
          <span className="text-[var(--muted)]">Vigencia actual:</span>
          <span className={`rounded border px-2 py-0.5 text-xs font-extrabold ${TONOS[estado.tono]}`}>{estado.etiqueta}</span>
          <span>{vence ? `${sede.suscripcion.estado === "activa" ? "vence el" : "venció el"} ${vence}` : "sin pagos aprobados"}</span>
        </p>
      )}

      {resultado && (
        <div ref={avisoRef} tabIndex={-1} role="status"
          className="mt-4 rounded-lg border border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] p-3.5 text-sm text-[#75dfa2] outline-none">
          <p className="m-0 font-extrabold">Pago simulado</p>
          <p className="m-0 mt-1 text-[#c8cbc5]">{resultado.sede} queda vigente hasta el {formatearFechaColombia(resultado.vigenteHasta)}</p>
        </div>
      )}

      {error && <p role="alert" className="mt-4 text-sm text-[#ff9898]">{error}</p>}
    </section>
  );
}
