import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createInvitacionClienteService } from "../src/service/invitacionCliente.service.js";

const operacionesAdministrativas = {
  async canjear(): Promise<never> { assert.fail("Canje inesperado"); },
  async listarParaAdmin(): Promise<null> { return null; },
  async revocarParaAdmin(): Promise<"sin_permiso"> { return "sin_permiso"; },
};

test("crea con hash y permite consultar varias veces sin consumir", async () => {
  const registros = new Map<string, { gymSlug: string; venceEn: Date }>();
  const service = createInvitacionClienteService({
    ...operacionesAdministrativas,
    async crearParaAdmin({ creadoPor, gymSlug, codigoHash, venceEn }) {
      assert.equal(creadoPor, "admin");
      registros.set(codigoHash, { gymSlug, venceEn });
      return { id: "invitacion", gymSlug, venceEn };
    },
    async buscarPorCodigoHash(hash) {
      const registro = registros.get(hash);
      return registro ? { ...registro, revocadoEn: null, canjeadoEn: null } : null;
    },
  });

  const antes = Date.now();
  const primera = await service.crear("admin", "jj-poblado");
  const segunda = await service.crear("admin", "jj-poblado");
  assert.match(primera.codigo, /^[A-Za-z0-9_-]{32}$/);
  assert.notEqual(primera.codigo, segunda.codigo);
  assert.ok(primera.venceEn.getTime() >= antes + 86_400_000);
  assert.ok(registros.has(createHash("sha256").update(primera.codigo).digest("hex")));
  assert.equal(registros.has(primera.codigo), false);
  assert.equal((await service.consultar(primera.codigo))?.sede.slug, "jj-poblado");
  assert.deepEqual(await service.consultar(primera.codigo), await service.consultar(primera.codigo));
  for (const registro of registros.values()) registro.venceEn = new Date(0);
  await assert.rejects(service.consultar(primera.codigo), { statusCode: 404, message: /venció/ });
});

test("rechaza la creación denegada y evita consultar códigos mal formados", async () => {
  let intentos = 0;
  const service = createInvitacionClienteService({
    ...operacionesAdministrativas,
    async crearParaAdmin() {
      intentos++;
      return null;
    },
    async buscarPorCodigoHash() {
      assert.fail("Un código mal formado no debería llegar al repositorio");
    },
  });
  await assert.rejects(service.crear("admin", "sede-inexistente"), { statusCode: 404 });
  assert.equal(intentos, 0);
  await assert.rejects(service.crear("admin", "jj-poblado"), { statusCode: 403 });
  assert.equal(intentos, 1);
  await assert.rejects(service.consultar("invalido"), { statusCode: 404, message: /no es válido/ });
});
