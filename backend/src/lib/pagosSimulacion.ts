// Simulación de pagos aprobados para desarrollo y ensayo.
//
// Permite probar la activación y la renovación de una sede sin pasar por
// Wompi. Reglas:
// - Solo se pide con PAGOS_SIMULACION=true (valor exacto).
// - Nunca en producción: con NODE_ENV=production y la variable activada,
//   el backend no arranca.
// - Nunca contra una base compartida: DATABASE_URL y DIRECT_URL deben ser
//   una base local (loopback) o la rama Neon de ensayo autorizada. Con
//   cualquier otra base la simulación queda deshabilitada aunque la
//   variable esté activada.

export const PROVEEDOR_SIMULACION = "simulacion";
export const PREFIJO_TRANSACCION_SIMULADA = "sim-";

const HOSTS_LOCALES = new Set(["127.0.0.1", "localhost", "::1"]);

export interface DecisionSimulacion {
  habilitada: boolean;
  // Por qué se ignoró PAGOS_SIMULACION=true (null si no se pidió o se activó).
  motivo: string | null;
}

// Host de la base si es aislada; null si es compartida o no se reconoce.
function hostAislado(url: string | undefined, endpointsEnsayo: readonly string[]): { host: string; aislado: boolean } {
  let host = "";
  try {
    host = new URL(url ?? "").hostname.toLowerCase().replace(/^\[|\]$/g, "");
  } catch {
    return { host: "(URL inválida)", aislado: false };
  }
  if (!host) return { host: "(sin host)", aislado: false };
  if (HOSTS_LOCALES.has(host)) return { host, aislado: true };
  const ensayo = endpointsEnsayo.some((ep) => new RegExp(`^${ep}(?:-pooler)?\\.[a-z0-9.-]+\\.neon\\.tech$`).test(host));
  return { host, aislado: ensayo };
}

// true si todas las URLs apuntan a una base aislada (local o ensayo autorizado).
export function esBaseAislada(urlsBase: readonly (string | undefined)[], endpointsEnsayo: readonly string[]): boolean {
  return urlsBase.every((url) => hostAislado(url, endpointsEnsayo).aislado);
}

export function decidirSimulacionPagos(
  valor: string | undefined,
  nodeEnv: string,
  urlsBase: readonly (string | undefined)[],
  endpointsEnsayo: readonly string[]
): DecisionSimulacion {
  if (valor?.trim() !== "true") return { habilitada: false, motivo: null };
  if (nodeEnv === "production") {
    throw new Error("PAGOS_SIMULACION=true no se admite con NODE_ENV=production.");
  }
  for (const url of urlsBase) {
    const { host, aislado } = hostAislado(url, endpointsEnsayo);
    if (!aislado) {
      return { habilitada: false, motivo: `la base ${host} es compartida (no es local ni la rama de ensayo autorizada)` };
    }
  }
  return { habilitada: true, motivo: null };
}
