import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

globalThis.React = React;
const tarjeta = await import("./TarjetaSedePago.jsx");
const { default: TarjetaDefault, UltimoPago, AvisoPagoPrueba } = tarjeta.default?.UltimoPago ? tarjeta.default : tarjeta;
const TarjetaSedePago = TarjetaDefault?.default ?? TarjetaDefault;
const lib = await import("../lib/ultimoPago.js");
const { estadoUltimoPago, mensajeConsulta, iniciarConsulta, consultaRespondida, consultaFallida } = lib.default?.mensajeConsulta ? lib.default : lib;

const opcion = (extra = {}) => ({
  plan: "suscripcion_sede", periodo: "mensual", gym_slug: "power-laureles", precio_usd_centavos: 15000, tasa_usd_cop: "4000",
  monto_en_centavos: 60000000, moneda: "COP", disponible: true, motivo_no_disponible: null, ambiente: "test",
  suscripcion: { gym_slug: "power-laureles", estado: "activa", vigente_hasta: "2026-12-15T17:00:00.000Z" }, ultimo_pago: null, ...extra,
});
const ultimoPendiente = { referencia: "jjgym-ref-1", estado: "PENDIENTE", creado_en: "2026-11-29T19:41:03.000Z", transaccion_registrada: false };
const render = (props) => renderToStaticMarkup(React.createElement(TarjetaSedePago, {
  Titulo: "h3", bloqueado: false, consulta: null, onElegir() {}, onConsultar() {}, ...props }));

test("la tarjeta del admin muestra la sede, su vigencia, el aviso de prueba y Renovar", () => {
  const vista = render({ opcion: opcion() });
  assert.match(vista, /<h3[^>]*>Power Laureles<\/h3>/);
  assert.match(vista, /\$\s600\.000/);
  assert.match(vista, />Activa<\/span><span>Vence el 15 de diciembre de 2026/);
  assert.match(vista, /<p id="aviso-prueba-power-laureles"[^>]*><strong[^>]*>Pago de prueba · Sin cobro real<\/strong>/);
  assert.match(vista, /<button(?=[^>]*aria-describedby="aviso-prueba-power-laureles")(?=[^>]*aria-label="Renovar la suscripción de Power Laureles")[^>]*>Renovar<\/button>/);
  assert.ok(vista.indexOf("Pago de prueba · Sin cobro real") < vista.indexOf(">Renovar<"), "el aviso va antes del botón");
  assert.doesNotMatch(vista, /Último pago de la sede|Consultar último pago/, "sin intentos no hay nada que consultar");
  assert.doesNotMatch(render({ opcion: opcion({ ambiente: "prod" }) }), /Pago de prueba/);
});

test("junto a Renovar, «Consultar último pago» muestra el último intento de la sede", () => {
  const vista = render({ opcion: opcion({ ultimo_pago: ultimoPendiente }) });
  assert.match(vista, /Último pago de la sede/);
  assert.match(vista, />Sin confirmar</);
  assert.match(vista, /jjgym-ref-1/);
  assert.match(vista, /<button(?=[^>]*aria-label="Consultar último pago de Power Laureles")[^>]*>Consultar último pago<\/button>/);
  assert.doesNotMatch(vista, /<button[^>]* disabled=""[^>]*>Consultar último pago/);
  assert.match(vista, /Consúltalo antes de iniciar otro pago/);
  assert.ok(vista.indexOf(">Renovar<") < vista.indexOf("Último pago de la sede"));
  assert.match(render({ opcion: opcion({ ultimo_pago: ultimoPendiente }), bloqueado: true }), /<button[^>]* disabled=""[^>]*>Consultar último pago/);
});

test("una sede no designada para Sandbox muestra el motivo y no deja pagar", () => {
  const vista = render({ opcion: opcion({ disponible: false, monto_en_centavos: null,
    motivo_no_disponible: "Los pagos de prueba solo están habilitados para la sede de demostración (Fit Lab Belén)." }) });
  assert.match(vista, /Los pagos de prueba solo están habilitados para la sede de demostración \(Fit Lab Belén\)\./);
  assert.match(vista, /<button[^>]* disabled=""[^>]*>Renovar<\/button>/);
  assert.match(renderToStaticMarkup(React.createElement(AvisoPagoPrueba, { id: "x" })), /Sin cobro real/);
});

test("estado y mensajes del último pago según la consulta a Wompi", () => {
  assert.equal(estadoUltimoPago(ultimoPendiente).etiqueta, "Sin confirmar");
  assert.equal(estadoUltimoPago({ ...ultimoPendiente, transaccion_registrada: true }).etiqueta, "En proceso en Wompi");
  assert.deepEqual(["APROBADO", "RECHAZADO", "ERROR", "ANULADO"].map((estado) => estadoUltimoPago({ ...ultimoPendiente, estado }).etiqueta),
    ["Aprobado", "Rechazado", "Con error", "Anulado"]);
  const pago = (extra) => ({ estado: "PENDIENTE", transaccion_registrada: false, suscripcion: { vigente_hasta: "2027-01-29T18:49:30.939Z" }, ...extra });
  const m = (r) => mensajeConsulta(r, "Power Laureles");
  assert.match(m({ pago: pago({ estado: "APROBADO" }), conciliacion: "aplicado" }).texto, /^Pago aprobado: Power Laureles está vigente hasta el 29 de enero de 2027 a las 1:49\sp\.\sm\.$/);
  assert.match(m({ pago: pago({ estado: "RECHAZADO", transaccion_registrada: true }), conciliacion: "aplicado" }).texto, /rechazado\. La vigencia no cambió/);
  for (const puede_reintentar of [true, false]) {
    assert.equal(m({ pago: pago(), conciliacion: "sin_cambios", puede_reintentar }).texto,
      "Wompi aún no registra una transacción para este intento. Si completaste el pago, consulta de nuevo antes de pagar otra vez.");
  }
  assert.match(m({ pago: pago({ transaccion_registrada: true }), conciliacion: "sin_cambios" }).texto, /todavía no confirma/);
  assert.match(m({ pago: pago(), conciliacion: "en_espera" }).texto, /hace unos segundos/);
});

test("una consulta fallida muestra el error aparte y conserva el estado anterior; la transacción posterior lo actualiza", () => {
  const ref = ultimoPendiente.referencia;
  const pago = (extra) => ({ referencia: ref, estado: "PENDIENTE", transaccion_registrada: false, suscripcion: { vigente_hasta: "2027-01-29T18:49:30.939Z" }, ...extra });
  const renderUltimo = (consulta, ultimo = ultimoPendiente) =>
    renderToStaticMarkup(React.createElement(UltimoPago, { ultimo, consulta, bloqueado: false, onConsultar() {}, nombre: "Power Laureles" }));

  let consulta = consultaRespondida(ref, { pago: pago(), conciliacion: "sin_cambios", puede_reintentar: true }, "Power Laureles");
  assert.match(renderUltimo(consulta), /role="status"[^>]*>Wompi aún no registra una transacción para este intento/);
  const previa = consulta;
  consulta = iniciarConsulta(consulta, ref);
  assert.equal(consulta.aviso, previa.aviso, "mientras consulta se mantiene el último aviso");
  assert.match(renderUltimo(consulta), /Wompi aún no registra[\s\S]*Consultando\.\.\.<\/button>/);
  consulta = consultaFallida(consulta, ref, new Error("No se pudo consultar el pago con Wompi. Inténtalo más tarde."));
  const conError = renderUltimo(consulta);
  assert.match(conError, /role="status"[^>]*>Wompi aún no registra una transacción/);
  assert.match(conError, /role="alert"[^>]*>No se pudo consultar el pago con Wompi\. Inténtalo más tarde\.</);
  assert.match(conError, />Sin confirmar</, "el estado guardado no cambia");
  consulta = consultaRespondida(ref, { pago: pago({ estado: "APROBADO", transaccion_registrada: true, suscripcion: { vigente_hasta: "2027-02-28T18:49:30.939Z" } }), conciliacion: "aplicado" }, "Power Laureles");
  const aprobado = renderUltimo(consulta, { ...ultimoPendiente, estado: "APROBADO", transaccion_registrada: true });
  assert.match(aprobado, /role="status"[^>]*>Pago aprobado: Power Laureles está vigente hasta el 28 de febrero de 2027/);
  assert.doesNotMatch(aprobado, /role="alert"/);
  assert.equal(iniciarConsulta(consulta, "jjgym-otro").aviso, null, "otro intento no hereda el aviso");
});
