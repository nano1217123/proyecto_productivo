import { http, HttpError } from "@/src/lib/api/httpClient";

// «Simulación de pago de la sede» (solo super_admin, desarrollo o ensayo). El backend
// solo la ofrece con PAGOS_SIMULACION=true y una base aislada; si no, responde
// 404 y el bloque no se muestra.
export const simulacionPagosApi = {
  // { sedes: [{ gym_slug, nombre, suscripcion: { estado, vigente_hasta } }] }
  // o null si la simulación no está disponible.
  async estado(options) {
    try {
      return await http.get("/api/pagos/simulacion", { cache: "no-store", ...options });
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      if (err instanceof HttpError && (err.status === 404 || err.status === 403)) return null;
      throw err instanceof HttpError && err.status > 0 ? err : new HttpError("No se pudo consultar la simulación de pagos.");
    }
  },

  // Aprueba un pago de prueba de la sede con la misma lógica que un pago real.
  // Devuelve { resultado, pago } con la vigencia nueva en pago.suscripcion.
  async simular(gymSlug) {
    try {
      return await http.post("/api/pagos/simulacion/aprobar", { gymSlug });
    } catch (err) {
      throw err instanceof HttpError && err.status > 0 ? err : new HttpError("No se pudo simular el pago.");
    }
  },
};
