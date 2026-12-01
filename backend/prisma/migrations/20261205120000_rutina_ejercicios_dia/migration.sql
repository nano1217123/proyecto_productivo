-- Rutinas organizadas por día de la semana.
-- Columna opcional: las filas existentes quedan en NULL (el ejercicio aplica a
-- todos los días de entrenamiento de la rutina, como hasta ahora). No reescribe
-- la tabla ni modifica datos.
ALTER TABLE "rutina_ejercicios" ADD COLUMN "dia" INTEGER;

ALTER TABLE "rutina_ejercicios"
  ADD CONSTRAINT "rutina_ejercicios_dia_check" CHECK ("dia" IS NULL OR "dia" BETWEEN 1 AND 7);
