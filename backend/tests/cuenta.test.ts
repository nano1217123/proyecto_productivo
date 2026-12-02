import assert from "node:assert/strict";
import { mock, test } from "node:test";
import bcrypt from "bcryptjs";

const env = { jwtSecret: "secreto-de-prueba", jwtExpiresIn: "15m", refreshTokenExpiresIn: "7d",
  isProduction: false, resendApiKey: "", emailFrom: "QA <qa@example.invalid>" };
mock.module(new URL("../src/config/env.ts", import.meta.url).href, { namedExports: { env } });
mock.module(new URL("../src/lib/prisma.ts", import.meta.url).href, { namedExports: { prisma: {} } });

const { parseActualizarCuenta, parseCambiarContrasena, parseConfirmarCorreo, parseSolicitarCorreo } =
  await import("../src/validator/cuenta.validator.js");
const { createCuentaService, SIN_CONTRASENA_LOCAL } = await import("../src/service/cuenta.service.js");
const { hashOtp, otpParaCorreo } = await import("../src/lib/otp.js");

const ACTUAL = "Actual1234";
const hashActual = await bcrypt.hash(ACTUAL, 4);

async function rechaza(promesa: Promise<unknown> | (() => unknown), status: number, mensaje?: RegExp) {
  const ejecutar = typeof promesa === "function" ? async () => promesa() : () => promesa;
  await assert.rejects(ejecutar, (error: { statusCode?: number; message: string }) => {
    assert.equal(error.statusCode, status, error.message);
    if (mensaje) assert.match(error.message, mensaje);
    return true;
  });
}

// Servicio con repositorios en memoria para una sola cuenta.
function crear({ passwordHash = hashActual as string | null, bloqueadoHasta = null as Date | null,
  correosOcupados = ["ocupado@example.com"] } = {}) {
  const user = { idusuario: "u1", nombres: "Ana", correo: "ana@example.com", passwordHash, bloqueadoHasta };
  const codigos: { id: string; codeHash: string; expiresAt: Date; intentos: number; creadoEn: Date; used: boolean }[] = [];
  const llamadas = { fallos: 0, reinicios: 0, enviados: [] as [string, string][], aplicado: null as string | null, hash: null as string | null,
    sesionActiva: true, hashCambiadoEntretanto: false };
  const cuentas = {
    async findCuenta(id: string) { return id === "u1" ? { nombres: "Ana", apellidos: "Ruiz", correo: user.correo, proveedor: "email", tieneContrasena: !!user.passwordHash } : null; },
    async findCredenciales(id: string) { return id === "u1" ? { ...user } : null; },
    async correoEnUso(correo: string) { return correosOcupados.includes(correo) || correo === user.correo; },
    async actualizarNombres(_id: string, nombres: string, apellidos: string) { return { nombres, apellidos, correo: user.correo, proveedor: "email", tieneContrasena: true }; },
    async aplicarCorreo(_id: string, sesion: string, codigoId: string, correo: string) {
      if (sesion !== "s1" || !llamadas.sesionActiva) return { estado: "sesion" };
      const codigo = codigos.find((c) => c.id === codigoId && !c.used);
      if (!codigo) return { estado: "codigo" };
      codigo.used = true;
      llamadas.aplicado = correo;
      return { estado: "ok", cuenta: { nombres: "Ana", apellidos: "Ruiz", correo, proveedor: "email", tieneContrasena: true } };
    },
    async cambiarContrasena(_id: string, sesion: string, hashVerificado: string, hash: string) {
      if (sesion !== "s1" || !llamadas.sesionActiva) return "sesion";
      if (llamadas.hashCambiadoEntretanto || hashVerificado !== user.passwordHash) return "cambio_concurrente";
      codigos.forEach((c) => { c.used = true; });
      llamadas.hash = hash;
      return "ok";
    },
  };
  const usuarios = {
    async registerFailedLogin() { llamadas.fallos++; },
    async resetFailedLogins() { llamadas.reinicios++; },
  };
  const codes = {
    async replaceForUser(_id: string, codeHash: string, expiresAt: Date) {
      codigos.forEach((c) => { c.used = true; });
      codigos.push({ id: String(codigos.length + 1), codeHash, expiresAt, intentos: 0, creadoEn: new Date(), used: false });
    },
    async findActive() { return codigos.filter((c) => !c.used).at(-1) ?? null; },
    async findLatest() { return codigos.at(-1) ?? null; },
    async incrementAttempts(id: string) { codigos.find((c) => c.id === id)!.intentos++; },
    async markUsed(id: string) { codigos.find((c) => c.id === id)!.used = true; },
  };
  const enviar = async (correo: string, _nombres: string, code: string) => { llamadas.enviados.push([correo, code]); return true; };
  const service = createCuentaService(cuentas as never, usuarios as never, codes as never, enviar);
  return { service, llamadas, codigos };
}

test("la edición de nombres limpia los campos y rechaza los que no se pueden modificar", async () => {
  assert.deepEqual(parseActualizarCuenta({ nombres: "  María   José ", apellidos: "O'Neil-Ríos" }),
    { nombres: "María José", apellidos: "O'Neil-Ríos" });
  await rechaza(() => parseActualizarCuenta({ nombres: "Ana", apellidos: "Ruiz", tipoUsuario: "super_admin" }), 400, /no se pueden modificar/);
  await rechaza(() => parseActualizarCuenta({ nombres: "Ana", apellidos: "Ruiz", correo: "x@example.com" }), 400);
  await rechaza(() => parseActualizarCuenta({ nombres: "A", apellidos: "Ruiz" }), 400, /entre 2 y 60/);
  await rechaza(() => parseActualizarCuenta({ nombres: "Ana<script>", apellidos: "Ruiz" }), 400);
  await rechaza(() => parseActualizarCuenta([]), 400);
});

test("el correo y el código se validan con las políticas del registro", async () => {
  assert.deepEqual(parseSolicitarCorreo({ correo: " Nuevo@Example.COM ", contrasenaActual: ACTUAL }),
    { correo: "nuevo@example.com", contrasenaActual: ACTUAL });
  await rechaza(() => parseSolicitarCorreo({ correo: "nuevo@yopmail.com", contrasenaActual: ACTUAL }), 400, /desechables/);
  await rechaza(() => parseSolicitarCorreo({ correo: "nuevo@example.com" }), 400);
  await rechaza(() => parseConfirmarCorreo({ correo: "nuevo@example.com", codigo: "12ab56" }), 400, /6 dígitos/);
  await rechaza(() => parseCambiarContrasena({ contrasenaActual: ACTUAL, contrasenaNueva: "corta1" }), 400, /al menos 8/);
  await rechaza(() => parseCambiarContrasena({ contrasenaActual: ACTUAL, contrasenaNueva: "sinmayuscula1" }), 400, /mayúscula/);
});

test("la consulta y la edición de nombres solo usan la cuenta de la sesión", async () => {
  const { service } = crear();
  assert.equal((await service.obtener("u1")).correo, "ana@example.com");
  assert.equal((await service.actualizarNombres("u1", { nombres: "Ana", apellidos: "Gómez" })).apellidos, "Gómez");
  await rechaza(service.obtener("otra"), 401);
  await rechaza(service.actualizarNombres("otra", { nombres: "Ana", apellidos: "Gómez" }), 401);
});

test("una contraseña actual incorrecta se rechaza con 403 y suma al bloqueo", async () => {
  const { service, llamadas } = crear();
  await rechaza(service.solicitarCambioCorreo("u1", { correo: "nuevo@example.com", contrasenaActual: "Otra1234" }), 403, /no es correcta/);
  await rechaza(service.cambiarContrasena("u1", "s1", { contrasenaActual: "Otra1234", contrasenaNueva: "Nueva1234" }), 403);
  assert.equal(llamadas.fallos, 2);
  assert.equal(llamadas.enviados.length, 0);
  assert.equal(llamadas.hash, null);

  const bloqueada = crear({ bloqueadoHasta: new Date(Date.now() + 60_000) });
  await rechaza(bloqueada.service.cambiarContrasena("u1", "s1", { contrasenaActual: ACTUAL, contrasenaNueva: "Nueva1234" }), 429);
});

test("el correo nuevo debe estar libre y ser distinto del actual", async () => {
  const { service, llamadas } = crear();
  await rechaza(service.solicitarCambioCorreo("u1", { correo: "ocupado@example.com", contrasenaActual: ACTUAL }), 409, /ya está registrado/);
  await rechaza(service.solicitarCambioCorreo("u1", { correo: "ana@example.com", contrasenaActual: ACTUAL }), 400, /Ese ya es/);
  assert.equal(llamadas.enviados.length, 0);
});

test("el código solo confirma el correo al que se envió y aplica el cambio una vez", async () => {
  const { service, llamadas, codigos } = crear();
  const respuesta = await service.solicitarCambioCorreo("u1", { correo: "nuevo@example.com", contrasenaActual: ACTUAL });
  assert.equal(respuesta.correo, "nuevo@example.com");
  const [[destino, code]] = llamadas.enviados;
  assert.equal(destino, "nuevo@example.com");
  assert.ok(!codigos[0].codeHash.includes(code), "el código se guarda hasheado");

  await rechaza(service.confirmarCambioCorreo("u1", "s1", { correo: "otro@example.com", codigo: code }), 400, /inválido/);
  const otro = code === "123456" ? "654321" : "123456";
  await rechaza(service.confirmarCambioCorreo("u1", "s1", { correo: "nuevo@example.com", codigo: otro }), 400);
  assert.equal(codigos[0].intentos, 2);
  assert.equal(llamadas.aplicado, null);

  const { cuenta, accessToken } = await service.confirmarCambioCorreo("u1", "s1", { correo: "nuevo@example.com", codigo: code });
  assert.equal(cuenta.correo, "nuevo@example.com");
  // Misma sesión: el access token conserva el sid y lleva el correo nuevo.
  const payload = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
  assert.deepEqual([payload.sub, payload.sid, payload.email], ["u1", "s1", "nuevo@example.com"]);
  await rechaza(service.confirmarCambioCorreo("u1", "s1", { correo: "nuevo@example.com", codigo: code }), 400, /inválido/);
});

test("el código se invalida tras 5 intentos y no se puede pedir otro antes de un minuto", async () => {
  const { service, codigos } = crear();
  await service.solicitarCambioCorreo("u1", { correo: "nuevo@example.com", contrasenaActual: ACTUAL });
  await rechaza(service.solicitarCambioCorreo("u1", { correo: "nuevo@example.com", contrasenaActual: ACTUAL }), 429, /un minuto/);
  codigos[0].intentos = 5;
  await rechaza(service.confirmarCambioCorreo("u1", "s1", { correo: "nuevo@example.com", codigo: "123456" }), 429);
  assert.equal(codigos[0].used, true);
});

test("el código vinculado a un correo no confirma otro aunque sea el mismo número", async () => {
  const hash = await hashOtp(otpParaCorreo("123456", "a@example.com"));
  assert.ok(await bcrypt.compare(otpParaCorreo("123456", "a@example.com"), hash));
  assert.ok(!(await bcrypt.compare(otpParaCorreo("123456", "b@example.com"), hash)));
  assert.ok(Buffer.byteLength(otpParaCorreo("123456", "x".repeat(240) + "@example.com")) <= 72);
});

test("la contraseña nueva cumple la política, difiere de la actual e invalida los cambios de correo pendientes", async () => {
  const { service, llamadas } = crear();
  await rechaza(service.cambiarContrasena("u1", "s1", { contrasenaActual: ACTUAL, contrasenaNueva: ACTUAL }), 400, /distinta/);
  await rechaza(service.cambiarContrasena("u1", "s1", { contrasenaActual: ACTUAL, contrasenaNueva: "Password123" }), 400, /común/i);
  assert.equal(llamadas.hash, null);

  const pendiente = await service.solicitarCambioCorreo("u1", { correo: "nuevo@example.com", contrasenaActual: ACTUAL });
  assert.equal(pendiente.correo, "nuevo@example.com");
  const [[, code]] = llamadas.enviados;
  await service.cambiarContrasena("u1", "s1", { contrasenaActual: ACTUAL, contrasenaNueva: "Nueva1234" });
  assert.ok(llamadas.hash && llamadas.hash !== "Nueva1234" && await bcrypt.compare("Nueva1234", llamadas.hash));
  await rechaza(service.confirmarCambioCorreo("u1", "s1", { correo: "nuevo@example.com", codigo: code }), 400, /inválido/);
  assert.equal(llamadas.aplicado, null);
});

test("las cuentas sin contraseña local (Google) no pueden reautenticarse con contraseña", async () => {
  const { service, llamadas } = crear({ passwordHash: null });
  assert.equal((await service.obtener("u1")).tieneContrasena, false);
  await rechaza(service.cambiarContrasena("u1", "s1", { contrasenaActual: "Algo1234", contrasenaNueva: "Nueva1234" }), 409);
  await rechaza(service.solicitarCambioCorreo("u1", { correo: "nuevo@example.com", contrasenaActual: "Algo1234" }), 409);
  assert.equal(llamadas.fallos, 0);
  assert.match(SIN_CONTRASENA_LOCAL, /Olvidaste tu contraseña/);
});

test("si la sesión se revocó entretanto o la contraseña cambió, no se aplica nada", async () => {
  const revocada = crear();
  await revocada.service.solicitarCambioCorreo("u1", { correo: "nuevo@example.com", contrasenaActual: ACTUAL });
  const [[, code]] = revocada.llamadas.enviados;
  revocada.llamadas.sesionActiva = false;
  await rechaza(revocada.service.confirmarCambioCorreo("u1", "s1", { correo: "nuevo@example.com", codigo: code }), 401);
  await rechaza(revocada.service.cambiarContrasena("u1", "s1", { contrasenaActual: ACTUAL, contrasenaNueva: "Nueva1234" }), 401);
  assert.equal(revocada.llamadas.aplicado, null);
  assert.equal(revocada.llamadas.hash, null);

  const concurrente = crear();
  concurrente.llamadas.hashCambiadoEntretanto = true;
  await rechaza(concurrente.service.cambiarContrasena("u1", "s1", { contrasenaActual: ACTUAL, contrasenaNueva: "Nueva1234" }), 409, /cambió mientras tanto/);
  assert.equal(concurrente.llamadas.hash, null);
});
