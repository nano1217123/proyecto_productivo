// Actividad reciente de una sede para el inicio del administrador.
//
// - Período fijo: los últimos 30 días calendario en hora de Bogotá, hoy
//   incluido (desde las 00:00 del primer día hasta el final de hoy).
// - Semanas de lunes a domingo en hora de Bogotá. La primera y la última se
//   recortan a los límites del período, así que pueden tener menos de 7 días.
// - Colombia no tiene horario de verano: el desfase es siempre UTC-5.
export const ZONA_ACTIVIDAD = "America/Bogota";
export const DIAS_ACTIVIDAD = 30;

const formatoDia = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA_ACTIVIDAD });

// Fecha calendario (AAAA-MM-DD) de un instante en hora de Bogotá.
export function diaBogota(instante: Date): string {
  return formatoDia.format(instante);
}

function sumarDias(dia: string, dias: number): string {
  const fecha = new Date(`${dia}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

function inicioDelDia(dia: string): Date {
  return new Date(`${dia}T00:00:00-05:00`);
}

export interface VentanaActividad {
  desde: string;
  hasta: string;
  // Límites como instantes: [inicio, fin) para las consultas.
  inicio: Date;
  fin: Date;
}

export function ventanaActividad(ahora = new Date()): VentanaActividad {
  const hasta = diaBogota(ahora);
  const desde = sumarDias(hasta, -(DIAS_ACTIVIDAD - 1));
  return { desde, hasta, inicio: inicioDelDia(desde), fin: inicioDelDia(sumarDias(hasta, 1)) };
}

export interface SemanaActividad {
  inicio: string;
  fin: string;
  vinculaciones: number;
}

// Agrupa los instantes de vinculación por semana (lunes a domingo). Incluye
// las semanas sin vinculaciones para que la gráfica no salte períodos.
export function semanasActividad(ventana: VentanaActividad, vinculaciones: Date[]): SemanaActividad[] {
  const dia = new Date(`${ventana.desde}T00:00:00Z`);
  const lunes = sumarDias(ventana.desde, -((dia.getUTCDay() + 6) % 7));
  const semanas: SemanaActividad[] = [];
  for (let inicio = lunes; inicio <= ventana.hasta; inicio = sumarDias(inicio, 7)) {
    const domingo = sumarDias(inicio, 6);
    semanas.push({
      inicio: inicio < ventana.desde ? ventana.desde : inicio,
      fin: domingo > ventana.hasta ? ventana.hasta : domingo,
      vinculaciones: 0,
    });
  }
  for (const instante of vinculaciones) {
    const fecha = diaBogota(instante);
    const semana = semanas.find(({ inicio, fin }) => inicio <= fecha && fecha <= fin);
    if (semana) semana.vinculaciones += 1;
  }
  return semanas;
}

export interface ActividadSede {
  zona_horaria: string;
  dias: number;
  desde: string;
  hasta: string;
  semanas: SemanaActividad[];
  total_vinculaciones: number;
  invitaciones: { creadas: number; canjeadas: number };
}

export function construirActividad(
  ventana: VentanaActividad,
  datos: { vinculaciones: Date[]; invitacionesCreadas: number; invitacionesCanjeadas: number }
): ActividadSede {
  const semanas = semanasActividad(ventana, datos.vinculaciones);
  return {
    zona_horaria: ZONA_ACTIVIDAD,
    dias: DIAS_ACTIVIDAD,
    desde: ventana.desde,
    hasta: ventana.hasta,
    semanas,
    total_vinculaciones: semanas.reduce((total, { vinculaciones }) => total + vinculaciones, 0),
    invitaciones: { creadas: datos.invitacionesCreadas, canjeadas: datos.invitacionesCanjeadas },
  };
}
