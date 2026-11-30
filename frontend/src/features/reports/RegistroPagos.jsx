"use client";

import { useEffect, useId, useState } from "react";
import { formatearCop, formatearFechaColombia } from "@/src/features/payments/lib/payments";
import { campoReporte } from "./ReportActions.jsx";
import { registroPagosApi } from "./registroPagosApi.js";

const TONOS = {
  exito: "border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] text-[#75dfa2]",
  aviso: "border-[rgba(245,194,107,.5)] bg-[rgba(245,194,107,.12)] text-[#f8d48f]",
  error: "border-[rgba(255,121,121,.42)] bg-[rgba(120,42,42,.18)] text-[#ff9898]",
  neutro: "border-[var(--line)] bg-[#171817] text-[#c8cbc5]",
};
const ESTADOS_PAGO = { PENDIENTE: ["Pendiente", "neutro"], APROBADO: ["Aprobado", "exito"], RECHAZADO: ["Rechazado", "error"], ANULADO: ["Anulado", "error"], ERROR: ["Error", "error"] };

export function estadoVigencia(sede) {
  if (sede.estado === "activa" && sede.por_vencer) return ["Por vencer", "aviso"];
  return { activa: ["Activa", "exito"], vencida: ["Vencida", "error"] }[sede.estado] ?? ["Sin suscripción", "neutro"];
}

function Etiqueta({ texto, tono }) {
  return <span className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-xs font-extrabold ${TONOS[tono]}`}>{texto}</span>;
}

function textoDias(sede) {
  if (sede.dias_restantes === null) return "—";
  if (sede.dias_restantes < 0) return `Hace ${Math.abs(sede.dias_restantes)} d`;
  return `${sede.dias_restantes} d`;
}

function Pagador({ pagador }) {
  return <span className="grid min-w-0"><span className="font-semibold">{pagador.nombre}</span><span className="break-all text-xs text-[var(--muted)]">{pagador.correo} · {pagador.rol}</span></span>;
}

// Vigencias por sede y registro de pagos del super_admin (solo lectura: no
// inicia ni concilia pagos). `iniciales` evita las consultas (pruebas).
export default function RegistroPagos({ iniciales, className = "mt-6 border-t border-[#ffffff19] pt-5" }) {
  const id = useId();
  const [vigencias, setVigencias] = useState(iniciales?.vigencias ?? null);
  const [registro, setRegistro] = useState(iniciales?.registro ?? null);
  const [filtros, setFiltros] = useState({ gym: "", estado: "", desde: "", hasta: "", pagina: 1 });
  const [error, setError] = useState("");
  const [descarga, setDescarga] = useState(null); // { estado: "cargando" | "error" | "ok", mensaje }

  useEffect(() => {
    if (iniciales) return undefined;
    const c = new AbortController();
    registroPagosApi.vigencias({ signal: c.signal }).then(setVigencias).catch((e) => e?.name !== "AbortError" && setError(e.message));
    return () => c.abort();
  }, [iniciales]);

  useEffect(() => {
    if (iniciales) return undefined;
    const c = new AbortController();
    registroPagosApi.registro(filtros, { signal: c.signal }).then(setRegistro).catch((e) => e?.name !== "AbortError" && setError(e.message));
    return () => c.abort();
  }, [iniciales, filtros]);

  const cambiar = (campo) => (e) => setFiltros((f) => ({ ...f, [campo]: e.target.value, pagina: 1 }));
  async function exportar(formato) {
    setDescarga({ estado: "cargando", mensaje: `Preparando el ${formato.toUpperCase()}…` });
    try {
      await registroPagosApi.exportar(formato, filtros);
      setDescarga({ estado: "ok", mensaje: `Descarga del ${formato.toUpperCase()} iniciada.` });
    } catch (e) {
      setDescarga({ estado: "error", mensaje: e.message });
    }
  }

  return (
    <section aria-labelledby={id + "-titulo"} className={`min-w-0 max-w-full ${className}`}>
      <h3 id={id + "-titulo"} className="text-lg font-extrabold">Pagos y vigencias de las sedes</h3>
      <p className="mt-1 text-sm text-[var(--muted)]">Solo lectura. Los administradores pagan y consultan sus sedes desde Inicio → Suscripción. «Prueba» = Wompi Sandbox, sin cobro real.</p>
      {error && <p role="alert" className="mt-3 text-sm text-[#ff9898]">{error}</p>}

      <h4 className="mt-5 font-bold">Vigencias por sede</h4>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-xs text-[var(--muted)]"><tr><th className="py-2 pr-3">Sede</th><th className="pr-3">Estado</th><th className="pr-3">Vence</th><th className="pr-3">Días</th><th>Último pago</th></tr></thead>
          <tbody>
            {(vigencias?.sedes ?? []).map((s) => {
              const [etiqueta, tono] = estadoVigencia(s);
              const u = s.ultimo_pago;
              return (
                <tr key={s.gym_slug} className="border-t border-[#ffffff12] align-top">
                  <td className="py-2 pr-3 font-semibold">{s.sede}</td>
                  <td className="py-2 pr-3"><Etiqueta texto={etiqueta} tono={tono} /></td>
                  <td className="py-2 pr-3">{formatearFechaColombia(s.vigente_hasta) ?? "—"}</td>
                  <td className="py-2 pr-3">{textoDias(s)}</td>
                  <td className="py-2">{u ? (
                    <span className="grid gap-1"><span className="flex flex-wrap items-center gap-1.5"><Etiqueta texto={ESTADOS_PAGO[u.estado]?.[0] ?? u.estado} tono={ESTADOS_PAGO[u.estado]?.[1] ?? "neutro"} />{u.prueba && <Etiqueta texto={u.tipo} tono="aviso" />}<span className="text-xs text-[var(--muted)]">{formatearFechaColombia(u.creado_en)}</span></span><Pagador pagador={u.pagador} /></span>
                  ) : <span className="text-[var(--muted)]">Sin pagos</span>}</td>
                </tr>
              );
            })}
            {!vigencias && <tr><td colSpan={5} className="py-2 text-[var(--muted)]" role="status">Cargando vigencias…</td></tr>}
          </tbody>
        </table>
      </div>

      <h4 className="mt-6 font-bold">Registro de pagos</h4>
      <div className="mt-2 grid gap-3 sm:grid-cols-4">
        <label className="grid gap-1 text-sm">Sede
          <select value={filtros.gym} onChange={cambiar("gym")} className={campoReporte}>
            <option value="">Todas</option>
            {(vigencias?.sedes ?? []).map((s) => <option key={s.gym_slug} value={s.gym_slug}>{s.sede}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Estado
          <select value={filtros.estado} onChange={cambiar("estado")} className={campoReporte}>
            <option value="">Todos</option>
            {Object.entries(ESTADOS_PAGO).map(([valor, [texto]]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Desde<input type="date" value={filtros.desde} max={filtros.hasta || undefined} onChange={cambiar("desde")} className={campoReporte} /></label>
        <label className="grid gap-1 text-sm">Hasta<input type="date" value={filtros.hasta} min={filtros.desde || undefined} onChange={cambiar("hasta")} className={campoReporte} /></label>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="text-xs text-[var(--muted)]"><tr><th className="py-2 pr-3">Fecha</th><th className="pr-3">Sede</th><th className="pr-3">Pagó</th><th className="pr-3">Valor</th><th className="pr-3">Estado</th><th className="pr-3">Tipo</th><th className="pr-3">Vigencia concedida</th><th>Referencia</th></tr></thead>
          <tbody>
            {(registro?.pagos ?? []).map((p) => (
              <tr key={p.referencia} className="border-t border-[#ffffff12] align-top">
                <td className="py-2 pr-3">{formatearFechaColombia(p.creado_en)}</td>
                <td className="py-2 pr-3">{p.sede}</td>
                <td className="py-2 pr-3"><Pagador pagador={p.pagador} /></td>
                <td className="py-2 pr-3 whitespace-nowrap">{formatearCop(p.monto_en_centavos)} {p.moneda}</td>
                <td className="py-2 pr-3"><Etiqueta texto={ESTADOS_PAGO[p.estado]?.[0] ?? p.estado} tono={ESTADOS_PAGO[p.estado]?.[1] ?? "neutro"} /></td>
                <td className="py-2 pr-3">{p.prueba ? <Etiqueta texto={p.tipo} tono="aviso" /> : p.tipo}</td>
                <td className="py-2 pr-3">{p.periodo ? formatearFechaColombia(p.periodo.hasta) : "—"}</td>
                <td className="py-2 break-all font-mono text-xs">{p.referencia}</td>
              </tr>
            ))}
            {registro && !registro.pagos.length && <tr><td colSpan={8} className="py-2 text-[var(--muted)]">Sin pagos para el filtro.</td></tr>}
            {!registro && <tr><td colSpan={8} className="py-2 text-[var(--muted)]" role="status">Cargando registro…</td></tr>}
          </tbody>
        </table>
      </div>
      {registro && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-[var(--muted)]">{registro.total} pago{registro.total === 1 ? "" : "s"} · página {registro.pagina} de {registro.paginas}</span>
          <span className="flex gap-2">
            <button type="button" className="min-h-11 rounded-lg border border-[#41463f] px-3 disabled:opacity-50 enabled:cursor-pointer" disabled={registro.pagina <= 1}
              onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina - 1 }))}>Anterior</button>
            <button type="button" className="min-h-11 rounded-lg border border-[#41463f] px-3 disabled:opacity-50 enabled:cursor-pointer" disabled={registro.pagina >= registro.paginas}
              onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina + 1 }))}>Siguiente</button>
          </span>
        </div>
      )}
      <div className="reports-downloads mt-4 flex flex-wrap justify-end gap-3">
        {["csv", "pdf"].map((formato) => (
          <button key={formato} type="button" onClick={() => exportar(formato)} disabled={descarga?.estado === "cargando"} value={formato}
            className="min-h-11 rounded-lg border border-[#41463f] bg-[#151714] px-4 py-2 font-semibold enabled:cursor-pointer disabled:opacity-60">
            Exportar registro {formato.toUpperCase()}
          </button>
        ))}
      </div>
      <p role={descarga?.estado === "error" ? "alert" : "status"} className={`mt-2 text-sm ${descarga?.estado === "error" ? "text-[#ffabab]" : "text-[var(--muted)]"}`}>{descarga?.mensaje ?? ""}</p>
    </section>
  );
}
