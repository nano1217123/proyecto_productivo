// «Mi perfil» de punta a punta: app Express real sobre un PostgreSQL desechable
// (npm run test:integration). Recorre las rutas HTTP con cookies de sesión.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createConnection, type AddressInfo } from "node:net";
import { after, before, mock, test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { crearSesiones } from "./helpers/sesionPrueba.js";

const database = new URL(process.env.JJGYM_CUENTA_TEST_DATABASE ?? "");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/jjgym_cuenta_test");
assert.ok(database.port);
Object.assign(process.env, {
  DATABASE_URL: database.href, DIRECT_URL: database.href, JWT_SECRET: randomUUID(),
  GOOGLE_CLIENT_ID: "test", GOOGLE_CLIENT_SECRET: "test", GOOGLE_REDIRECT_URI: "http://127.0.0.1/test",
  CLOUDINARY_CLOUD_NAME: "test", CLOUDINARY_API_KEY: "test", CLOUDINARY_API_SECRET: "test",
  NODE_ENV: "test", RESEND_API_KEY: "", RECAPTCHA_SECRET_KEY: "",
});

// Conecta el adaptador Neon directamente al Postgres local de pruebas.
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
const { hashPassword, comparePassword } = await import("../src/lib/hash.js");
const { signAccessToken, hashRefreshToken } = await import("../src/lib/tokens.js");
const { hashResetToken } = await import("../src/lib/resetToken.js");
const { passwordResetRepository } = await import("../src/repositories/passwordReset.repository.js");
const { cuentaRepository } = await import("../src/repositories/cuenta.repository.js");
const { oauthService, OAuthRechazo } = await import("../src/service/oauth.service.js");
const { default: jwt } = await import("jsonwebtoken");
const acceso = crearSesiones(prisma, signAccessToken);
const { default: app } = await import("../src/app.js");

// Sin RESEND_API_KEY y fuera de producción, el código se imprime en consola
// (igual que en el registro). Se captura aquí en lugar de enviarlo.
const registros: string[] = [];
const consola = console.log;
mock.method(console, "log", (...args: unknown[]) => { registros.push(args.map(String).join(" ")); });
const errores: string[] = [];
mock.method(console, "error", (...args: unknown[]) => { errores.push(args.map(String).join(" ")); });

let base = "";
const server = app.listen(0, "127.0.0.1");
before(async () => {
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  server.close();
  await prisma.$disconnect();
  mock.restoreAll();
  consola("errores registrados:", errores.length);
});

// Cliente HTTP mínimo con su propia «cookie jar» (una por navegador simulado).
function navegador(inicial: Record<string, string> = {}) {
  const cookies = new Map(Object.entries(inicial));
  async function pedir(metodo: string, ruta: string, body?: unknown) {
    const res = await fetch(base + ruta, {
      method: metodo,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(cookies.size ? { Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const linea of res.headers.getSetCookie()) {
      const [par] = linea.split(";");
      const [nombre, ...valor] = par.split("=");
      cookies.set(nombre, valor.join("="));
    }
    const texto = await res.text();
    return { status: res.status, texto, json: texto ? JSON.parse(texto) : null };
  }
  return { pedir, cookies };
}

async function crearUsuario(datos: { nombres: string; apellidos: string; contrasena?: string; provider?: string; sub?: string; tipoUsuario?: string }) {
  const idusuario = randomUUID();
  const correo = `${idusuario}@example.test`;
  await prisma.usuario.create({ data: {
    idusuario, correo, nombres: datos.nombres, apellidos: datos.apellidos,
    passwordHash: datos.contrasena ? await hashPassword(datos.contrasena) : null,
    emailVerified: true, provider: datos.provider ?? "email", providerId: datos.provider ? (datos.sub ?? "google-sub") : null,
    tipoUsuario: datos.tipoUsuario ?? "usuario_particular",
  } });
  return { idusuario, correo };
}

async function iniciarSesion(correo: string, contrasena: string) {
  const nav = navegador();
  const res = await nav.pedir("POST", "/api/auth/login", { email: correo, password: contrasena });
  return { nav, status: res.status };
}

const sinSecretos = (texto: string) => {
  assert.doesNotMatch(texto, /hash|\$2[aby]\$/i, "la respuesta no expone hashes");
  assert.doesNotMatch(texto, /"(password|contrasena)[A-Za-z]*"\s*:/i, "la respuesta no expone contraseñas");
};

test("sin sesión no se puede consultar ni modificar la cuenta", async () => {
  const anonimo = navegador();
  assert.equal((await anonimo.pedir("GET", "/api/perfil/cuenta")).status, 401);
  assert.equal((await anonimo.pedir("PATCH", "/api/perfil/cuenta", { nombres: "Ana", apellidos: "Ruiz" })).status, 401);
  assert.equal((await anonimo.pedir("PUT", "/api/perfil/contrasena", { contrasenaActual: "Actual1234", contrasenaNueva: "Nueva1234" })).status, 401);
});

test("consulta y edición de nombres: persisten, actualizan el perfil y solo tocan la cuenta propia", async () => {
  const ana = await crearUsuario({ nombres: "Ana", apellidos: "Ruiz", contrasena: "Actual1234", tipoUsuario: "cliente" });
  const beto = await crearUsuario({ nombres: "Beto", apellidos: "Paz", contrasena: "Beto12345" });
  const betoAntes = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: beto.idusuario } });
  const { nav, status } = await iniciarSesion(ana.correo, "Actual1234");
  assert.equal(status, 200);

  const consulta = await nav.pedir("GET", "/api/perfil/cuenta");
  assert.equal(consulta.status, 200);
  assert.deepEqual(consulta.json.cuenta, { nombres: "Ana", apellidos: "Ruiz", correo: ana.correo, proveedor: "email", tieneContrasena: true });
  sinSecretos(consulta.texto);

  const edicion = await nav.pedir("PATCH", "/api/perfil/cuenta", { nombres: "  Ana   María ", apellidos: "Ruiz Gómez" });
  assert.equal(edicion.status, 200);
  assert.equal(edicion.json.cuenta.nombres, "Ana María");
  sinSecretos(edicion.texto);
  // El menú se alimenta de GET /api/perfil: ya refleja el nombre nuevo.
  const perfil = await nav.pedir("GET", "/api/perfil");
  assert.equal(perfil.json.profile.nombres, "Ana María");
  assert.equal(perfil.json.profile.apellidos, "Ruiz Gómez");

  // No se puede colar otro campo ni el id de otra cuenta.
  for (const extra of [{ tipoUsuario: "super_admin" }, { idusuario: beto.idusuario }, { correo: beto.correo }]) {
    const intento = await nav.pedir("PATCH", "/api/perfil/cuenta", { nombres: "X Y", apellidos: "Z W", ...extra });
    assert.equal(intento.status, 400, JSON.stringify(extra));
  }
  assert.equal((await nav.pedir("PATCH", "/api/perfil/cuenta", { nombres: "A", apellidos: "Ruiz" })).status, 400);

  const anaDespues = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: ana.idusuario } });
  assert.deepEqual([anaDespues.nombres, anaDespues.apellidos, anaDespues.tipoUsuario, anaDespues.correo],
    ["Ana María", "Ruiz Gómez", "cliente", ana.correo]);
  assert.deepEqual(await prisma.usuario.findUniqueOrThrow({ where: { idusuario: beto.idusuario } }), betoAntes);
});

test("cambio de contraseña: rechaza la actual incorrecta, revoca sesiones y permite entrar con la nueva", async () => {
  const carla = await crearUsuario({ nombres: "Carla", apellidos: "Mora", contrasena: "Actual1234" });
  const otroDispositivo = await iniciarSesion(carla.correo, "Actual1234");
  const { nav } = await iniciarSesion(carla.correo, "Actual1234");

  const incorrecta = await nav.pedir("PUT", "/api/perfil/contrasena", { contrasenaActual: "Equivocada1", contrasenaNueva: "Nueva1234" });
  assert.equal(incorrecta.status, 403);
  assert.match(incorrecta.json.message, /no es correcta/);
  const debil = await nav.pedir("PUT", "/api/perfil/contrasena", { contrasenaActual: "Actual1234", contrasenaNueva: "nueva" });
  assert.equal(debil.status, 400);
  let fila = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: carla.idusuario } });
  assert.ok(await comparePassword("Actual1234", fila.passwordHash!));

  const cambio = await nav.pedir("PUT", "/api/perfil/contrasena", { contrasenaActual: "Actual1234", contrasenaNueva: "Nueva1234" });
  assert.equal(cambio.status, 200);
  sinSecretos(cambio.texto);
  fila = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: carla.idusuario } });
  assert.ok(await comparePassword("Nueva1234", fila.passwordHash!));
  assert.equal(fila.intentosFallidos, 0);

  // Esta sesión sigue (cookies nuevas); la del otro dispositivo ya no se renueva.
  assert.equal((await nav.pedir("GET", "/api/perfil/cuenta")).status, 200);
  assert.equal((await nav.pedir("POST", "/api/auth/refresh")).status, 200);
  // La otra sesión pierde el acceso de inmediato aunque su token no venza.
  assert.equal((await otroDispositivo.nav.pedir("GET", "/api/perfil/cuenta")).status, 401);
  assert.equal((await otroDispositivo.nav.pedir("POST", "/api/auth/refresh")).status, 401);

  assert.equal((await iniciarSesion(carla.correo, "Actual1234")).status, 401);
  assert.equal((await iniciarSesion(carla.correo, "Nueva1234")).status, 200);
});

test("cambio de correo: exige contraseña, rechaza duplicados, verifica el correo nuevo y permite entrar con él", async () => {
  const dani = await crearUsuario({ nombres: "Dani", apellidos: "Soto", contrasena: "Actual1234", provider: "google" });
  const ocupado = await crearUsuario({ nombres: "Eva", apellidos: "Luna", contrasena: "Eva123456" });
  const nuevo = `nuevo-${randomUUID()}@example.test`;
  const { nav } = await iniciarSesion(dani.correo, "Actual1234");

  assert.equal((await nav.pedir("POST", "/api/perfil/correo", { correo: ocupado.correo, contrasenaActual: "Actual1234" })).status, 409);
  assert.equal((await nav.pedir("POST", "/api/perfil/correo", { correo: nuevo, contrasenaActual: "Equivocada1" })).status, 403);
  assert.equal((await nav.pedir("POST", "/api/perfil/correo", { correo: dani.correo, contrasenaActual: "Actual1234" })).status, 400);

  const solicitud = await nav.pedir("POST", "/api/perfil/correo", { correo: nuevo, contrasenaActual: "Actual1234" });
  assert.equal(solicitud.status, 202);
  const linea = registros.find((l) => l.includes(`cambio de correo para ${nuevo}`));
  const codigo = linea?.match(/(\d{6})$/)?.[1];
  assert.ok(codigo, "se emitió un código para el correo nuevo");
  // Hasta confirmar, el correo no cambia.
  assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { idusuario: dani.idusuario } })).correo, dani.correo);

  const otroCodigo = codigo === "000000" ? "111111" : "000000";
  assert.equal((await nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: nuevo, codigo: otroCodigo })).status, 400);
  assert.equal((await nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: ocupado.correo, codigo })).status, 400);

  const confirmacion = await nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: nuevo, codigo });
  assert.equal(confirmacion.status, 200);
  assert.equal(confirmacion.json.cuenta.correo, nuevo);
  assert.equal(confirmacion.json.cuenta.proveedor, "google", "el vínculo con Google se conserva");
  sinSecretos(confirmacion.texto);
  const fila = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: dani.idusuario } });
  assert.deepEqual([fila.correo, fila.emailVerified, fila.provider, fila.providerId], [nuevo, true, "google", "google-sub"]);
  assert.equal((await nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: nuevo, codigo })).status, 400);

  // La sesión sigue con el correo nuevo; el anterior ya no sirve para entrar.
  assert.equal((await nav.pedir("GET", "/api/perfil/cuenta")).json.cuenta.correo, nuevo);
  assert.equal((await iniciarSesion(dani.correo, "Actual1234")).status, 401);
  assert.equal((await iniciarSesion(nuevo, "Actual1234")).status, 200);
  assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { idusuario: ocupado.idusuario } })).correo, ocupado.correo);
});

test("una cuenta solo con Google consulta sus datos pero no tiene contraseña local que cambiar", async () => {
  const fede = await crearUsuario({ nombres: "Fede", apellidos: "Gil", provider: "google", sub: "google-sub-fede" });
  const nav = navegador({ access_token: await acceso(fede.idusuario, fede.correo) });
  const consulta = await nav.pedir("GET", "/api/perfil/cuenta");
  assert.equal(consulta.status, 200);
  assert.deepEqual([consulta.json.cuenta.proveedor, consulta.json.cuenta.tieneContrasena], ["google", false]);
  assert.equal((await nav.pedir("PATCH", "/api/perfil/cuenta", { nombres: "Federico", apellidos: "Gil" })).status, 200);
  const cambio = await nav.pedir("PUT", "/api/perfil/contrasena", { contrasenaActual: "Cualquiera1", contrasenaNueva: "Nueva1234" });
  assert.equal(cambio.status, 409);
  assert.match(cambio.json.message, /Olvidaste tu contraseña/);
  assert.equal((await nav.pedir("POST", "/api/perfil/correo", { correo: `otro-${randomUUID()}@example.test`, contrasenaActual: "Cualquiera1" })).status, 409);
});

const codigoDe = (correo: string) => registros.filter((l) => l.includes(`cambio de correo para ${correo}:`)).at(-1)?.match(/(\d{6})$/)?.[1];
const payloadDe = (token: string) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
const tokenReset = () => randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");

test("cambio de correo con dos sesiones: conserva la actual y la otra pierde el acceso al momento", async () => {
  const ines = await crearUsuario({ nombres: "Inés", apellidos: "Mar", contrasena: "Actual1234" });
  const actual = await iniciarSesion(ines.correo, "Actual1234");
  const otra = await iniciarSesion(ines.correo, "Actual1234");
  assert.equal((await otra.nav.pedir("GET", "/api/perfil/cuenta")).status, 200);
  const refreshAntes = actual.nav.cookies.get("refresh_token");
  const nuevo = `ines-${randomUUID()}@example.test`;
  assert.equal((await actual.nav.pedir("POST", "/api/perfil/correo", { correo: nuevo, contrasenaActual: "Actual1234" })).status, 202);
  assert.equal((await actual.nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: nuevo, codigo: codigoDe(nuevo) })).status, 200);

  // Misma sesión: el refresh token no cambia y el access token lleva el correo nuevo.
  assert.equal(actual.nav.cookies.get("refresh_token"), refreshAntes);
  assert.equal(payloadDe(actual.nav.cookies.get("access_token")!).email, nuevo);
  assert.equal((await actual.nav.pedir("GET", "/api/perfil/cuenta")).status, 200);
  assert.equal((await actual.nav.pedir("POST", "/api/auth/refresh")).status, 200);
  // La otra sesión: su token aún no vence, pero ya no autoriza ni se renueva.
  assert.ok(payloadDe(otra.nav.cookies.get("access_token")!).exp * 1000 > Date.now(), "el token de la otra sesión aún no vence");
  assert.equal((await otra.nav.pedir("GET", "/api/perfil/cuenta")).status, 401);
  assert.equal((await otra.nav.pedir("PATCH", "/api/perfil/cuenta", { nombres: "Otra", apellidos: "Sesion" })).status, 401);
  assert.equal((await otra.nav.pedir("POST", "/api/auth/refresh")).status, 401);
});

test("cambiar la contraseña invalida un cambio de correo pedido antes, aunque lo confirme otra sesión", async () => {
  const hilda = await crearUsuario({ nombres: "Hilda", apellidos: "Paz", contrasena: "Actual1234" });
  const quienConoceLaClave = await iniciarSesion(hilda.correo, "Actual1234");
  const titular = await iniciarSesion(hilda.correo, "Actual1234");
  const ajeno = `ajeno-${randomUUID()}@example.test`;
  assert.equal((await quienConoceLaClave.nav.pedir("POST", "/api/perfil/correo", { correo: ajeno, contrasenaActual: "Actual1234" })).status, 202);
  const codigo = codigoDe(ajeno);
  assert.equal((await titular.nav.pedir("PUT", "/api/perfil/contrasena", { contrasenaActual: "Actual1234", contrasenaNueva: "Segura2468" })).status, 200);

  assert.equal((await quienConoceLaClave.nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: ajeno, codigo })).status, 401);
  // Aunque se tuviera otra sesión válida, el código ya no vale.
  const nueva = await iniciarSesion(hilda.correo, "Segura2468");
  assert.equal((await nueva.nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: ajeno, codigo })).status, 400);
  assert.equal(await prisma.verificationCode.count({ where: { usuarioId: hilda.idusuario, used: false } }), 0);
  assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { idusuario: hilda.idusuario } })).correo, hilda.correo);
});

test("restablecer la contraseña invalida un cambio de correo pedido antes", async () => {
  const ivan = await crearUsuario({ nombres: "Iván", apellidos: "Río", contrasena: "Actual1234" });
  const sesion = await iniciarSesion(ivan.correo, "Actual1234");
  const ajeno = `ajeno-${randomUUID()}@example.test`;
  assert.equal((await sesion.nav.pedir("POST", "/api/perfil/correo", { correo: ajeno, contrasenaActual: "Actual1234" })).status, 202);
  const codigo = codigoDe(ajeno);

  const token = tokenReset();
  await passwordResetRepository.replaceForUser(ivan.idusuario, hashResetToken(token), new Date(Date.now() + 60_000));
  assert.equal((await navegador().pedir("POST", "/api/auth/reset-password", { token, password: "Restablecida1" })).status, 200);

  assert.equal((await sesion.nav.pedir("GET", "/api/perfil/cuenta")).status, 401, "el restablecimiento corta todas las sesiones");
  const nueva = await iniciarSesion(ivan.correo, "Restablecida1");
  assert.equal((await nueva.nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: ajeno, codigo })).status, 400);
  assert.equal(await prisma.verificationCode.count({ where: { usuarioId: ivan.idusuario, used: false } }), 0);
  assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { idusuario: ivan.idusuario } })).correo, ivan.correo);
});

test("confirmar el correo y cambiar la contraseña a la vez: solo uno se aplica y el estado queda coherente", async () => {
  const ganadores = { correo: 0, contrasena: 0 };
  for (let ronda = 0; ronda < 8; ronda++) {
    const u = await crearUsuario({ nombres: "Juan", apellidos: "Ola", contrasena: "Actual1234" });
    const fila = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: u.idusuario } });
    const sesion = async () => (await prisma.refreshToken.create({
      data: { usuarioId: u.idusuario, tokenHash: hashRefreshToken(randomUUID()), expiresAt: new Date(Date.now() + 60_000) },
      select: { id: true } })).id;
    const [sidCorreo, sidClave] = [await sesion(), await sesion()];
    const codigo = await prisma.verificationCode.create({
      data: { usuarioId: u.idusuario, codeHash: "fixture", expiresAt: new Date(Date.now() + 60_000) }, select: { id: true } });
    const nuevo = `juan-${randomUUID()}@example.test`;
    const nuevoHash = "$2b$04$hash-de-prueba-que-no-es-una-contrasena";

    // Alterna el orden de lanzamiento para que ganen las dos operaciones.
    const operaciones = [
      () => cuentaRepository.aplicarCorreo(u.idusuario, sidCorreo, codigo.id, nuevo),
      () => cuentaRepository.cambiarContrasena(u.idusuario, sidClave, fila.passwordHash!, nuevoHash),
    ] as const;
    const [correo, clave] = ronda % 2 === 0
      ? await Promise.all([operaciones[0](), operaciones[1]()])
      : await Promise.all([operaciones[1](), operaciones[0]()]).then(([c, e]) => [e, c] as const);

    const final = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: u.idusuario } });
    const activas = (await prisma.refreshToken.findMany({ where: { usuarioId: u.idusuario, revoked: false }, select: { id: true } })).map((a) => a.id);
    if (correo.estado === "ok") {
      ganadores.correo++;
      assert.equal(clave, "sesion", `ronda ${ronda}`);
      assert.deepEqual([final.correo, final.passwordHash], [nuevo, fila.passwordHash]);
      assert.deepEqual(activas, [sidCorreo]);
    } else {
      ganadores.contrasena++;
      assert.equal(clave, "ok", `ronda ${ronda}`);
      assert.equal(correo.estado, "sesion");
      assert.deepEqual([final.correo, final.passwordHash], [u.correo, nuevoHash]);
      assert.deepEqual(activas, [sidClave]);
      assert.equal((await prisma.verificationCode.findUniqueOrThrow({ where: { id: codigo.id } })).used, true);
    }
  }
  consola("carrera correo/contraseña, ganadores:", JSON.stringify(ganadores));
});

test("Google sigue abriendo la misma cuenta después de cambiar el correo", async () => {
  const sub = `sub-${randomUUID()}`;
  const gmail = `gabi-${randomUUID()}@gmail.test`;
  const perfil = { provider: "google" as const, providerId: sub, email: gmail, emailVerified: true, nombres: "Gabi", apellidos: "Google" };
  const primera = await oauthService.loginWithProfile(perfil);
  const id = primera.user.idusuario;
  await prisma.metricaDiaria.create({ data: { usuarioId: id, pesoActualKg: 70 } });
  // Crea su contraseña (recuperación) y cambia el correo desde «Mi perfil».
  const token = tokenReset();
  await passwordResetRepository.replaceForUser(id, hashResetToken(token), new Date(Date.now() + 60_000));
  assert.equal((await navegador().pedir("POST", "/api/auth/reset-password", { token, password: "Clave1234" })).status, 200);
  const { nav } = await iniciarSesion(gmail, "Clave1234");
  const nuevo = `gabi-nuevo-${randomUUID()}@example.test`;
  assert.equal((await nav.pedir("POST", "/api/perfil/correo", { correo: nuevo, contrasenaActual: "Clave1234" })).status, 202);
  assert.equal((await nav.pedir("POST", "/api/perfil/correo/confirmar", { correo: nuevo, codigo: codigoDe(nuevo) })).status, 200);

  const cuentasAntes = await prisma.usuario.count();
  const otraVez = await oauthService.loginWithProfile(perfil);
  assert.equal(otraVez.user.idusuario, id, "misma cuenta");
  assert.equal(await prisma.usuario.count(), cuentasAntes, "no crea otra cuenta");
  assert.equal(await prisma.usuario.count({ where: { correo: gmail } }), 0);
  const fila = await prisma.usuario.findUniqueOrThrow({ where: { idusuario: id } });
  assert.deepEqual([fila.correo, fila.provider, fila.providerId], [nuevo, "google", sub], "conserva el correo de J&J GYM");
  assert.equal(await prisma.metricaDiaria.count({ where: { usuarioId: id } }), 1);
  assert.equal(payloadDe(otraVez.accessToken).email, nuevo);
  const sesionGoogle = navegador({ access_token: otraVez.accessToken });
  assert.equal((await sesionGoogle.pedir("GET", "/api/perfil/cuenta")).json.cuenta.correo, nuevo);
});

test("un correo existente sin vínculo exige iniciar sesión para vincular Google, y los conflictos se rechazan", async () => {
  const kim = await crearUsuario({ nombres: "Kim", apellidos: "Sol", contrasena: "Actual1234" });
  const perfil = { provider: "google" as const, providerId: `sub-${randomUUID()}`, email: kim.correo, emailVerified: true, nombres: "Kim", apellidos: "Sol" };
  const esRechazo = (motivo: string) => (e: unknown) => e instanceof OAuthRechazo && e.motivo === motivo;
  const cuentasAntes = await prisma.usuario.count();
  await assert.rejects(oauthService.loginWithProfile(perfil), esRechazo("vincular"));
  assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { idusuario: kim.idusuario } })).providerId, null);
  assert.equal(await prisma.usuario.count(), cuentasAntes);

  assert.equal(await oauthService.vincular(kim.idusuario, perfil), "vinculada");
  assert.equal((await oauthService.loginWithProfile(perfil)).user.idusuario, kim.idusuario);

  // Otro Google con el mismo correo, o el mismo Google en otra cuenta: conflicto.
  await assert.rejects(oauthService.loginWithProfile({ ...perfil, providerId: `sub-${randomUUID()}` }), esRechazo("conflicto"));
  const lia = await crearUsuario({ nombres: "Lía", apellidos: "Mar", contrasena: "Actual1234" });
  await assert.rejects(oauthService.vincular(lia.idusuario, perfil), esRechazo("conflicto"));
  await assert.rejects(oauthService.vincular(kim.idusuario, { ...perfil, providerId: `sub-${randomUUID()}` }), esRechazo("conflicto"));
  const filas = await prisma.usuario.findMany({ where: { idusuario: { in: [kim.idusuario, lia.idusuario] } }, orderBy: { nombres: "asc" } });
  assert.deepEqual(filas.map((f) => [f.nombres, f.providerId]), [["Kim", perfil.providerId], ["Lía", null]]);
  // El índice único impide que la misma identidad quede en dos cuentas.
  await assert.rejects(prisma.usuario.update({ where: { idusuario: lia.idusuario }, data: { provider: "google", providerId: perfil.providerId } }),
    (e: { code?: string }) => e.code === "P2002");
});

test("un access token emitido antes de este cambio (sin sid) no autoriza; el refresh emite uno válido", async () => {
  const leo = await crearUsuario({ nombres: "Leo", apellidos: "Paz", contrasena: "Actual1234" });
  const { nav } = await iniciarSesion(leo.correo, "Actual1234");
  const legado = jwt.sign({ sub: leo.idusuario, email: leo.correo }, process.env.JWT_SECRET!, { algorithm: "HS256", expiresIn: "15m" });
  nav.cookies.set("access_token", legado);
  assert.equal((await nav.pedir("GET", "/api/perfil/cuenta")).status, 401);
  assert.equal((await nav.pedir("PUT", "/api/perfil/contrasena", { contrasenaActual: "Actual1234", contrasenaNueva: "Nueva12345" })).status, 401);
  assert.equal((await nav.pedir("POST", "/api/auth/refresh")).status, 200);
  assert.ok(payloadDe(nav.cookies.get("access_token")!).sid);
  assert.equal((await nav.pedir("GET", "/api/perfil/cuenta")).status, 200);
});

test("ningún registro del servidor contiene contraseñas ni hashes", () => {
  for (const linea of [...registros, ...errores]) {
    assert.doesNotMatch(linea, /Actual1234|Nueva1234|Nueva12345|Equivocada1|Segura2468|Restablecida1|Clave1234|\$2[aby]\$/, linea);
  }
});
