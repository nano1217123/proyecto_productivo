import { http, HttpError } from "../../lib/api/httpClient.js";
import { sessionFetch } from "../../lib/api/sessionFetch.js";

// Registro de pagos y vigencias por sede (solo super_admin, solo lectura).
export function consultaRegistro({ gym = "", estado = "", desde = "", hasta = "", pagina = 1 } = {}) {
  const q = new URLSearchParams();
  if (gym) q.set("gym", gym);
  if (estado) q.set("estado", estado);
  if (desde) q.set("desde", desde);
  if (hasta) q.set("hasta", hasta);
  if (pagina > 1) q.set("pagina", String(pagina));
  return q.toString();
}

const conMensaje = (err, mensaje) => (err instanceof HttpError && err.status > 0 ? err : new HttpError(mensaje));

export const registroPagosApi = {
  async vigencias(options) {
    try { return await http.get("/api/reportes/pagos/vigencias", { cache: "no-store", ...options }); }
    catch (err) { if (err?.name === "AbortError") throw err; throw conMensaje(err, "No se pudieron cargar las vigencias."); }
  },
  async registro(filtros, options) {
    const q = consultaRegistro(filtros);
    try { return await http.get(`/api/reportes/pagos/registro${q ? `?${q}` : ""}`, { cache: "no-store", ...options }); }
    catch (err) { if (err?.name === "AbortError") throw err; throw conMensaje(err, "No se pudo cargar el registro de pagos."); }
  },
  // Exportación auditada: descarga el CSV o PDF con los filtros actuales.
  async exportar(formato, filtros) {
    const q = consultaRegistro({ ...filtros, pagina: 1 });
    const url = `/api/reportes/pagos/registro.${formato}${q ? `?${q}` : ""}`;
    let respuesta;
    try {
      respuesta = await sessionFetch(url, { credentials: "include", headers: { Accept: formato === "pdf" ? "application/pdf" : "text/csv" } });
    } catch {
      throw new HttpError("No se pudo completar la descarga. Verifica tu conexión.");
    }
    if (respuesta.status !== 200) {
      const cuerpo = await respuesta.json().catch(() => null);
      throw new HttpError(cuerpo?.message ?? "No se pudo descargar el registro.", { status: respuesta.status });
    }
    const blob = await respuesta.blob();
    const enlace = document.createElement("a");
    const href = URL.createObjectURL(blob);
    try {
      enlace.href = href;
      enlace.download = `pagos-${filtros.gym || "todas-las-sedes"}.${formato}`;
      document.body.append(enlace);
      enlace.click();
    } finally {
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(href), 0);
    }
  },
};
