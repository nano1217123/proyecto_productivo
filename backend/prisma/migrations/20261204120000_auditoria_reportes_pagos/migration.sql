-- Añade el tipo de reporte "pagos" (registro de pagos de sedes del super_admin)
-- a la auditoría de reportes. Solo amplía el CHECK: no toca filas existentes.
BEGIN;

ALTER TABLE "public"."auditoria_reportes" DROP CONSTRAINT "auditoria_reportes_tipo_check";
ALTER TABLE "public"."auditoria_reportes" ADD CONSTRAINT "auditoria_reportes_tipo_check"
  CHECK ("tipo_reporte" IN ('resenas', 'progreso', 'rutinas', 'ejercicios', 'membresias', 'pagos'));

COMMIT;
