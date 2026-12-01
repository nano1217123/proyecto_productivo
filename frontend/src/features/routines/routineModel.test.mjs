import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyTrainingDay, isPerDay, itemsForDay, suggestedDay, todayWeekday } from "./routineModel.js";

const item = (ejercicio_id, dia = null) => ({ ejercicio_id, dia, plan: {} });

test("una rutina anterior (sin días por ejercicio) aplica todos sus ejercicios a cada día", () => {
  const items = [item(1), item(2)];
  assert.equal(isPerDay(items), false);
  assert.deepEqual(itemsForDay(items, 3).map(({ ejercicio_id }) => ejercicio_id), [1, 2]);
  assert.equal(emptyTrainingDay([1, 3], items), null);
});

test("los ejercicios de días distintos no se mezclan; los comunes cuentan para todos", () => {
  const items = [item(1, 1), item(2, 3), item(3)];
  assert.equal(isPerDay(items), true);
  assert.deepEqual(itemsForDay(items, 1).map(({ ejercicio_id }) => ejercicio_id), [1, 3]);
  assert.deepEqual(itemsForDay(items, 3).map(({ ejercicio_id }) => ejercicio_id), [2, 3]);
  assert.deepEqual(itemsForDay([item(1, 1)], 2), []);
});

test("detecta días de entrenamiento sin ejercicios", () => {
  assert.equal(emptyTrainingDay([1, 4], [item(1, 1)]), 4);
  assert.equal(emptyTrainingDay([1], [item(1, 1)]), null);
});

test("propone hoy si tiene ejercicios y, si no, el siguiente día de entrenamiento", () => {
  const rutina = { dias: [2, 5], ejercicios: [item(1, 2), item(2, 5)] };
  assert.equal(suggestedDay(rutina, 2), 2);
  assert.equal(suggestedDay(rutina, 3), 5);
  assert.equal(suggestedDay(rutina, 6), 2);
  assert.equal(suggestedDay({ dias: [4], ejercicios: [item(1)] }, 1), 4);
  assert.equal(suggestedDay({ dias: [], ejercicios: [item(1)] }, 6), 6);
});

test("el día actual se calcula en la zona horaria de Bogotá", () => {
  // 2026-12-01 03:00 UTC es lunes 30 de noviembre a las 22:00 en Bogotá.
  assert.equal(todayWeekday(new Date("2026-12-01T03:00:00Z")), 1);
  assert.equal(todayWeekday(new Date("2026-12-01T12:00:00Z")), 2);
});
