import { modes, newExercise } from "../training/hooks/trainingSessionModel.js";

export const weekdays = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export const dayInitials = ["L", "M", "X", "J", "V", "S", "D"];

export const planFields = {
  series: { label: "Series", min: 1, max: 30 },
  repeticiones: { label: "Repeticiones objetivo / mín.", min: 1, max: 999 },
  repeticionesMax: { label: "Repeticiones máx.", min: 1, max: 999 },
  pesoKg: { label: "Peso objetivo (kg)", min: 0, max: 1500, step: "any" },
  asistenciaKg: { label: "Asistencia objetivo (kg)", min: 0, max: 1500, step: "any" },
  descanso: { label: "Descanso (s)", min: 0, max: 3600 },
  duracionSeg: { label: "Duración (s)", min: 1, max: 86400 },
  distanciaKm: { label: "Distancia (km)", min: 0, max: 1000, step: "any" },
};

export function fieldsFor(type, timedMobility) {
  const measured = modes[type]?.fields ?? modes.fuerza.fields;
  const keys = type === "cardio" ? [] : ["series"];
  if (measured.includes("repeticiones") && !(type === "movilidad" && timedMobility)) keys.push("repeticiones", "repeticionesMax");
  if (measured.includes("duracion_seg") && (type !== "movilidad" || timedMobility)) keys.push("duracionSeg");
  if (measured.includes("distancia_km")) keys.push("distanciaKm");
  if (measured.includes("peso_kg")) keys.push("pesoKg");
  if (measured.includes("asistencia_kg")) keys.push("asistenciaKg");
  if (type !== "cardio") keys.push("descanso");
  return keys;
}

export function exerciseType(item) {
  return item.plan?.tipo || newExercise(item.ejercicio_id ?? item.id, item).tipo;
}

export function routineStats(items) {
  const groups = [...new Set(items.map((item) => item.grupo_nombre).filter(Boolean))];
  let series = 0;
  let seconds = Math.max(0, items.length - 1) * 30;
  let known = items.length > 0;
  for (const item of items) {
    const plan = item.plan || {};
    const count = plan.series ?? 1;
    const execution = plan.duracionSeg ?? (plan.repeticiones == null ? null : (plan.repeticionesMax ?? plan.repeticiones) * 3);
    series += count;
    known &&= execution != null;
    seconds += (execution ?? 0) * count + (plan.descanso ?? 60) * (count - 1);
  }
  return { groups, series, minutes: known ? Math.ceil(seconds / 60) : null };
}

export function routineUrl(gym, path = "") {
  return `/dashboard/rutinas${path}?gym=${encodeURIComponent(gym)}`;
}

// Rutinas organizadas por día. Cada ejercicio tiene «dia» (1 = lunes … 7 =
// domingo). En las rutinas anteriores «dia» es null: el ejercicio aplica a
// todos los días de entrenamiento («dias» de la rutina).
export { DEFAULT_REPS, DEFAULT_SERIES } from "../training/hooks/trainingSessionModel.js";

export function isPerDay(items) {
  return items.some((item) => item.dia != null);
}

export function itemsForDay(items, day) {
  return items.filter((item) => item.dia == null || item.dia === day);
}

export function todayWeekday(now = new Date()) {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota" }).format(now);
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

// Día que se muestra o se propone al iniciar: hoy si tiene ejercicios; si no,
// el siguiente día de entrenamiento de la semana.
export function suggestedDay(routine, today = todayWeekday()) {
  const items = routine.ejercicios ?? [];
  const training = (day) => routine.dias.includes(day) && itemsForDay(items, day).length > 0;
  if (!isPerDay(items)) return routine.dias.includes(today) ? today : routine.dias[0] ?? today;
  for (let offset = 0; offset < 7; offset++) {
    const day = ((today - 1 + offset) % 7) + 1;
    if (training(day)) return day;
  }
  return today;
}

// Primer día de entrenamiento sin ejercicios (incumple la regla del backend).
export function emptyTrainingDay(dias, items) {
  if (!isPerDay(items)) return null;
  return dias.find((day) => !itemsForDay(items, day).length) ?? null;
}
