import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createConnection } from "node:net";
import { after, test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";

const database = new URL(process.env.JJGYM_INVITACIONES_TEST_DATABASE ?? "");
assert.equal(database.protocol, "postgresql:");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/jjgym_invitaciones_test");
assert.ok(database.port);

Object.assign(process.env, {
  DATABASE_URL: database.href, DIRECT_URL: database.href, JWT_SECRET: randomUUID(),
  NODE_ENV: "test", TRUST_PROXY: "false", FRONTEND_URL: "http://127.0.0.1:3000",
  GOOGLE_CLIENT_ID: "test", GOOGLE_CLIENT_SECRET: "test", GOOGLE_REDIRECT_URI: "http://127.0.0.1/test",
  CLOUDINARY_CLOUD_NAME: "test", CLOUDINARY_API_KEY: "test", CLOUDINARY_API_SECRET: "test",
});

// Mismo transporte TCP local que usan las pruebas de sesión del proyecto.
class LocalDatabaseSocket extends EventTarget {
  private socket = createConnection(Number(database.port), database.hostname);
  constructor() {
    super();
    this.socket.on("connect", () => this.dispatchEvent(new Event("open")));
    this.socket.on("data", (data) => this.dispatchEvent(new MessageEvent("message", { data })));
    this.socket.on("error", () => this.dispatchEvent(new Event("error")));
    this.socket.on("close", () => this.dispatchEvent(new Event("close")));
  }
  send(data: Uint8Array) { this.socket.write(data); }
  close() { this.socket.end(); }
}
neonConfig.webSocketConstructor = LocalDatabaseSocket as unknown as typeof WebSocket;
neonConfig.pipelineConnect = false;
neonConfig.wsProxy = (host, port) => `${host}:${port}`;

const { prisma } = await import("../src/lib/prisma.js");
const { signAccessToken } = await import("../src/lib/tokens.js");
const { default: app } = await import("../src/app.js");
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address === "object");
const base = `http://127.0.0.1:${address.port}/api`;
after(async () => {
  server.close();
  await prisma.$disconnect();
});

async function cuenta(tipoUsuario: string, gymSlug?: string) {
  const idusuario = randomUUID();
  const correo = `${idusuario}@example.test`;
  await prisma.usuario.create({ data: {
    idusuario, correo, tipoUsuario, nombres: "QA", apellidos: "Local",
    adminSedes: gymSlug ? { create: { gymSlug } } : undefined,
  } });
  return `access_token=${signAccessToken({ sub: idusuario, email: correo })}`;
}

function request(path: string, method: string, cookie?: string, body?: unknown) {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  if (body !== undefined) headers.set("content-type", "application/json");
  return fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

test("gestiona invitaciones por sede y consulta códigos sin consumirlos", async () => {
  const sede = "/sedes/jj-poblado/invitaciones";
  const admin = await cuenta("admin", "jj-poblado");
  const otro = await cuenta("admin", "power-laureles");
  const particular = await cuenta("usuario_particular", "jj-poblado");
  const consultar = (codigo: unknown) => request("/invitaciones/consulta", "POST", undefined, { codigo });
  async function crear(cookie = admin) {
    const respuesta = await request(sede, "POST", cookie, { gymSlug: "power-laureles" });
    assert.equal(respuesta.status, 201);
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    const { invitacion } = await respuesta.json();
    assert.deepEqual(Object.keys(invitacion).sort(), ["codigo", "enlace", "gymSlug", "id", "venceEn"]);
    assert.equal(invitacion.gymSlug, "jj-poblado");
    const fragmento = new URL(invitacion.enlace).hash.slice(1);
    assert.ok(new URLSearchParams(fragmento).get("codigo") === invitacion.codigo);
    return invitacion;
  }

  assert.equal((await request(sede, "POST")).status, 401);
  for (const cookie of [otro, particular]) {
    assert.equal((await request(sede, "POST", cookie, { rol: "admin" })).status, 403);
    assert.equal((await request(sede, "GET", cookie)).status, 403);
  }

  const disponible = await crear();
  const revocada = await crear();
  const vencida = await crear();
  const usada = await crear();
  const registro = await prisma.invitacionCliente.findUniqueOrThrow({ where: { id: disponible.id } });
  assert.ok(registro.codigoHash === createHash("sha256").update(disponible.codigo).digest("hex"));
  assert.equal(new Date(disponible.venceEn).getTime() - registro.creadoEn.getTime() > 86_390_000, true);

  for (let intento = 0; intento < 2; intento++) {
    const respuesta = await consultar(disponible.codigo);
    assert.equal(respuesta.status, 200);
    const { invitacion } = await respuesta.json();
    assert.deepEqual(Object.keys(invitacion).sort(), ["sede", "venceEn"]);
    assert.equal(invitacion.sede.slug, "jj-poblado");
  }
  assert.equal((await prisma.invitacionCliente.findUniqueOrThrow({ where: { id: disponible.id } })).canjeadoEn, null);
  await prisma.invitacionCliente.update({ where: { id: vencida.id }, data: { venceEn: new Date(0) } });
  await prisma.invitacionCliente.update({ where: { id: usada.id }, data: { canjeadoEn: new Date() } });

  const revocar = (id: string, cookie = admin) => request(`${sede}/${id}`, "DELETE", cookie);
  for (const cookie of [otro, particular]) assert.equal((await revocar(revocada.id, cookie)).status, 403);
  assert.equal((await request(`/sedes/power-laureles/invitaciones/${revocada.id}`, "DELETE", otro)).status, 404);
  const revocaciones = await Promise.all([revocar(revocada.id), revocar(revocada.id)]);
  assert.deepEqual(revocaciones.map(({ status }) => status), [204, 204]);
  assert.equal((await revocar(vencida.id)).status, 409);
  assert.equal((await revocar(usada.id)).status, 409);

  for (const codigo of [vencida.codigo, revocada.codigo, usada.codigo, "inválido", {}, "A".repeat(32)]) {
    assert.equal((await consultar(codigo)).status, 404);
  }
  const listado = await request(sede, "GET", admin);
  assert.equal(listado.status, 200);
  const { invitaciones } = await listado.json();
  const estados = new Map(invitaciones.map((invitacion: { id: string; estado: string }) => {
    assert.deepEqual(Object.keys(invitacion).sort(),
      ["canjeadoEn", "creadoEn", "estado", "gymSlug", "id", "revocadoEn", "venceEn"]);
    return [invitacion.id, invitacion.estado];
  }));
  assert.equal(estados.get(disponible.id), "disponible");
  assert.equal(estados.get(revocada.id), "revocada");
  assert.equal(estados.get(vencida.id), "vencida");
  assert.equal(estados.get(usada.id), "usada");
  assert.deepEqual(await (await request("/sedes/power-laureles/invitaciones", "GET", otro)).json(), { invitaciones: [] });

  let status: number | undefined;
  for (let intento = 0; intento < 31 && status !== 429; intento++) {
    const respuesta = await consultar("inválido");
    status = respuesta.status;
    await respuesta.arrayBuffer();
  }
  assert.equal(status, 429);
});
