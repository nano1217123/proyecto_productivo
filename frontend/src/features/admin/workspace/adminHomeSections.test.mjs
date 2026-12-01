import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

globalThis.React = React;
const modulo = await import("./AdminHomeSections.jsx");
const { SedeActivity, SubscriptionSummary, weekLabel } = modulo.default?.SedeActivity ? modulo.default : modulo;
const pagos = await import("../../payments/lib/payments.js");
const { vencimientoSuscripcion, SIN_VENCIMIENTO } = pagos.default?.vencimientoSuscripcion ? pagos.default : pagos;

const render = (Componente, result) => renderToStaticMarkup(React.createElement(Componente, { result }));
const semanas = (valores) => [
  { inicio: "2026-11-01", fin: "2026-11-01" }, { inicio: "2026-11-02", fin: "2026-11-08" },
  { inicio: "2026-11-09", fin: "2026-11-15" }, { inicio: "2026-11-16", fin: "2026-11-22" },
  { inicio: "2026-11-23", fin: "2026-11-29" }, { inicio: "2026-11-30", fin: "2026-11-30" },
].map((semana, i) => ({ ...semana, vinculaciones: valores[i] }));
const actividad = (valores, invitaciones = { creadas: 0, canjeadas: 0 }) => ({
  zona_horaria: "America/Bogota", dias: 30, desde: "2026-11-01", hasta: "2026-11-30",
  semanas: semanas(valores), total_vinculaciones: valores.reduce((a, b) => a + b, 0), invitaciones,
});

test("las semanas se rotulan con su rango sin desplazar el día", () => {
  assert.equal(weekLabel({ inicio: "2026-11-02", fin: "2026-11-08" }), "2 a 8 de nov");
  assert.equal(weekLabel({ inicio: "2026-11-30", fin: "2026-11-30" }), "30 de nov");
  assert.equal(weekLabel({ inicio: "2026-10-26", fin: "2026-11-01" }), "26 de oct al 1 de nov");
});

test("actividad con vinculaciones: total, barras por semana e invitaciones", () => {
  const vista = render(SedeActivity, { data: actividad([0, 2, 1, 0, 4, 0], { creadas: 5, canjeadas: 2 }) });
  assert.match(vista, /<h2 id="gym-activity">Actividad de la sede<\/h2>/);
  assert.match(vista, /Últimos 30 días · 1 a 30 de nov/);
  assert.match(vista, /<strong>7<\/strong> Nuevas vinculaciones/);
  assert.doesNotMatch(vista, /Membresías vigentes/);
  assert.match(vista, /<ul class="gym-chart" aria-label="Nuevas vinculaciones por semana">/);
  assert.equal(vista.match(/<li>/g).length, 6);
  assert.match(vista, /<span style="height:100%"><\/span>/, "la semana mayor llena la barra");
  assert.match(vista, /<span style="height:25%"><\/span>/);
  assert.match(vista, /Semana del <\/span>2 a 8 de nov/);
  assert.match(vista, /<dt>Invitaciones creadas<\/dt><dd>5<\/dd>/);
  assert.match(vista, /<dt>Invitaciones canjeadas<\/dt><dd>2<small> de 5<\/small><\/dd>/);
});

test("actividad: estados de carga, error, sin actividad y solo invitaciones", () => {
  assert.match(render(SedeActivity, { loading: true }), /role="status".*Cargando información/);
  const error = render(SedeActivity, { error: new Error("x"), reload() {} });
  assert.match(error, /role="alert".*No se pudo consultar la actividad de la sede\..*Reintentar/);

  const vacia = render(SedeActivity, { data: actividad([0, 0, 0, 0, 0, 0]) });
  assert.match(vacia, /Sin nuevas vinculaciones ni invitaciones en los últimos 30 días\./);
  assert.doesNotMatch(vacia, /gym-chart/);

  const soloInvitaciones = render(SedeActivity, { data: actividad([0, 0, 0, 0, 0, 0], { creadas: 3, canjeadas: 0 }) });
  assert.match(soloInvitaciones, /<strong>0<\/strong> Nuevas vinculaciones/);
  assert.match(soloInvitaciones, /Sin nuevas vinculaciones en este período\./);
  assert.match(soloInvitaciones, /<dt>Invitaciones creadas<\/dt><dd>3<\/dd>/);
});

const opcion = (suscripcion) => ({ plan: "suscripcion_sede", gym_slug: "power-laureles", suscripcion });

test("suscripción: vencimiento con el formateador de pagos, en hora de Colombia", () => {
  const activa = render(SubscriptionSummary, { data: opcion({ estado: "activa", vigente_hasta: "2026-12-15T17:00:00.000Z" }) });
  assert.match(activa, /<strong>Suscripción de sede<\/strong><span class="gym-pill">Activa<\/span>/);
  assert.match(activa, /Vence el 15 de diciembre de 2026 a las 12:00/);
  const vencida = render(SubscriptionSummary, { data: opcion({ estado: "vencida", vigente_hasta: "2026-11-02T04:30:00.000Z" }) });
  assert.match(vencida, /Vencida/);
  assert.match(vencida, /Venció el 1 de noviembre de 2026 a las 11:30/, "4:30 UTC es el día anterior en Bogotá");
});

test("suscripción sin fecha: solo dice «Aún no hay pagos aprobados» si no hay ningún intento de pago", () => {
  const sinSuscripcion = { estado: "sin_suscripcion", vigente_hasta: null };
  const sinIntentos = render(SubscriptionSummary, { data: { ...opcion(sinSuscripcion), ultimo_pago: null } });
  assert.match(sinIntentos, /Sin suscripción/);
  assert.match(sinIntentos, /Aún no hay pagos aprobados para esta sede\./);
  assert.doesNotMatch(sinIntentos, /Vence|Venció|Sin fecha de vencimiento/);

  const intento = { referencia: "ref-1", estado: "PENDIENTE", creado_en: "2026-11-29T19:41:03.000Z", transaccion_registrada: false };
  for (const ultimo_pago of [intento, { ...intento, estado: "RECHAZADO" }, undefined]) {
    const vista = render(SubscriptionSummary, { data: { ...opcion(sinSuscripcion), ultimo_pago } });
    assert.match(vista, /Sin fecha de vencimiento registrada\./, `ultimo_pago: ${ultimo_pago?.estado ?? "sin dato"}`);
    assert.doesNotMatch(vista, /Aún no hay pagos aprobados|Vence|Venció/);
  }
});

test("suscripción: estados de carga, error y sin datos", () => {
  assert.match(render(SubscriptionSummary, { loading: true }), /Cargando información/);
  assert.match(render(SubscriptionSummary, { error: new Error("x"), reload() {} }), /No se pudo consultar la suscripción\..*Reintentar/);
  assert.match(render(SubscriptionSummary, { data: null }), /Información de suscripción no disponible\./);
});

test("vencimientoSuscripcion es el mismo texto que usa la tarjeta de pagos", () => {
  assert.equal(vencimientoSuscripcion(null), null);
  assert.equal(vencimientoSuscripcion({ estado: "activa", vigente_hasta: "fecha inválida" }), null);
  assert.match(vencimientoSuscripcion({ estado: "activa", vigente_hasta: "2026-12-15T17:00:00.000Z" }), /^Vence el 15 de diciembre de 2026/);
  assert.equal(SIN_VENCIMIENTO, "Aún no hay pagos aprobados para esta sede.");
});
