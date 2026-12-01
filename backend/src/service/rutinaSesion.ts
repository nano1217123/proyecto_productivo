import { AppError } from "../errors/AppError.js";
import type { RutinasRepository } from "../repositories/rutinas.repository.js";
import { contenidoSesion, leerSesion, tipoRegistro } from "../validator/sesionEntrenamiento.validator.js";

type Rutina = NonNullable<Awaited<ReturnType<RutinasRepository["findByIdForUsuario"]>>>;
type Ejercicio = Rutina["ejercicios"][number];

export const NOMBRES_DIA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

function tipoSugerido(item: Ejercicio) {
  const equipo = item.equipo?.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase() || "";
  const texto = `${item.nombre} ${equipo}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/estiramiento/.test(texto)) return "estiramiento";
  if (/movilidad/.test(texto)) return "movilidad";
  if (/plancha|isometric/.test(texto)) return "isometrico";
  if (/caminadora|eliptica|bicicleta estatica/.test(texto)) return "cardio";
  if (/asistid/.test(texto)) return "asistido";
  return equipo === "peso corporal" ? "corporal" : "fuerza";
}

// Día de la semana en Bogotá (1 = lunes … 7 = domingo).
export function diaActual(ahora = new Date()) {
  const fecha = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota" }).format(ahora);
  return ((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

export function esRutinaPorDia(rutina: Rutina) {
  return rutina.ejercicios.some((item) => item.dia != null);
}

// Construye la sesión a partir de la rutina. En las rutinas organizadas por
// día solo se cargan los ejercicios de ese día (más los que no tienen día, de
// rutinas anteriores). Sin día explícito se usa el día actual. Las series
// llegan precargadas con los valores objetivo y se pueden editar en la sesión
// sin modificar la rutina.
export function rutinaSesion(rutina: Rutina, diaSolicitado?: number) {
  if (rutina.archivada) throw new AppError(409, "Restaura la rutina antes de iniciar un entrenamiento.");
  if (!rutina.ejercicios.length) throw new AppError(400, "Agrega al menos un ejercicio antes de iniciar.");
  const porDia = esRutinaPorDia(rutina);
  const dia = porDia ? diaSolicitado ?? diaActual() : null;
  // El día debe ser de entrenamiento: los ejercicios sin día no convierten un
  // día de descanso en uno de entrenamiento.
  const ejercicios = dia == null ? rutina.ejercicios
    : rutina.dias.includes(dia) ? rutina.ejercicios.filter((item) => item.dia == null || item.dia === dia) : [];
  if (dia != null && !ejercicios.length) {
    throw new AppError(400, `El ${NOMBRES_DIA[dia - 1].toLowerCase()} es día de descanso en esta rutina. Elige otro día.`);
  }
  const contenido = leerSesion(contenidoSesion, {
    nombre: dia == null ? rutina.nombre : `${rutina.nombre} · ${NOMBRES_DIA[dia - 1]}`,
    notas: rutina.notas ?? "",
    ejercicios: ejercicios.map((item) => {
      const plan = item.plan;
      const tipo = tipoRegistro.safeParse(plan.tipo).data ?? tipoSugerido(item);
      const porTiempo = ["cardio", "isometrico", "estiramiento"].includes(tipo) || (tipo === "movilidad" && plan.duracionSeg != null);
      const objetivo = {
        repeticiones: porTiempo ? null : plan.repeticiones,
        repeticiones_max: porTiempo ? null : plan.repeticionesMax,
        peso_kg: plan.pesoKg, asistencia_kg: plan.asistenciaKg, duracion_seg: plan.duracionSeg, distancia_km: plan.distanciaKm,
      };
      const { repeticiones_max: _max, ...medidas } = objetivo;
      const serie = Object.fromEntries(Object.entries(medidas).filter(([, valor]) => valor != null));
      return {
        ejercicio_id: item.ejercicio_id, tipo, descanso: plan.descanso ?? 60, notas: plan.notas ?? "",
        objetivo,
        series: Array.from({ length: plan.series ?? 1 }, () => ({ ...serie, completada: false })),
      };
    }),
  });
  return { contenido, dia };
}
