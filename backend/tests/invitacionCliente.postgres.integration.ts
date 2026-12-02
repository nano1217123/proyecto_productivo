import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createConnection } from "node:net";
import { after, test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { crearSesiones } from "./helpers/sesionPrueba.js";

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
  RESEND_API_KEY: "", RECAPTCHA_SECRET_KEY: "",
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
const acceso = crearSesiones(prisma, signAccessToken);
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

async function crearCuenta(tipoUsuario: string, opciones: {
  administra?: string;
  miembro?: string;
  verificado?: boolean;
} = {}) {
  const idusuario = randomUUID();
  const correo = `${idusuario}@example.test`;
  await prisma.usuario.create({ data: {
    idusuario, correo, tipoUsuario, nombres: "QA", apellidos: "Local",
    emailVerified: opciones.verificado ?? false,
    adminSedes: opciones.administra ? { create: { gymSlug: opciones.administra } } : undefined,
    miembroSede: opciones.miembro ? { create: { gymSlug: opciones.miembro } } : undefined,
  } });
  const cookie = `access_token=${await acceso(idusuario, correo)}`;
  return { idusuario, cookie };
}

async function cuenta(tipoUsuario: string, gymSlug?: string) {
  return (await crearCuenta(tipoUsuario, { administra: gymSlug })).cookie;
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

  for (const [codigo, mensaje] of [
    [vencida.codigo, /venció/], [revocada.codigo, /revocada/], [usada.codigo, /usada/],
    ["inválido", /no es válido/], [{}, /no es válido/], ["A".repeat(32), /no es válido/],
  ] as const) {
    const respuesta = await consultar(codigo);
    assert.equal(respuesta.status, 404);
    assert.match((await respuesta.json()).message, mensaje);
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

async function prepararCanje() {
  const { cookie } = await crearCuenta("admin", { administra: "jj-poblado", verificado: true });
  return async () => {
    const respuesta = await request("/sedes/jj-poblado/invitaciones", "POST", cookie);
    assert.equal(respuesta.status, 201);
    const { invitacion } = await respuesta.json();
    return invitacion as { id: string; codigo: string };
  };
}

function canjear(codigo: string, cookie?: string) {
  return request("/invitaciones/canje", "POST", cookie, {
    codigo, gymSlug: "power-laureles", usuarioId: randomUUID(), rol: "admin",
  });
}

test("registra y verifica una cuenta particular antes de vincularla por invitación", async (t) => {
  const invitar = await prepararCanje();
  const { id, codigo } = await invitar();
  const email = `qa-${randomUUID()}@example.com`;
  const correoLocal = t.mock.method(console, "log", () => {});
  const registro = await request("/auth/register", "POST", undefined, {
    nombres: "Cliente", apellidos: "Nuevo", email, password: "PruebaLocal-8492",
  });
  correoLocal.mock.restore();
  assert.equal(registro.status, 201);
  const { userId } = await registro.json();
  const pendiente = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: userId } });
  assert.equal(pendiente.tipoUsuario, "usuario_particular");
  assert.equal(pendiente.emailVerified, false);
  assert.equal(await prisma.miembroSede.count({ where: { usuarioId: userId } }), 0);

  const prefijo = `[DEV] Código de verificación para ${email}: `;
  const envio = correoLocal.mock.calls.map(({ arguments: args }) => args[0])
    .find((mensaje) => typeof mensaje === "string" && mensaje.startsWith(prefijo));
  assert.ok(typeof envio === "string", "El registro debe emitir un OTP local");
  const verificacion = await request("/auth/verify-email", "POST", undefined, {
    email, code: envio.slice(prefijo.length),
  });
  assert.equal(verificacion.status, 200);
  const cookie = verificacion.headers.getSetCookie().find((valor) => valor.startsWith("access_token="));
  assert.ok(cookie);
  assert.equal((await prisma.invitacionCliente.findUniqueOrThrow({ where: { id } })).canjeadoEn, null);

  const respuesta = await canjear(codigo, cookie.split(";")[0]);
  assert.equal(respuesta.status, 200);
  const cliente = await prisma.usuario.findUniqueOrThrow({
    where: { idusuario: userId }, include: { miembroSede: true },
  });
  assert.equal(cliente.emailVerified, true);
  assert.equal(cliente.tipoUsuario, "cliente");
  assert.equal(cliente.miembroSede?.gymSlug, "jj-poblado");
});

test("conserva la vinculación manual y la asignación de administradores", async () => {
  const admin = await crearCuenta("admin", { administra: "jj-poblado", verificado: true });
  const cliente = await crearCuenta("usuario_particular", { verificado: true });
  const vinculacion = await request("/sedes/jj-poblado/clientes", "POST", admin.cookie, {
    usuarioId: cliente.idusuario, correo: `${cliente.idusuario}@example.test`,
  });
  assert.equal(vinculacion.status, 201);
  const vinculado = await prisma.usuario.findUniqueOrThrow({
    where: { idusuario: cliente.idusuario }, include: { miembroSede: true },
  });
  assert.equal(vinculado.tipoUsuario, "cliente");
  assert.equal(vinculado.miembroSede?.gymSlug, "jj-poblado");

  const superAdmin = await crearCuenta("super_admin", { verificado: true });
  const candidato = await crearCuenta("usuario_particular", { verificado: true });
  const asignacion = await request("/auth/create-admin", "POST", superAdmin.cookie, {
    usuarioId: candidato.idusuario, correo: `${candidato.idusuario}@example.test`, gymSlugs: ["jj-poblado"],
  });
  assert.equal(asignacion.status, 200);
  const asignado = await prisma.usuario.findUniqueOrThrow({
    where: { idusuario: candidato.idusuario }, include: { adminSedes: true },
  });
  assert.equal(asignado.tipoUsuario, "admin");
  assert.deepEqual(asignado.adminSedes.map(({ gymSlug }) => gymSlug), ["jj-poblado"]);
});

test("canjea para la cuenta autenticada, conserva sus datos y permite repetir el canje", async () => {
  const invitar = await prepararCanje();
  const { id, codigo } = await invitar();
  const { idusuario, cookie } = await crearCuenta("usuario_particular", { verificado: true });
  const rutina = await prisma.rutina.create({
    data: { id: randomUUID(), usuarioId: idusuario, nombre: "Rutina anterior" },
  });
  const entrenamiento = await prisma.entrenamiento.create({
    data: { id: randomUUID(), usuarioId: idusuario, notas: "Historial", sesion: { completada: true } },
  });
  const progreso = await prisma.metricaDiaria.create({
    data: { usuarioId: idusuario, pesoActualKg: 70, vasosAgua: 3 },
  });

  assert.equal((await canjear(codigo)).status, 401);
  const respuesta = await canjear(codigo, cookie);
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get("cache-control"), "no-store");
  assert.equal(respuesta.headers.get("set-cookie"), null);
  assert.deepEqual(await respuesta.json(), { canje: { estado: "canjeada", gymSlug: "jj-poblado" } });
  const perfil = await request("/perfil", "GET", cookie);
  assert.equal(perfil.status, 200);
  assert.equal((await perfil.json()).profile.tipo_usuario, "cliente");
  assert.equal((await prisma.miembroSede.findUniqueOrThrow({ where: { usuarioId: idusuario } })).gymSlug, "jj-poblado");
  assert.deepEqual(await prisma.rutina.findUnique({ where: { id: rutina.id } }), rutina);
  assert.deepEqual(await prisma.entrenamiento.findUnique({ where: { id: entrenamiento.id } }), entrenamiento);
  assert.deepEqual(await prisma.metricaDiaria.findUnique({ where: { id: progreso.id } }), progreso);
  const usada = await prisma.invitacionCliente.findUniqueOrThrow({ where: { id } });
  assert.equal(usada.canjeadoPor, idusuario);
  assert.ok(usada.canjeadoEn);

  const repetida = await canjear(codigo, cookie);
  assert.equal(repetida.status, 200);
  assert.deepEqual(await repetida.json(), { canje: { estado: "ya_canjeada", gymSlug: "jj-poblado" } });
  assert.equal(await prisma.miembroSede.count({ where: { usuarioId: idusuario } }), 1);
  assert.equal(await prisma.auditoriaRol.count({ where: { usuarioId: idusuario, motivo: "canje_invitacion" } }), 1);

  const distinta = await invitar();
  const mismaSede = await canjear(distinta.codigo, cookie);
  assert.equal(mismaSede.status, 409);
  assert.match((await mismaSede.json()).message, /esta sede/);
  assert.equal((await prisma.invitacionCliente.findUniqueOrThrow({ where: { id: distinta.id } })).canjeadoEn, null);
});

test("rechaza cuentas no elegibles e invitaciones vencidas o revocadas", async () => {
  const invitar = await prepararCanje();
  const { id, codigo } = await invitar();
  const sinVerificar = await crearCuenta("usuario_particular");
  const admin = await crearCuenta("admin", { verificado: true });
  const superAdmin = await crearCuenta("super_admin", { verificado: true });
  for (const { cookie } of [sinVerificar, admin, superAdmin]) {
    assert.equal((await canjear(codigo, cookie)).status, 403);
  }
  const otraSede = await crearCuenta("cliente", { verificado: true, miembro: "power-laureles" });
  const respuesta = await canjear(codigo, otraSede.cookie);
  assert.equal(respuesta.status, 409);
  assert.match((await respuesta.json()).message, /otra sede/);
  assert.equal((await prisma.invitacionCliente.findUniqueOrThrow({ where: { id } })).canjeadoEn, null);

  const elegible = await crearCuenta("usuario_particular", { verificado: true });
  const revocada = await invitar();
  await prisma.invitacionCliente.update({ where: { id }, data: { venceEn: new Date(0) } });
  await prisma.invitacionCliente.update({ where: { id: revocada.id }, data: { revocadoEn: new Date() } });
  for (const invalido of [codigo, revocada.codigo, "inválido"]) {
    assert.equal((await canjear(invalido, elegible.cookie)).status, 404);
  }
  assert.equal(await prisma.miembroSede.count({ where: { usuarioId: elegible.idusuario } }), 0);
});

test("solo una cuenta canjea un código bajo concurrencia", async () => {
  const invitar = await prepararCanje();
  const { id, codigo } = await invitar();
  const cuentas = await Promise.all([
    crearCuenta("usuario_particular", { verificado: true }),
    crearCuenta("usuario_particular", { verificado: true }),
  ]);
  const respuestas = await Promise.all(cuentas.map(({ cookie }) => canjear(codigo, cookie)));
  assert.deepEqual(respuestas.map(({ status }) => status).sort(), [200, 404]);
  const ganador = cuentas[respuestas.findIndex(({ status }) => status === 200)];
  const perdedor = cuentas.find(({ idusuario }) => idusuario !== ganador.idusuario)!;
  assert.equal((await prisma.invitacionCliente.findUniqueOrThrow({ where: { id } })).canjeadoPor, ganador.idusuario);
  assert.equal(await prisma.miembroSede.count({ where: { usuarioId: { in: cuentas.map(({ idusuario }) => idusuario) } } }), 1);
  assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { idusuario: perdedor.idusuario } })).tipoUsuario, "usuario_particular");
});

test("revierte el consumo, el rol y el vínculo si falla la auditoría", async () => {
  const invitar = await prepararCanje();
  const { id, codigo } = await invitar();
  const { idusuario, cookie } = await crearCuenta("usuario_particular", { verificado: true });

  // Fuerza un fallo en la última escritura únicamente en la base desechable.
  await prisma.$executeRaw`
    ALTER TABLE auditoria_roles ADD CONSTRAINT qa_fallo_auditoria_canje
    CHECK (motivo IS DISTINCT FROM 'canje_invitacion') NOT VALID
  `;
  try {
    const respuesta = await canjear(codigo, cookie);
    assert.equal(respuesta.status, 500);
    assert.deepEqual(await respuesta.json(), { message: "No se pudo procesar el canje." });
    const invitacion = await prisma.invitacionCliente.findUniqueOrThrow({ where: { id } });
    assert.equal(invitacion.canjeadoEn, null);
    assert.equal(invitacion.canjeadoPor, null);
    const cuenta = await prisma.usuario.findUniqueOrThrow({ where: { idusuario } });
    assert.equal(cuenta.tipoUsuario, "usuario_particular");
    assert.equal(await prisma.miembroSede.count({ where: { usuarioId: idusuario } }), 0);
    assert.equal(await prisma.auditoriaRol.count({ where: { usuarioId: idusuario } }), 0);
  } finally {
    await prisma.$executeRaw`ALTER TABLE auditoria_roles DROP CONSTRAINT qa_fallo_auditoria_canje`;
  }
  const reintento = await canjear(codigo, cookie);
  assert.equal(reintento.status, 200);
  assert.deepEqual(await reintento.json(), { canje: { estado: "canjeada", gymSlug: "jj-poblado" } });
});

test("actividad de la sede: vinculaciones históricas e invitaciones de los últimos 30 días", async () => {
  // fit-belen no se usa en el resto de este archivo: los conteos son exactos.
  const ruta = "/sedes/fit-belen/actividad";
  const admin = await crearCuenta("admin", { administra: "fit-belen", verificado: true });
  const consultar = async (cookie = admin.cookie) => {
    const respuesta = await request(ruta, "GET", cookie);
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get("cache-control"), "no-store");
    return (await respuesta.json()).actividad;
  };

  // Acceso: sin sesión, admin de otra sede, cliente y particular.
  assert.equal((await request(ruta, "GET")).status, 401);
  for (const cookie of [
    await cuenta("admin", "power-laureles"),
    (await crearCuenta("cliente", { miembro: "fit-belen", verificado: true })).cookie,
    await cuenta("usuario_particular"),
  ]) {
    assert.equal((await request(ruta, "GET", cookie)).status, 403);
  }
  assert.equal((await request("/sedes/no-existe/actividad", "GET", admin.cookie)).status, 404);

  // Sin actividad.
  const vacia = await consultar();
  assert.equal(vacia.total_vinculaciones, 0);
  assert.deepEqual(vacia.invitaciones, { creadas: 0, canjeadas: 0 });
  assert.equal(vacia.zona_horaria, "America/Bogota");
  assert.ok(vacia.semanas.length >= 5 && vacia.semanas.every(({ vinculaciones }: { vinculaciones: number }) => vinculaciones === 0));

  // Una vinculación por el panel y otra por invitación.
  const manual = await crearCuenta("usuario_particular", { verificado: true });
  const vinculacion = await request("/sedes/fit-belen/clientes", "POST", admin.cookie, {
    usuarioId: manual.idusuario, correo: `${manual.idusuario}@example.test`,
  });
  assert.equal(vinculacion.status, 201);
  const invitar = async () => {
    const respuesta = await request("/sedes/fit-belen/invitaciones", "POST", admin.cookie);
    assert.equal(respuesta.status, 201);
    return (await respuesta.json()).invitacion as { id: string; codigo: string };
  };
  const canjeada = await invitar();
  await invitar();
  const antigua = await invitar();
  const invitado = await crearCuenta("usuario_particular", { verificado: true });
  assert.equal((await canjear(canjeada.codigo, invitado.cookie)).status, 200);

  // Fuera del período o de la sede: no cuentan.
  const hace40Dias = new Date(Date.now() - 40 * 86_400_000);
  await prisma.invitacionCliente.update({ where: { id: antigua.id }, data: { creadoEn: hace40Dias } });
  await prisma.auditoriaRol.create({ data: {
    usuarioId: manual.idusuario, accion: "vincular_cliente", rolAnterior: "usuario_particular", rolNuevo: "cliente",
    gymSlugs: ["fit-belen"], origen: "api", creadoEn: hace40Dias,
  } });
  const otraSede = await crearCuenta("usuario_particular", { verificado: true });
  const adminOtra = await crearCuenta("admin", { administra: "power-laureles", verificado: true });
  assert.equal((await request("/sedes/power-laureles/clientes", "POST", adminOtra.cookie, {
    usuarioId: otraSede.idusuario, correo: `${otraSede.idusuario}@example.test`,
  })).status, 201);

  // Una baja posterior no cambia el conteo histórico.
  assert.equal((await request(`/sedes/fit-belen/clientes/${manual.idusuario}`, "DELETE", admin.cookie)).status, 200);
  assert.equal(await prisma.miembroSede.count({ where: { gymSlug: "fit-belen" } }), 2);

  const actividad = await consultar();
  assert.equal(actividad.total_vinculaciones, 2);
  assert.equal(actividad.semanas.reduce((total: number, { vinculaciones }: { vinculaciones: number }) => total + vinculaciones, 0), 2);
  assert.deepEqual(actividad.invitaciones, { creadas: 2, canjeadas: 1 });
  // El super_admin también puede consultarla.
  assert.equal((await consultar((await crearCuenta("super_admin", { verificado: true })).cookie)).total_vinculaciones, 2);
});
