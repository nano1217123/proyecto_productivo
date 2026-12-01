// Pagos de prueba (Wompi Sandbox) y vigencias de sede.
//
// Las vigencias de sede no distinguen ambiente: un pago de Sandbox aprobado
// renueva la sede igual que uno real. En una base compartida (Neon del equipo)
// eso cambiaría la vigencia que ven todos. Por eso:
// - Base aislada (local o la rama Neon de ensayo autorizada): todas las sedes
//   admiten pagos de prueba, salvo que se designe una.
// - Base compartida: solo la sede designada en WOMPI_SEDE_PRUEBAS. Sin ella,
//   ningún pago de prueba de sede se admite (falla cerrado).
// La política se aplica al listar opciones, al crear el checkout y al aplicar
// una aprobación (webhook o conciliación).

import { esBaseAislada } from "./pagosSimulacion.js";

export type PoliticaPagosPrueba =
  | { tipo: "todas" }
  | { tipo: "una"; sede: string }
  | { tipo: "ninguna"; motivo: string };

export const MOTIVO_SIN_SEDE_DESIGNADA =
  "Los pagos de prueba están deshabilitados en esta base compartida: falta designar la sede de demostración.";

export function decidirPagosPrueba(
  sedeDesignada: string | undefined,
  urlsBase: readonly (string | undefined)[],
  endpointsEnsayo: readonly string[],
  esSedeValida: (slug: string) => boolean
): PoliticaPagosPrueba {
  const sede = sedeDesignada?.trim();
  if (sede) {
    if (!esSedeValida(sede)) {
      throw new Error(`WOMPI_SEDE_PRUEBAS="${sede}" no es una sede del catálogo.`);
    }
    return { tipo: "una", sede };
  }
  return esBaseAislada(urlsBase, endpointsEnsayo) ? { tipo: "todas" } : { tipo: "ninguna", motivo: MOTIVO_SIN_SEDE_DESIGNADA };
}

// null si la sede admite pagos de prueba; si no, el motivo para mostrar.
export function motivoSedeSinPruebas(politica: PoliticaPagosPrueba, gymSlug: string, nombreSede: (slug: string) => string): string | null {
  if (politica.tipo === "todas") return null;
  if (politica.tipo === "ninguna") return politica.motivo;
  return gymSlug === politica.sede
    ? null
    : `Los pagos de prueba solo están habilitados para la sede de demostración (${nombreSede(politica.sede)}).`;
}

// Pagos de prueba del plan particular (usuario_particular). En una base
// compartida no hay una cuenta de demostración designada, así que fallan
// cerrados: solo se admiten en una base aislada (local o la rama Neon de
// ensayo autorizada). Mismo criterio de base aislada que las sedes.
export const MOTIVO_PARTICULAR_BASE_COMPARTIDA =
  "Los pagos de prueba de la suscripción personal están deshabilitados en esta base compartida: solo se admiten en una base aislada.";

// null si el plan particular admite pagos de prueba; si no, el motivo.
export function decidirPagosParticularesPrueba(
  urlsBase: readonly (string | undefined)[],
  endpointsEnsayo: readonly string[]
): string | null {
  return esBaseAislada(urlsBase, endpointsEnsayo) ? null : MOTIVO_PARTICULAR_BASE_COMPARTIDA;
}

export function describirPagosPrueba(politica: PoliticaPagosPrueba): string {
  if (politica.tipo === "todas") return "todas las sedes (base aislada)";
  if (politica.tipo === "una") return `solo la sede ${politica.sede}`;
  return "ninguna sede (base compartida sin WOMPI_SEDE_PRUEBAS)";
}
