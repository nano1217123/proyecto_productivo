import assert from "node:assert/strict";
import { test } from "node:test";
import { pestanasAdmin, restaurarPestana } from "./adminTabs.js";

const ids = (roles) => pestanasAdmin(roles).map(({ id }) => id);

test("las imágenes del catálogo global están disponibles para admin y super_admin", () => {
  assert.ok(ids({ esAdmin: true, esSuperAdmin: false }).includes("imagenes"));
  assert.ok(ids({ esAdmin: false, esSuperAdmin: true }).includes("imagenes"));
  assert.ok(!ids({ esAdmin: false, esSuperAdmin: false }).includes("imagenes"));
});

test("el acceso directo a la pestaña de imágenes se conserva para admin y super_admin", () => {
  assert.equal(restaurarPestana("imagenes", { esAdmin: true, esSuperAdmin: false }), "imagenes");
  assert.equal(restaurarPestana("imagenes", { esAdmin: false, esSuperAdmin: true }), "imagenes");
  assert.equal(restaurarPestana("imagenes", { esAdmin: false, esSuperAdmin: false }), "clientes");
});
