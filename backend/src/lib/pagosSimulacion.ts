// Simulación de pagos aprobados para desarrollo y ensayo.
//
// Permite probar la activación y la renovación de una sede sin pasar por
// Wompi. Solo se activa con PAGOS_SIMULACION=true y nunca en producción:
// con NODE_ENV=production y la variable activada, el backend no arranca.

export const PROVEEDOR_SIMULACION = "simulacion";
export const PREFIJO_TRANSACCION_SIMULADA = "sim-";

export function simulacionPagosHabilitada(valor: string | undefined, nodeEnv: string): boolean {
  const pedida = valor?.trim() === "true";
  if (pedida && nodeEnv === "production") {
    throw new Error("PAGOS_SIMULACION=true no se admite con NODE_ENV=production.");
  }
  return pedida;
}
