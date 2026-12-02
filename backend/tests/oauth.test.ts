import assert from "node:assert/strict";
import { mock, test } from "node:test";

const env = { jwtSecret: "secreto-oauth", jwtExpiresIn: "15m", refreshTokenExpiresIn: "7d", isProduction: false };
mock.module(new URL("../src/config/env.ts", import.meta.url).href, { namedExports: { env } });
mock.module(new URL("../src/lib/prisma.ts", import.meta.url).href, { namedExports: { prisma: {} } });

const { createOAuthService, OAuthRechazo } = await import("../src/service/oauth.service.js");

type Cuenta = { idusuario: string; correo: string; nombres: string; apellidos: string; tipoUsuario: string;
  emailVerified: boolean; passwordHash: string | null; provider: string; providerId: string | null };

// Repositorio en memoria con la misma semántica que oauth.repository.
function crear(cuentas: Cuenta[]) {
  const sesiones: string[] = [];
  const repo = {
    async findByIdentidad(provider: string, providerId: string) {
      return cuentas.filter((c) => c.provider === provider && c.providerId === providerId).slice(0, 2);
    },
    async findByEmail(correo: string) { return cuentas.find((c) => c.correo === correo) ?? null; },
    async createFromOAuth(p: { email: string; provider: string; providerId: string; nombres: string; apellidos: string }) {
      if (cuentas.some((c) => c.correo === p.email || (c.provider === p.provider && c.providerId === p.providerId))) return null;
      const idusuario = `nuevo-${cuentas.length}`;
      cuentas.push({ idusuario, correo: p.email, nombres: p.nombres, apellidos: p.apellidos, tipoUsuario: "usuario_particular",
        emailVerified: true, passwordHash: null, provider: p.provider, providerId: p.providerId });
      return idusuario;
    },
    async vincular(usuarioId: string, provider: string, providerId: string) {
      const cuenta = cuentas.find((c) => c.idusuario === usuarioId)!;
      if (cuenta.provider === provider && cuenta.providerId === providerId) return "ya_vinculada";
      if (cuenta.providerId) return "conflicto";
      if (cuentas.some((c) => c.idusuario !== usuarioId && c.provider === provider && c.providerId === providerId)) return "conflicto";
      Object.assign(cuenta, { provider, providerId });
      return "vinculada";
    },
  };
  const sessions = { async create(usuarioId: string) { sesiones.push(usuarioId); return `sid-${sesiones.length}`; } };
  return { service: createOAuthService(repo as never, sessions as never), sesiones, cuentas };
}

const cuenta = (datos: Partial<Cuenta> & Pick<Cuenta, "idusuario" | "correo">): Cuenta => ({
  nombres: "QA", apellidos: "OAuth", tipoUsuario: "usuario_particular", emailVerified: true,
  passwordHash: "hash", provider: "email", providerId: null, ...datos,
});
const perfil = (email: string, sub = "sub-1") => ({ provider: "google" as const, providerId: sub, email,
  nombres: "Gabi", apellidos: "Google", emailVerified: true });
const payload = (token: string) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());

async function rechazo(promesa: Promise<unknown>, motivo: string) {
  await assert.rejects(promesa, (error: unknown) => {
    assert.ok(error instanceof OAuthRechazo);
    assert.equal(error.motivo, motivo);
    assert.equal(error.statusCode, 409);
    return true;
  });
}

test("una identidad vinculada abre esa cuenta aunque su correo en J&J GYM sea otro", async () => {
  const { service, cuentas, sesiones } = crear([cuenta({ idusuario: "u1", correo: "nuevo@example.com", provider: "google", providerId: "sub-1" })]);
  const resultado = await service.loginWithProfile(perfil("viejo@gmail.com"));
  assert.equal(resultado.user.idusuario, "u1");
  const datos = payload(resultado.accessToken);
  assert.deepEqual([datos.sub, datos.email, datos.sid], ["u1", "nuevo@example.com", "sid-1"]);
  assert.equal(cuentas.length, 1, "no crea otra cuenta");
  assert.equal(cuentas[0].correo, "nuevo@example.com", "conserva el correo configurado");
  assert.deepEqual(sesiones, ["u1"]);
});

test("sin vínculo y con un correo nuevo se crea la cuenta con su identidad", async () => {
  const { service, cuentas } = crear([]);
  const resultado = await service.loginWithProfile(perfil("nueva@gmail.com"));
  assert.equal(cuentas.length, 1);
  assert.deepEqual([cuentas[0].provider, cuentas[0].providerId], ["google", "sub-1"]);
  assert.equal(payload(resultado.accessToken).sub, cuentas[0].idusuario);
});

test("un correo de una cuenta sin vínculo exige que su titular inicie sesión para vincular", async () => {
  const { service, cuentas, sesiones } = crear([cuenta({ idusuario: "u1", correo: "ana@gmail.com" })]);
  await rechazo(service.loginWithProfile(perfil("ana@gmail.com")), "vincular");
  assert.deepEqual([cuentas[0].provider, cuentas[0].providerId], ["email", null], "no se vincula sola");
  assert.deepEqual(sesiones, []);

  assert.equal(await service.vincular("u1", perfil("otro-correo@gmail.com")), "vinculada");
  assert.equal(await service.vincular("u1", perfil("otro-correo@gmail.com")), "ya_vinculada");
  assert.equal((await service.loginWithProfile(perfil("otro-correo@gmail.com"))).user.idusuario, "u1");
});

test("los conflictos con otro sub se rechazan sin tocar ninguna cuenta", async () => {
  const { service, cuentas, sesiones } = crear([
    cuenta({ idusuario: "u1", correo: "ana@gmail.com", provider: "google", providerId: "sub-ana" }),
    cuenta({ idusuario: "u2", correo: "beto@example.com" }),
  ]);
  // El correo es de una cuenta vinculada a OTRO Google.
  await rechazo(service.loginWithProfile(perfil("ana@gmail.com", "sub-intruso")), "conflicto");
  // Vincular a u2 un Google que ya es de u1, o a u1 un segundo Google.
  await rechazo(service.vincular("u2", perfil("x@gmail.com", "sub-ana")), "conflicto");
  await rechazo(service.vincular("u1", perfil("x@gmail.com", "sub-otro")), "conflicto");
  assert.deepEqual(cuentas.map((c) => [c.idusuario, c.provider, c.providerId]),
    [["u1", "google", "sub-ana"], ["u2", "email", null]]);
  assert.deepEqual(sesiones, []);
});

test("si la misma identidad ya está en dos cuentas (datos anteriores al índice), no abre ninguna", async () => {
  const { service, sesiones } = crear([
    cuenta({ idusuario: "u1", correo: "a@example.com", provider: "google", providerId: "sub-1" }),
    cuenta({ idusuario: "u2", correo: "b@example.com", provider: "google", providerId: "sub-1" }),
  ]);
  const error = mock.method(console, "error", () => {});
  await rechazo(service.loginWithProfile(perfil("a@example.com")), "conflicto");
  assert.deepEqual(error.mock.calls.map((c) => c.arguments), [["[oauth.login] identidad_duplicada"]]);
  error.mock.restore();
  assert.deepEqual(sesiones, []);
});

test("sin correo verificado o sin sub no se abre ni se vincula nada", async () => {
  const { service } = crear([cuenta({ idusuario: "u1", correo: "a@example.com" })]);
  await assert.rejects(service.loginWithProfile({ ...perfil("a@example.com"), emailVerified: false }), { statusCode: 403 });
  await assert.rejects(service.vincular("u1", { ...perfil("a@example.com"), providerId: " " }), { statusCode: 403 });
});
