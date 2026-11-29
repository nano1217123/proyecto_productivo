import assert from "node:assert/strict";
import { test } from "node:test";
import { presentacionResultado } from "./payments.js";

const sede = (extra) => ({ gym_slug: "jj-poblado", plan: "suscripcion_sede", ...extra });
const particular = (extra) => ({ gym_slug: null, plan: "suscripcion_particular", ...extra });
const acciones = (v) => v.acciones.map((a) => (a.tipo === "consultar" ? "consultar" : `${a.texto} → ${a.href}`));
const ofreceReintento = (v) => v.acciones.some((a) => a.texto === "Intentar el pago de nuevo");

test("sin transacción y sin confirmar con Wompi: estado incierto, consultar primero y sin pago nuevo", () => {
  const sinTx = sede({ estado: "PENDIENTE", transaccion_registrada: false });
  const enVentana = presentacionResultado(sinTx, { consultando: true });
  assert.equal(enVentana.titulo, "Aún no pudimos confirmar el estado del pago");
  assert.equal(enVentana.etiqueta, "Sin confirmar");
  assert.match(enVentana.descripcion, /No inicies otro pago hasta saberlo/);
  assert.deepEqual(acciones(enVentana), ["consultar", "Ver suscripciones de mis sedes → /dashboard?seccion=suscripcion"]);
  const fuera = presentacionResultado(sinTx);
  assert.match(fuera.descripcion, /Pulsa «Consultar de nuevo» antes de iniciar otro pago/);
  assert.equal(ofreceReintento(fuera), false);
  // La consulta a Wompi falló: sigue incierto y lo explica.
  const conError = presentacionResultado(sinTx, { errorConciliacion: true });
  assert.equal(conError.titulo, "Aún no pudimos confirmar el estado del pago");
  assert.match(conError.nota, /No pudimos comunicarnos con Wompi/);
  assert.equal(conError.acciones[0].tipo, "consultar");
  assert.equal(ofreceReintento(conError), false);
});

test("sin transacción y cierre confirmado por la conciliación: «sin completar» y pago nuevo como acción principal", () => {
  const v = presentacionResultado(sede({ estado: "PENDIENTE", transaccion_registrada: false }), { cierreConfirmado: true });
  assert.equal(v.titulo, "Pago sin completar");
  assert.match(v.descripcion, /no registra ningún pago.*No se hizo ningún cobro/);
  assert.deepEqual(acciones(v), ["Intentar el pago de nuevo → /dashboard?seccion=suscripcion", "consultar"]);
  assert.deepEqual(acciones(presentacionResultado(particular({ estado: "PENDIENTE", transaccion_registrada: false }), { cierreConfirmado: true })),
    ["Intentar el pago de nuevo → /dashboard/pagos", "consultar"]);
});

test("pendiente con transacción: esperar, no pagar dos veces y nunca ofrecer un pago nuevo", () => {
  for (const opciones of [{ consultando: true }, {}, { cierreConfirmado: true }]) {
    const v = presentacionResultado(sede({ estado: "PENDIENTE", transaccion_registrada: true }), opciones);
    assert.equal(v.titulo, "Pago pendiente");
    assert.match(v.nota, /No inicies otro pago.*dos veces/);
    assert.equal(v.acciones[0].tipo, "consultar");
    assert.equal(ofreceReintento(v), false, JSON.stringify(opciones));
  }
});

test("rechazado o con error: el pago nuevo solo aparece cuando la conciliación confirma el cierre", () => {
  for (const estado of ["RECHAZADO", "ERROR"]) {
    const sinConfirmar = presentacionResultado(sede({ estado, transaccion_registrada: true }), { consultando: true });
    assert.equal(sinConfirmar.tono, "error");
    assert.deepEqual(acciones(sinConfirmar), ["consultar", "Ver suscripciones de mis sedes → /dashboard?seccion=suscripcion"], estado);
    assert.match(sinConfirmar.nota, /misma ventana/);
    const conError = presentacionResultado(sede({ estado, transaccion_registrada: true }), { errorConciliacion: true });
    assert.equal(ofreceReintento(conError), false);
    assert.match(conError.nota, /No pudimos comunicarnos con Wompi/);
    const confirmado = presentacionResultado(sede({ estado, transaccion_registrada: true }), { cierreConfirmado: true });
    assert.deepEqual(acciones(confirmado), ["Intentar el pago de nuevo → /dashboard?seccion=suscripcion", "consultar"], estado);
  }
  assert.match(presentacionResultado(particular({ estado: "RECHAZADO", transaccion_registrada: true })).descripcion, /No se realizó ningún cobro/);
});

test("aprobado y anulado: una sola acción para volver, sin pago nuevo", () => {
  assert.deepEqual(acciones(presentacionResultado(sede({ estado: "APROBADO", transaccion_registrada: true }), { cierreConfirmado: true })),
    ["Ver suscripciones de mis sedes → /dashboard?seccion=suscripcion"]);
  assert.deepEqual(acciones(presentacionResultado(particular({ estado: "APROBADO", transaccion_registrada: true }))),
    ["Volver a la suscripción → /dashboard/pagos"]);
  const anulado = presentacionResultado(sede({ estado: "ANULADO", transaccion_registrada: true }));
  assert.deepEqual([anulado.etiqueta, anulado.acciones.length], ["Anulado", 1]);
});

test("super_admin vuelve a Reportes → Membresías con la sede del pago", () => {
  const destino = { rol: "super_admin" };
  const sinCompletar = presentacionResultado(sede({ estado: "PENDIENTE", transaccion_registrada: false }), { cierreConfirmado: true, ...destino });
  assert.deepEqual(acciones(sinCompletar), ["Intentar el pago de nuevo → /dashboard/reportes?categoria=membresias&gym=jj-poblado", "consultar"]);
  const aprobado = presentacionResultado(sede({ estado: "APROBADO", transaccion_registrada: true }), destino);
  assert.deepEqual(acciones(aprobado), ["Volver a Reportes → Membresías → /dashboard/reportes?categoria=membresias&gym=jj-poblado"]);
  // El admin y el usuario particular conservan sus destinos.
  assert.deepEqual(acciones(presentacionResultado(sede({ estado: "APROBADO", transaccion_registrada: true }), { rol: "admin" })),
    ["Ver suscripciones de mis sedes → /dashboard?seccion=suscripcion"]);
});
