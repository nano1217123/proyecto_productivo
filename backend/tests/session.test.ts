import assert from "node:assert/strict";
import { once } from "node:events";
import { after, mock, test } from "node:test";
import type { AddressInfo } from "node:net";
import express from "express";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const password = "FixturePassword123!";
const passwordHash = await bcrypt.hash(password, 4);
const roles = ["usuario_particular", "cliente", "admin", "super_admin"] as const;
const users = roles.map((tipoUsuario) => ({
  idusuario: tipoUsuario, correo: `${tipoUsuario}@example.com`,
  tipoUsuario, nombres: "QA", apellidos: "Sesión", passwordHash,
  emailVerified: true, bloqueadoHasta: null, adminSedes: [],
}));

interface Token {
  id: string;
  usuarioId: string;
  tokenHash: string;
  expiresAt: Date;
  revoked: boolean;
}
const tokens = new Map<string, Token>();
const refreshToken = {
  // El id de cada sesión coincide con su hash: se busca por cualquiera de los dos.
  async findUnique({ where }: { where: { tokenHash?: string; id?: string } }) {
    const token = tokens.get((where.tokenHash ?? where.id)!);
    return token ? { ...token } : null;
  },
  async create({ data }: { data: Omit<Token, "id" | "revoked"> }) {
    tokens.set(data.tokenHash, { ...data, id: data.tokenHash, revoked: false });
    return { id: data.tokenHash };
  },
  async update({ where }: { where: { id: string } }) {
    tokens.get(where.id)!.revoked = true;
  },
  async updateMany({ where }: { where: { id?: string; usuarioId: string; expiresAt?: { gt: Date } } }) {
    const rows = [...tokens.values()].filter((token) => !token.revoked &&
      token.usuarioId === where.usuarioId && (!where.id || where.id === token.id) &&
      (!where.expiresAt || token.expiresAt > where.expiresAt.gt));
    for (const row of rows) row.revoked = true;
    return { count: rows.length };
  },
};
mock.module(new URL("../src/config/env.ts", import.meta.url).href, {
  exports: { env: { isProduction: true, jwtSecret: "fixture-secret", jwtExpiresIn: "15m",
    refreshTokenExpiresIn: "7d", recaptchaSecretKey: "", frontendUrl: "https://frontend.example" } },
});
mock.module(new URL("../src/lib/prisma.ts", import.meta.url).href, {
  exports: { prisma: {
    usuario: {
      async findUnique({ where }: { where: { correo?: string; idusuario?: string } }) {
        return users.find((user) => user.correo === where.correo || user.idusuario === where.idusuario) ?? null;
      },
      async update() {},
      // Ninguna cuenta del fixture tiene identidad externa vinculada.
      async findMany() { return []; },
    },
    refreshToken,
    $transaction: (operation: (tx: { refreshToken: typeof refreshToken; $queryRaw: () => Promise<void> }) => unknown) =>
      operation({ refreshToken, $queryRaw: async () => {} }),
  } },
});

const { login, refresh, logout } = await import("../src/controller/auth.controller.js");
const { googleCallback, googleStart } = await import("../src/controller/oauth.controller.js");
const { oauthService } = await import("../src/service/oauth.service.js");
const { getPerfil } = await import("../src/controller/perfil.controller.js");
const { requireAuth } = await import("../src/middleware/auth.middleware.js");
const { requireRole } = await import("../src/middleware/requireRole.middleware.js");
const { refreshLimiter } = await import("../src/middleware/rateLimit.middleware.js");
const { hashRefreshToken } = await import("../src/lib/tokens.js");
const { errorHandler } = await import("../src/middleware/error.middleware.js");
const { createRefreshTokensRepository } = await import("../src/repositories/refreshTokens.repository.js");

const app = express();
app.use(express.json(), cookieParser());
app.post("/auth/login", login);
app.post("/auth/refresh", refreshLimiter, refresh);
app.post("/auth/logout", logout);
app.get("/oauth/callback", googleCallback);
app.get("/oauth/start", googleStart);
app.get("/perfil", requireAuth, getPerfil);
app.get("/admin", requireAuth, requireRole("admin", "super_admin"), (_req, res) => res.sendStatus(204));
app.get("/super", requireAuth, requireRole("super_admin"), (_req, res) => res.sendStatus(204));
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
after(() => server.close());
await once(server, "listening");
const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const request = (path: string, options?: RequestInit) => fetch(endpoint + path, options);
const cookie = (response: Response, name: string) => {
  const value = response.headers.getSetCookie().find((c) => c.startsWith(name + "="));
  assert.ok(value);
  return value.split(";")[0];
};
const post = (path: string, cookie: string) => request(path, { method: "POST", headers: { cookie } });

for (const role of roles) {
  test(`login, perfil, permisos, renovación y logout para ${role}`, async () => {
    const result = await request("/auth/login", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: `${role}@example.com`, password }) });
    assert.equal(result.status, 200);
    assert.equal((await result.json()).user.tipoUsuario, role);
    const issued = result.headers.getSetCookie();
    assert.ok(issued.every((c) => c.includes("HttpOnly") && c.includes("Secure") && c.includes("SameSite=Lax")));
    assert.match(issued[0], /; Path=\/;/);
    assert.match(issued[1], /; Path=\/api\/auth;/);
    const access = { cookie: cookie(result, "access_token") };
    const profile = await request("/perfil", { headers: access });
    assert.equal((await profile.json()).profile.tipo_usuario, role);
    assert.match(profile.headers.get("cache-control")!, /no-store/);
    assert.equal((await request("/admin", { headers: access })).status, ["admin", "super_admin"].includes(role) ? 204 : 403);
    assert.equal((await request("/super", { headers: access })).status, role === "super_admin" ? 204 : 403);
    assert.equal((await request("/perfil")).status, 401);

    const renewed = await post("/auth/refresh", cookie(result, "refresh_token"));
    assert.equal(renewed.status, 200);
    assert.notEqual(cookie(renewed, "refresh_token"), cookie(result, "refresh_token"));
    const loggedOut = await post("/auth/logout", cookie(renewed, "refresh_token"));
    assert.equal(loggedOut.status, 200);
    assert.ok(loggedOut.headers.getSetCookie().every((c) => c.includes("Expires=Thu, 01 Jan 1970")));
    assert.equal((await post("/auth/refresh", cookie(renewed, "refresh_token"))).status, 401);
    // El access token va ligado a su sesión: renovar o cerrar sesión lo corta
    // al momento, aunque su firma y su vencimiento sigan siendo válidos.
    assert.equal((await request("/perfil", { headers: access })).status, 401);
    assert.equal((await request("/perfil", { headers: { cookie: cookie(renewed, "access_token") } })).status, 401);
  });
}

test("un refresh vencido no renueva y un token solo admite una rotación concurrente", async () => {
  const repository = createRefreshTokensRepository();
  const expired = new Date(Date.now() - 1000);
  const future = new Date(Date.now() + 60_000);
  const hash = hashRefreshToken("expired");
  await repository.create("fixture", hash, expired);
  assert.equal((await post("/auth/refresh", "refresh_token=expired")).status, 401);
  assert.equal(await repository.rotate(hash, "fixture", "unused", future), null);
  const expiredAccess = jwt.sign({ sub: "cliente", email: "cliente@example.com" }, "fixture-secret", { expiresIn: -1 });
  assert.equal((await request("/perfil", { headers: { cookie: `access_token=${expiredAccess}` } })).status, 401);
  await repository.create("fixture", "valid", future);
  const results = await Promise.all([
    repository.rotate("valid", "fixture", "first", future),
    repository.rotate("valid", "fixture", "second", future),
  ]);
  assert.deepEqual(results.map((id) => id !== null).sort(), [false, true]);
  assert.equal([...tokens.values()].filter((token) => ["first", "second"].includes(token.id)).length, 1);
});


test("un access token sin sesión (sid), de otra persona o de una sesión revocada no autoriza", async () => {
  const legado = jwt.sign({ sub: "cliente", email: "cliente@example.com" }, "fixture-secret", { expiresIn: "15m" });
  assert.equal((await request("/perfil", { headers: { cookie: `access_token=${legado}` } })).status, 401);
  const futuro = new Date(Date.now() + 60_000);
  await refreshToken.create({ data: { usuarioId: "cliente", tokenHash: "sesion-cliente", expiresAt: futuro } });
  const firmar = (sub: string, sid: string) => jwt.sign({ sub, email: `${sub}@example.com`, sid }, "fixture-secret", { expiresIn: "15m" });
  assert.equal((await request("/perfil", { headers: { cookie: `access_token=${firmar("cliente", "sesion-cliente")}` } })).status, 200);
  assert.equal((await request("/perfil", { headers: { cookie: `access_token=${firmar("admin", "sesion-cliente")}` } })).status, 401);
  tokens.get("sesion-cliente")!.revoked = true;
  assert.equal((await request("/perfil", { headers: { cookie: `access_token=${firmar("cliente", "sesion-cliente")}` } })).status, 401);
});

test("las visitas sin cookie de renovación no agotan la cuota por IP", async () => {
  const responses = await Promise.all(Array.from({ length: 32 }, () => post("/auth/refresh", "")));
  assert.ok(responses.every((result) => result.status === 401));
  assert.equal((await post("/auth/refresh", "refresh_token=unknown")).status, 401);
});

test("OAuth solo emite sesión con el correo verificado por el proveedor", async () => {
  const profile = { provider: "google" as const, providerId: "fixture", email: "cliente@example.com",
    nombres: "QA", apellidos: "OAuth", emailVerified: false };
  const before = tokens.size;
  await assert.rejects(oauthService.loginWithProfile(profile), { statusCode: 403 });
  assert.equal(tokens.size, before);
  // El correo es de una cuenta con contraseña sin Google vinculado: no se
  // vincula sola, su titular debe iniciar sesión y vincularlo.
  await assert.rejects(oauthService.loginWithProfile({ ...profile, emailVerified: true }), { statusCode: 409, motivo: "vincular" });
  assert.equal(tokens.size, before);
});

test("el callback OAuth elimina inmediatamente ambas cookies temporales", async () => {
  const result = await request("/oauth/callback?error=access_denied", { redirect: "manual" });
  assert.equal(result.status, 302);
  assert.equal(new URL(result.headers.get("location")!).search, "?oauth=cancelled");
  const cookies = result.headers.getSetCookie();
  assert.equal(cookies.length, 3);
  assert.ok(cookies.every((c) => c.includes("Expires=Thu, 01 Jan 1970") && !c.includes("Max-Age")));
});

test("el flujo OAuth iniciado desde una invitación vuelve a la invitación", async () => {
  const start = await request("/oauth/start?destino=invitacion", { redirect: "manual" });
  assert.equal(start.status, 302);
  const destino = start.headers.getSetCookie().find((c) => c.startsWith("oauth_destino="));
  assert.ok(destino?.startsWith("oauth_destino=invitacion;") && destino.includes("HttpOnly"));
  for (const [error, search] of [["access_denied", "?oauth=cancelled"], ["", "?oauth=invalid"]]) {
    const result = await request(`/oauth/callback${error ? `?error=${error}` : ""}`,
      { redirect: "manual", headers: { cookie: "oauth_destino=invitacion" } });
    const location = new URL(result.headers.get("location")!);
    assert.equal(location.origin + location.pathname, "https://frontend.example/invitaciones");
    assert.equal(location.search, search);
  }
});

test("el destino OAuth solo admite valores conocidos y se limpia en cada inicio", async () => {
  const start = await request("/oauth/start?destino=https%3A%2F%2Fevil.example", { redirect: "manual" });
  const destino = start.headers.getSetCookie().find((c) => c.startsWith("oauth_destino="));
  assert.ok(destino?.includes("Expires=Thu, 01 Jan 1970"));
  for (const valor of ["https://evil.example", "dashboard", "%2Finvitaciones"]) {
    const result = await request("/oauth/callback?error=access_denied",
      { redirect: "manual", headers: { cookie: `oauth_destino=${valor}` } });
    assert.equal(result.headers.get("location"), "https://frontend.example/login?oauth=cancelled");
  }
});

test("vincular Google exige una sesión activa al empezar y al volver", async () => {
  const sinSesion = await request("/oauth/start?destino=vincular", { redirect: "manual" });
  assert.equal(sinSesion.headers.get("location"), "https://frontend.example/login?oauth=sesion");
  assert.ok(!sinSesion.headers.getSetCookie().some((c) => c.startsWith("oauth_state=") && !c.includes("Expires=Thu, 01 Jan 1970")));

  await refreshToken.create({ data: { usuarioId: "cliente", tokenHash: "sesion-vincular", expiresAt: new Date(Date.now() + 60_000) } });
  const acceso = jwt.sign({ sub: "cliente", email: "cliente@example.com", sid: "sesion-vincular" }, "fixture-secret", { expiresIn: "15m" });
  const conSesion = await request("/oauth/start?destino=vincular", { redirect: "manual", headers: { cookie: `access_token=${acceso}` } });
  assert.equal(conSesion.status, 302);
  assert.ok(conSesion.headers.getSetCookie().some((c) => c.startsWith("oauth_destino=vincular;")));

  // Al volver sin sesión (p. ej. se cerró entretanto) no se vincula nada.
  const vuelta = await request("/oauth/callback?code=x&state=s", { redirect: "manual",
    headers: { cookie: "oauth_destino=vincular; oauth_state=s; oauth_pkce=v" } });
  assert.equal(vuelta.headers.get("location"), "https://frontend.example/dashboard/perfil?oauth=sesion");
});
