import assert from "node:assert/strict";
import { test } from "node:test";
import { pestanasAdmin, restaurarPestana } from "./adminTabs.js";

const ids = (roles) => pestanasAdmin(roles).map(({ id }) => id);

test("las imágenes del catálogo global solo están disponibles para super_admin", () => {
  assert.ok(!ids({ esAdmin: true, esSuperAdmin: false }).includes("imagenes"));
  assert.ok(ids({ esAdmin: false, esSuperAdmin: true }).includes("imagenes"));
});

test("un admin que pide la pestaña de imágenes vuelve a la inicial", () => {
  assert.equal(restaurarPestana("imagenes", { esAdmin: true, esSuperAdmin: false }), "clientes");
  assert.equal(restaurarPestana("imagenes", { esAdmin: false, esSuperAdmin: true }), "imagenes");
});
