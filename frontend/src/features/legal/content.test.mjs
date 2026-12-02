import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import {
  ACTUALIZADO, DOCUMENTOS, ENLACES_LEGALES, RESPONSABLE,
  camposPendientes, completarTexto, formatearFecha,
} from "./content.mjs";

const app = new URL("../../app/", import.meta.url);
const textos = (documento) => documento.secciones.flatMap(({ titulo, parrafos = [], lista = [], cierre }) =>
  [titulo, ...parrafos, ...lista, ...(cierre ? [cierre] : [])]);

test("cada enlace legal tiene su página y su documento", () => {
  assert.deepEqual(ENLACES_LEGALES.map(([href]) => href), ["/terminos", "/privacidad"]);
  for (const [href] of ENLACES_LEGALES) {
    const slug = href.slice(1);
    assert.equal(DOCUMENTOS[slug].slug, slug);
    assert.ok(existsSync(new URL(`${slug}/page.jsx`, app)), `falta src/app/${slug}/page.jsx`);
  }
});

test("las secciones tienen id único, título numerado en orden y contenido", () => {
  for (const documento of Object.values(DOCUMENTOS)) {
    const ids = documento.secciones.map(({ id }) => id);
    assert.equal(new Set(ids).size, ids.length, documento.slug);
    documento.secciones.forEach(({ id, titulo, parrafos = [], lista = [] }, indice) => {
      assert.match(id, /^[a-z-]+$/, id);
      assert.ok(titulo.startsWith(`${indice + 1}. `), titulo);
      assert.ok(parrafos.length + lista.length > 0, `${documento.slug}#${id} está vacía`);
    });
  }
});

test("solo se usan marcadores conocidos y siempre se reemplazan", () => {
  const completo = { nombre: "Ejemplo S.A.S.", identificacion: "NIT 900.000.000-0", domicilio: "Medellín, Colombia", correo: "datos@ejemplo.co" };
  for (const documento of Object.values(DOCUMENTOS)) {
    for (const texto of textos(documento)) {
      assert.doesNotMatch(completarTexto(texto, completo), /[{}]|Por completar/, texto);
    }
  }
});

test("los datos faltantes del responsable se marcan en vez de inventarse", () => {
  assert.equal(completarTexto("Escribe a {correo}.", { ...RESPONSABLE, correo: null }), "Escribe a [Por completar: correo de contacto].");
  assert.deepEqual(camposPendientes({ nombre: "X", identificacion: "Y", domicilio: "Z", correo: "c@x.co" }), []);
  assert.deepEqual(camposPendientes({ nombre: null, identificacion: "Y", domicilio: "Z", correo: null }),
    ["razón social o nombre del responsable", "correo de contacto"]);
});

test("la política cubre lo que exige la Ley 1581 y nombra a los proveedores reales", () => {
  const ids = DOCUMENTOS.privacidad.secciones.map(({ id }) => id);
  for (const id of ["responsable", "datos", "sensibles", "finalidades", "compartir", "transferencia", "derechos", "procedimiento", "vigencia"]) {
    assert.ok(ids.includes(id), `falta la sección ${id}`);
  }
  const texto = textos(DOCUMENTOS.privacidad).join(" ");
  for (const proveedor of ["Wompi", "Google", "Neon", "Resend", "Cloudinary", "Vercel", "Render"]) {
    assert.ok(texto.includes(proveedor), proveedor);
  }
});

test("la fecha de actualización es válida y se muestra en español", () => {
  assert.match(ACTUALIZADO, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(formatearFecha("2026-12-01"), "1 de diciembre de 2026");
});
