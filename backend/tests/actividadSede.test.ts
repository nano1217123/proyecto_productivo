import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { AppError } from "../src/errors/AppError.js";
import { construirActividad, semanasActividad, ventanaActividad } from "../src/lib/actividadSede.js";
import type { GestionRepository } from "../src/repositories/gestion.repository.js";

// El servicio no toca la base: se le pasa un repositorio falso.
mock.module(new URL("../src/lib/prisma.ts", import.meta.url).href, { namedExports: { prisma: {} } });
const { createGestionService } = await import("../src/service/gestion.service.js");

// 30 de noviembre de 2026, 22:00 en Bogotá (ya es 1 de diciembre en UTC).
const AHORA = new Date("2026-12-01T03:00:00Z");

test("el período son los últimos 30 días calendario en hora de Bogotá", () => {
  const ventana = ventanaActividad(AHORA);
  assert.equal(ventana.desde, "2026-11-01");
  assert.equal(ventana.hasta, "2026-11-30");
  assert.equal(ventana.inicio.toISOString(), "2026-11-01T05:00:00.000Z");
  assert.equal(ventana.fin.toISOString(), "2026-12-01T05:00:00.000Z");
});

test("agrupa por semanas de lunes a domingo en Bogotá, recortadas al período", () => {
  const ventana = ventanaActividad(AHORA);
  const semanas = semanasActividad(ventana, [
    new Date("2026-11-01T05:00:00Z"), // domingo 1, 00:00 en Bogotá
    new Date("2026-11-03T04:59:00Z"), // lunes 2, 23:59 en Bogotá
    new Date("2026-11-09T04:59:59Z"), // domingo 8, 23:59:59 en Bogotá
    new Date("2026-11-09T05:00:00Z"), // lunes 9, 00:00 en Bogotá
    new Date("2026-12-01T03:00:00Z"), // lunes 30, 22:00 en Bogotá
    new Date("2026-11-01T04:59:59Z"), // 31 de octubre en Bogotá: fuera del período
  ]);
  assert.deepEqual(semanas, [
    { inicio: "2026-11-01", fin: "2026-11-01", vinculaciones: 1 },
    { inicio: "2026-11-02", fin: "2026-11-08", vinculaciones: 2 },
    { inicio: "2026-11-09", fin: "2026-11-15", vinculaciones: 1 },
    { inicio: "2026-11-16", fin: "2026-11-22", vinculaciones: 0 },
    { inicio: "2026-11-23", fin: "2026-11-29", vinculaciones: 0 },
    { inicio: "2026-11-30", fin: "2026-11-30", vinculaciones: 1 },
  ]);
});

test("sin actividad devuelve todas las semanas en cero", () => {
  const actividad = construirActividad(ventanaActividad(AHORA), {
    vinculaciones: [], invitacionesCreadas: 0, invitacionesCanjeadas: 0,
  });
  assert.equal(actividad.total_vinculaciones, 0);
  assert.equal(actividad.zona_horaria, "America/Bogota");
  assert.equal(actividad.dias, 30);
  assert.ok(actividad.semanas.length >= 5 && actividad.semanas.every(({ vinculaciones }) => vinculaciones === 0));
  assert.deepEqual(actividad.invitaciones, { creadas: 0, canjeadas: 0 });
});

function servicio(administra: string[]) {
  const llamadas: unknown[][] = [];
  const repository = {
    administraSede: async (_id: string, slug: string) => administra.includes(slug),
    actividadSede: async (...args: unknown[]) => {
      llamadas.push(args);
      return { vinculaciones: [new Date("2026-11-20T15:00:00Z")], invitacionesCreadas: 3, invitacionesCanjeadas: 1 };
    },
  } as unknown as GestionRepository;
  return { service: createGestionService(repository), llamadas };
}

const rechazo = (status: number) => (error: unknown) => error instanceof AppError && error.statusCode === status;

test("solo el admin de la sede (o un super_admin) consulta su actividad", async () => {
  const { service, llamadas } = servicio(["jj-poblado"]);
  const admin = { id: "admin", rol: "admin" as const };

  await assert.rejects(service.actividadSede(admin, "power-laureles", AHORA), rechazo(403));
  await assert.rejects(service.actividadSede(admin, "no-existe", AHORA), rechazo(404));
  await assert.rejects(service.actividadSede({ id: "c", rol: "cliente" }, "jj-poblado", AHORA), rechazo(403));
  assert.equal(llamadas.length, 0, "no consulta la base sin autorización");

  const actividad = await service.actividadSede(admin, "jj-poblado", AHORA);
  assert.deepEqual(llamadas[0], ["jj-poblado", new Date("2026-11-01T05:00:00Z"), new Date("2026-12-01T05:00:00Z")]);
  assert.equal(actividad.total_vinculaciones, 1);
  assert.deepEqual(actividad.invitaciones, { creadas: 3, canjeadas: 1 });

  await service.actividadSede({ id: "s", rol: "super_admin" }, "power-laureles", AHORA);
  assert.equal(llamadas.length, 2);
});
