import assert from "node:assert/strict";
import { test } from "node:test";
import { presentacionResultado } from "./payments.js";

const sede = (extra) => ({ gym_slug: "jj-poblado", plan: "suscripcion_sede", ...extra });
const particular = (extra) => ({ gym_slug: null, plan: "suscripcion_particular", ...extra });
const acciones = (v) => v.acciones.map((a) => (a.tipo === "consultar" ? "consultar" : `${a.texto} → ${a.href}`));

test("checkout cerrado sin pagar: «sin completar», sin cobro y con reintento como acción principal", () => {
  const enVentana = presentacionResultado(sede({ estado: "PENDIENTE", transaccion_registrada: false }), { consultando: true });
  assert.equal(enVentana.titulo, "Pago sin completar");
  assert.equal(enVentana.etiqueta, "Sin completar");
  assert.match(enVentana.descripcion, /no registra ningún pago.*no se hizo ningún cobro/);
  assert.match(enVentana.nota, /otra pestaña.*detectará sola/);
  assert.deepEqual(acciones(enVentana), ["Intentar el pago de nuevo → /dashboard?seccion=suscripcion", "consultar"]);
  const fuera = presentacionResultado(sede({ estado: "PENDIENTE", transaccion_registrada: false }));
  assert.match(fuera.nota, /pulsa «Consultar de nuevo»/);
  assert.deepEqual(acciones(presentacionResultado(particular({ estado: "PENDIENTE", transaccion_registrada: false }))),
    ["Intentar el pago de nuevo → /dashboard/pagos", "consultar"]);
});

test("pendiente con transacción: esperar, no pagar dos veces y consultar como acción principal", () => {
  const enVentana = presentacionResultado(sede({ estado: "PENDIENTE", transaccion_registrada: true }), { consultando: true });
  assert.equal(enVentana.titulo, "Pago pendiente");
  assert.match(enVentana.descripcion, /Wompi recibió el pago.*se actualizará sola/);
  assert.match(enVentana.nota, /No inicies otro pago.*dos veces/);
  assert.deepEqual(acciones(enVentana), ["consultar", "Ver suscripciones de mis sedes → /dashboard?seccion=suscripcion"]);
  const fuera = presentacionResultado(sede({ estado: "PENDIENTE", transaccion_registrada: true }));
  assert.match(fuera.descripcion, /llegará al servidor aunque cierres esta página/);
  assert.ok(!acciones(fuera).some((a) => a.startsWith("Intentar")), "no ofrece pagar otra vez");
});

test("rechazado o con error: reintentar como acción principal y consultar por si reintentó en Wompi", () => {
  for (const estado of ["RECHAZADO", "ERROR"]) {
    const v = presentacionResultado(sede({ estado, transaccion_registrada: true }), { consultando: true });
    assert.equal(v.tono, "error");
    assert.deepEqual(acciones(v), ["Intentar el pago de nuevo → /dashboard?seccion=suscripcion", "consultar"], estado);
    assert.match(v.nota, /misma ventana de Wompi/);
  }
  const rechazado = presentacionResultado(particular({ estado: "RECHAZADO", transaccion_registrada: true }));
  assert.match(rechazado.descripcion, /No se realizó ningún cobro/);
  assert.equal(rechazado.acciones[0].href, "/dashboard/pagos");
  assert.match(rechazado.nota, /pulsa «Consultar de nuevo»/);
});

test("aprobado y anulado: una sola acción para volver, sin duplicados", () => {
  assert.deepEqual(acciones(presentacionResultado(sede({ estado: "APROBADO", transaccion_registrada: true }))),
    ["Ver suscripciones de mis sedes → /dashboard?seccion=suscripcion"]);
  assert.deepEqual(acciones(presentacionResultado(particular({ estado: "APROBADO", transaccion_registrada: true }))),
    ["Volver a la suscripción → /dashboard/pagos"]);
  const anulado = presentacionResultado(sede({ estado: "ANULADO", transaccion_registrada: true }));
  assert.deepEqual([anulado.etiqueta, anulado.acciones.length], ["Anulado", 1]);
});
