import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { decidirSimulacionPagos } from "../src/lib/pagosSimulacion.js";

// Hosts con la forma real de Neon; las pruebas no se conectan a ninguno.
const ENSAYO = ["ep-nameless-grass-b57vjbs8"];
const LOCAL = ["postgresql://u@127.0.0.1:55432/x", "postgresql://u@127.0.0.1:55432/x"];
const NEON_ENSAYO_POOLER = "postgresql://u@ep-nameless-grass-b57vjbs8-pooler.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require";
const NEON_ENSAYO_DIRECTA = "postgresql://u@ep-nameless-grass-b57vjbs8.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require";
const NEON_COMPARTIDA_POOLER = "postgresql://u@ep-late-union-b576nhwr-pooler.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require";
const NEON_COMPARTIDA_DIRECTA = "postgresql://u@ep-late-union-b576nhwr.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require";

const BASE_ENV = {
  DATABASE_URL: "postgresql://x@127.0.0.1:1/x", DIRECT_URL: "postgresql://x@127.0.0.1:1/x", JWT_SECRET: "x",
  GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "x", GOOGLE_REDIRECT_URI: "http://127.0.0.1/x",
  CLOUDINARY_CLOUD_NAME: "x", CLOUDINARY_API_KEY: "x", CLOUDINARY_API_SECRET: "x", CLIENT_ORIGIN: "https://app.example",
  USD_COP_TASA: "4000",
};
Object.assign(process.env, BASE_ENV);

test("con NODE_ENV=production y PAGOS_SIMULACION=true la configuración de pagos no carga", () => {
  const raiz = fileURLToPath(new URL("..", import.meta.url));
  const cargar = (extra: Record<string, string>) => spawnSync(process.execPath,
    ["--import", "tsx", "-e", "const { wompiConfig } = await import('./src/config/wompi.ts'); console.log('simulacion=' + wompiConfig.simulacionHabilitada)"],
    { cwd: raiz, encoding: "utf8", env: { ...process.env, ...BASE_ENV, ...extra } });
  const produccion = cargar({ NODE_ENV: "production", PAGOS_SIMULACION: "true" });
  assert.notEqual(produccion.status, 0);
  assert.match(produccion.stderr, /PAGOS_SIMULACION=true no se admite con NODE_ENV=production/);
  const desarrollo = cargar({ NODE_ENV: "development", PAGOS_SIMULACION: "true" });
  assert.equal(desarrollo.status, 0, desarrollo.stderr);
  assert.match(desarrollo.stdout, /simulacion=true/);
  // Base compartida: el backend arranca, avisa y deja la simulación apagada.
  const compartida = cargar({ NODE_ENV: "development", PAGOS_SIMULACION: "true",
    DATABASE_URL: NEON_COMPARTIDA_POOLER, DIRECT_URL: NEON_COMPARTIDA_DIRECTA });
  assert.equal(compartida.status, 0, compartida.stderr);
  assert.match(compartida.stdout, /simulacion=false/);
  assert.match(compartida.stderr, /PAGOS_SIMULACION=true ignorado: la base ep-late-union-b576nhwr-pooler\S* es compartida/);
});

test("el servicio rechaza la simulación desactivada, otros roles y sedes ajenas", async () => {
  const { createPagosService } = await import("../src/service/pagos.service.js");
  const { wompiConfig } = await import("../src/config/wompi.js");
  const llamadas: string[] = [];
  const repo = new Proxy({}, {
    get: (_t, nombre: string) => async (...args: unknown[]) => {
      llamadas.push(nombre);
      if (nombre === "administraSede") return args[1] === "sede-propia";
      return null;
    },
  }) as never;
  const apagada = createPagosService(repo, { ...wompiConfig, simulacionHabilitada: false });
  await assert.rejects(apagada.simularPagoAprobado("u", "admin", { gymSlug: "sede-propia", referencia: null }), { statusCode: 404 });
  assert.equal(apagada.simulacionDisponible("admin"), false);

  const activa = createPagosService(repo, { ...wompiConfig, simulacionHabilitada: true });
  assert.equal(activa.simulacionDisponible("admin"), true);
  assert.equal(activa.simulacionDisponible("usuario_particular"), false);
  await assert.rejects(activa.simularPagoAprobado("u", "usuario_particular", { gymSlug: "sede-propia", referencia: null }), { statusCode: 403 });
  await assert.rejects(activa.simularPagoAprobado("u", "cliente", { gymSlug: "sede-propia", referencia: null }), { statusCode: 403 });
  await assert.rejects(activa.simularPagoAprobado("u", "admin", { gymSlug: "sede-ajena", referencia: null }), { statusCode: 403 });
  await assert.rejects(activa.simularPagoAprobado("u", "admin", { gymSlug: null, referencia: "sim-no-existe" }), { statusCode: 404 });
  assert.ok(!llamadas.includes("crearIntento"), "ningún rechazo crea un intento");
  assert.ok(!llamadas.includes("aplicarEstadoWompi"), "ningún rechazo aprueba nada");
});

test("la simulación solo se activa con PAGOS_SIMULACION=true y nunca en producción", () => {
  const habilitada = (valor: string | undefined, nodeEnv: string) => decidirSimulacionPagos(valor, nodeEnv, LOCAL, ENSAYO).habilitada;
  assert.equal(habilitada(undefined, "development"), false);
  assert.equal(habilitada("", "development"), false);
  assert.equal(habilitada("1", "development"), false, "solo el valor explícito true");
  assert.equal(habilitada("TRUE", "development"), false);
  assert.equal(habilitada("true", "development"), true);
  assert.equal(habilitada(" true ", "test"), true);
  assert.equal(habilitada("false", "production"), false);
  assert.equal(habilitada(undefined, "production"), false);
  assert.throws(() => decidirSimulacionPagos("true", "production", LOCAL, ENSAYO), /no se admite con NODE_ENV=production/);
});

test("con una base compartida la simulación queda deshabilitada aunque PAGOS_SIMULACION=true", () => {
  const decidir = (urls: (string | undefined)[]) => decidirSimulacionPagos("true", "development", urls, ENSAYO);
  // Bases aisladas: locales y la rama Neon de ensayo autorizada.
  assert.equal(decidir(LOCAL).habilitada, true);
  assert.equal(decidir(["postgresql://u@localhost:5432/x", "postgresql://u@[::1]:5432/x"]).habilitada, true);
  assert.equal(decidir([NEON_ENSAYO_POOLER, NEON_ENSAYO_DIRECTA]).habilitada, true);
  // Ramas compartidas de Neon (misma forma que backend/.env), otros hosts e imitaciones.
  for (const urls of [
    [NEON_COMPARTIDA_POOLER, NEON_COMPARTIDA_DIRECTA],
    [LOCAL[0], NEON_COMPARTIDA_DIRECTA],
    [NEON_ENSAYO_POOLER, NEON_COMPARTIDA_DIRECTA],
    ["postgresql://u@db.empresa.example:5432/x", LOCAL[1]],
    ["postgresql://u@ep-nameless-grass-b57vjbs8.evil.example/neondb", LOCAL[1]],
    ["postgresql://u@localhost.evil.example/x", LOCAL[1]],
    ["postgresql://u@ep-nameless-grass-b57vjbs8-otra.c-7.us-east-2.aws.neon.tech/neondb", LOCAL[1]],
    [undefined, LOCAL[1]],
    ["no es una url", LOCAL[1]],
  ]) {
    const d = decidir(urls);
    assert.equal(d.habilitada, false, JSON.stringify(urls));
    assert.match(d.motivo ?? "", /compartida/);
  }
  assert.match(decidir([NEON_COMPARTIDA_POOLER, NEON_COMPARTIDA_DIRECTA]).motivo!, /ep-late-union-b576nhwr-pooler/);
  // El motivo nombra el host, nunca la contraseña.
  assert.doesNotMatch(decidir(["postgresql://u:secreto@ep-late-union-b576nhwr.c-7.us-east-2.aws.neon.tech/neondb"]).motivo!, /secreto/);
});
