import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const datos = new Map();
globalThis.sessionStorage = {
  getItem: (clave) => datos.get(clave) ?? null,
  setItem: (clave, valor) => datos.set(clave, String(valor)),
  removeItem: (clave) => datos.delete(clave),
};
const { esCodigoInvitacion, guardarInvitacionOAuth, tomarInvitacionOAuth } = await import("./InvitacionContext.jsx");
const codigo = "AbCdEfGhIjKlMnOpQrStUvWxYz012-_9";

beforeEach(() => datos.clear());

test("conserva el código de la invitación durante la redirección de Google y lo consume una sola vez", () => {
  assert.equal(esCodigoInvitacion(codigo), true);
  guardarInvitacionOAuth(codigo);
  assert.equal(tomarInvitacionOAuth(), codigo);
  assert.equal(tomarInvitacionOAuth(), null);
});

test("no guarda ni devuelve valores que no tienen el formato de un código", () => {
  for (const valor of ["", "corto", `${codigo}x`, "../../dashboard?x=1&y=2_abcdefghijk", null]) {
    guardarInvitacionOAuth(valor);
    assert.equal(tomarInvitacionOAuth(), null);
  }
  datos.set("jjgym:oauth:invitacion", "<script>alert(1)</script>");
  assert.equal(tomarInvitacionOAuth(), null);
  assert.equal(datos.size, 0);
});

test("guardar un valor inválido elimina un código anterior", () => {
  guardarInvitacionOAuth(codigo);
  guardarInvitacionOAuth("otro");
  assert.equal(tomarInvitacionOAuth(), null);
});
