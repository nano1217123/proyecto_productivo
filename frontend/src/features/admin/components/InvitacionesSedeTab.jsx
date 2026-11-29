"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { http } from "@/src/lib/api/httpClient";
import { alertaError, alertaExito, botonPrimario, botonSecundario, inputClass } from "./BuscarCuenta";

const fecha = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
});
const estados = {
  disponible: ["Disponible", "bg-[#253a2a] text-[#aee8b5]"],
  usada: ["Usada", "bg-[#321d47] text-[#d7adff]"],
  vencida: ["Vencida", "bg-[#373024] text-[#f4d69c]"],
  revocada: ["Revocada", "bg-[#351b1b] text-[#ff9d9d]"],
};
const panel = "min-w-0 rounded-[14px] border border-[#41433f] bg-[#212320] p-4 sm:p-6";

export default function InvitacionesSedeTab({ gymSlug, nombreSede }) {
  const ruta = `/api/sedes/${encodeURIComponent(gymSlug)}/invitaciones`;
  const [invitaciones, setInvitaciones] = useState(null);
  const [nueva, setNueva] = useState(null);
  const [cargando, setCargando] = useState(Boolean(gymSlug));
  const [operacion, setOperacion] = useState("");
  const [errorLista, setErrorLista] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const mutando = useRef(false);

  const cargar = useCallback(async (signal) => {
    setCargando(true);
    setErrorLista("");
    try {
      const resultado = await http.get(ruta, { signal, cache: "no-store" });
      setInvitaciones(resultado.invitaciones);
    } catch (err) {
      if (signal?.aborted) return;
      setErrorLista(err.message);
    } finally {
      if (!signal?.aborted) setCargando(false);
    }
  }, [ruta]);

  useEffect(() => {
    if (!gymSlug) return;
    const peticion = new AbortController();
    void cargar(peticion.signal);
    return () => peticion.abort();
  }, [gymSlug, cargar]);

  async function modificar(id) {
    if (mutando.current || cargando) return;
    if (id && !window.confirm("¿Revocar esta invitación? El enlace dejará de funcionar.")) return;
    mutando.current = true;
    setOperacion(id || "crear");
    setError("");
    setAviso("");
    if (!id) setNueva(null);
    try {
      if (id) {
        await http.del(`${ruta}/${encodeURIComponent(id)}`);
        setNueva((actual) => actual?.id === id ? null : actual);
        setAviso("Invitación revocada.");
      } else {
        const { invitacion } = await http.post(ruta);
        setNueva(invitacion);
        setAviso("Invitación generada.");
      }
      await cargar();
    } catch (err) {
      setError(err.message);
      if (id && [404, 409].includes(err.status)) await cargar();
    } finally {
      mutando.current = false;
      setOperacion("");
    }
  }

  async function copiar(texto, mensaje) {
    setError("");
    setAviso("");
    try {
      await navigator.clipboard.writeText(texto);
      setAviso(mensaje);
    } catch {
      setError("No se pudo copiar automáticamente. Selecciona el texto del campo y cópialo.");
    }
  }

  async function compartir(event, enlace) {
    if (!navigator.share) {
      await copiar(enlace, "Enlace copiado. Pégalo en tu chat de WhatsApp.");
      return;
    }
    event.preventDefault();
    setError("");
    setAviso("");
    try {
      await navigator.share({ url: enlace });
    } catch (err) {
      if (err.name !== "AbortError") {
        setError("No se pudo abrir la opción de compartir. Copia el enlace y pégalo en WhatsApp.");
      }
    }
  }

  if (!gymSlug) return <p className="text-sm text-[#a9afa7]">No tienes sedes asignadas.</p>;

  return (
    <div className="grid min-w-0 gap-5">
      <section className={panel} aria-labelledby="generar-invitacion">
        <h2 id="generar-invitacion" className="m-0 text-xl">Invitar cliente a {nombreSede}</h2>
        <p className="my-3 text-sm text-[#a9afa7]">Genera una invitación de un solo uso que vence en 24 horas.</p>
        <form onSubmit={(event) => { event.preventDefault(); void modificar(); }}>
          <button type="submit" className={botonPrimario} disabled={Boolean(operacion) || cargando}
            aria-busy={operacion === "crear"}>
            {operacion === "crear" ? "Generando…" : "Generar invitación"}
          </button>
        </form>
        {aviso && <p role="status" className={`mt-4 ${alertaExito}`}>{aviso}</p>}
        {error && <p role="alert" className={`mt-4 ${alertaError}`}>{error}</p>}
        {nueva && (
          <div className="mt-4 grid min-w-0 gap-3 rounded-lg border border-[#41433f] bg-[#151714] p-3 sm:p-4">
            <p className="m-0 text-sm text-[#a9afa7]">Copia el código o el enlace ahora. Solo aparecen al generar la invitación.</p>
            <p className="m-0 text-sm">Vence el <time dateTime={nueva.venceEn}>{fecha.format(new Date(nueva.venceEn))}</time></p>
            {[["Código", "codigo"], ["Enlace", "enlace"]].map(([titulo, campo]) => (
              <div key={campo} className="grid min-w-0 gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <label className="grid min-w-0 gap-1 text-sm font-bold">
                  {titulo}
                  <input readOnly value={nueva[campo]} className={`min-w-0 box-border ${inputClass}`}
                    onFocus={(event) => event.target.select()} />
                </label>
                <button type="button" className={botonSecundario}
                  onClick={() => void copiar(nueva[campo], `${titulo} copiado.`)}>Copiar {titulo.toLowerCase()}</button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <a href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer" className={botonSecundario}
                onClick={(event) => void compartir(event, nueva.enlace)}>
                Compartir por WhatsApp
              </a>
              <button type="button" className={botonSecundario} onClick={() => setNueva(null)}>Ocultar código y enlace</button>
            </div>
          </div>
        )}
      </section>
      <section className={panel} aria-labelledby="lista-invitaciones" aria-busy={cargando}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="lista-invitaciones" className="m-0 text-xl">Invitaciones de la sede</h2>
          <button type="button" className={botonSecundario} disabled={cargando || Boolean(operacion)}
            onClick={() => void cargar()}>Actualizar listado</button>
        </div>
        {cargando && <p role="status" className="text-sm text-[#a9afa7]">Cargando invitaciones…</p>}
        {errorLista && <p role="alert" className={alertaError}>{errorLista}</p>}
        {invitaciones?.length === 0 && !cargando && !errorLista && (
          <p className="text-sm text-[#a9afa7]">Esta sede aún no tiene invitaciones.</p>
        )}
        {invitaciones?.length > 0 && (
          <ul className="m-0 grid list-none gap-2.5 p-0">
            {invitaciones.map((invitacion) => {
              const [estado, color] = estados[invitacion.estado];
              return (
                <li key={invitacion.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#41433f] bg-[#151714] p-3.5">
                  <div className="grid min-w-0 gap-1 text-sm">
                    <span className={`w-fit rounded-md px-2 py-1 font-bold ${color}`}>{estado}</span>
                    <span>Creada el <time dateTime={invitacion.creadoEn}>{fecha.format(new Date(invitacion.creadoEn))}</time></span>
                    <span className="text-[#a9afa7]">Vence el <time dateTime={invitacion.venceEn}>{fecha.format(new Date(invitacion.venceEn))}</time></span>
                  </div>
                  {invitacion.estado === "disponible" && (
                    <button type="button" className={botonSecundario} disabled={cargando || Boolean(operacion)}
                      onClick={() => void modificar(invitacion.id)}>
                      {operacion === invitacion.id ? "Revocando…" : "Revocar"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
