import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "../src/errors/AppError.js";
import { rutinaSesion } from "../src/service/rutinaSesion.js";

type Rutina = Parameters<typeof rutinaSesion>[0];

const plan = { tipo: "fuerza", series: 2, repeticiones: 10, repeticionesMax: null, descanso: 60,
  pesoKg: null, asistenciaKg: null, duracionSeg: null, distanciaKm: null, notas: null };

function ejercicio(ejercicio_id: number, dia: number | null) {
  return { ejercicio_id, orden: ejercicio_id, dia, nombre: `Ejercicio ${ejercicio_id}`, grupo_nombre: "Pecho",
    equipo: "Barra", imagen_url: null, video_url: null, musculo_principal: null, plan };
}

// Solo el lunes es de entrenamiento; un ejercicio es del lunes y otro no tiene día.
const rutina = {
  id: "rutina", nombre: "Solo lunes", dia_etiqueta: null, descripcion: null, objetivo: null, notas: null,
  dias: [1], archivada: false, actualizadoEn: new Date(), total_ejercicios: 2,
  ejercicios: [ejercicio(1, 1), ejercicio(2, null)],
} as unknown as Rutina;

test("un día fuera de rutina.dias es de descanso aunque haya ejercicios sin día", () => {
  assert.throws(() => rutinaSesion(rutina, 2), (error) =>
    error instanceof AppError && error.statusCode === 400 && /martes es día de descanso/.test(error.message));
});

test("el día de entrenamiento carga sus ejercicios y los que no tienen día", () => {
  const { contenido, dia } = rutinaSesion(rutina, 1);
  assert.equal(dia, 1);
  assert.equal(contenido.nombre, "Solo lunes · Lunes");
  assert.deepEqual(contenido.ejercicios.map(({ ejercicio_id }) => ejercicio_id), [1, 2]);
});

test("una rutina sin días por ejercicio no exige día de entrenamiento", () => {
  const anterior = { ...rutina, ejercicios: [ejercicio(1, null), ejercicio(2, null)] } as Rutina;
  const { contenido, dia } = rutinaSesion(anterior, 5);
  assert.equal(dia, null);
  assert.equal(contenido.ejercicios.length, 2);
});
