import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

globalThis.React = React;
const modulo = await import("./SuperReports.jsx");
const SuperReports = modulo.default.default ?? modulo.default;
const catalog = {
  sedes: [{ slug: "jj-poblado", nombre: "JJ GYM El Poblado" }, { slug: "power-laureles", nombre: "Power Laureles" }],
  cargando: false, error: "", reintentar() {},
};
const render = (query) => renderToStaticMarkup(React.createElement(SuperReports, { catalog, params: new URLSearchParams(query) }));

test("Reportes del super_admin muestra pagos y vigencias en Membresías, sin acciones de pago", () => {
  for (const query of ["", "categoria=membresias", "categoria=membresias&gym=power-laureles"]) {
    const vista = render(query);
    assert.match(vista, /Pagos y vigencias de las sedes/, query);
    assert.match(vista, /Solo lectura\. Los administradores pagan y consultan sus sedes desde Inicio → Suscripción/);
    assert.match(vista, /Vigencias por sede[\s\S]*Registro de pagos[\s\S]*Exportar registro CSV[\s\S]*Exportar registro PDF/);
    assert.ok(vista.indexOf("Generar reporte") < vista.indexOf("Pagos y vigencias de las sedes"), "va debajo del generador de reportes");
    assert.doesNotMatch(vista, /Pagar con Wompi|Consultar último pago|Renovar|Simular/);
  }
  assert.doesNotMatch(render("categoria=resenas"), /Pagos y vigencias/, "no aparece en Reseñas");
});
