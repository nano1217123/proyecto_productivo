import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { simulacionPagosHabilitada } from "../src/lib/pagosSimulacion.js";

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
    ["--import", "tsx", "-e", "await import('./src/config/wompi.ts'); console.log('cargada')"],
    { cwd: raiz, encoding: "utf8", env: { ...process.env, ...BASE_ENV, ...extra } });
  const produccion = cargar({ NODE_ENV: "production", PAGOS_SIMULACION: "true" });
  assert.notEqual(produccion.status, 0);
  assert.match(produccion.stderr, /PAGOS_SIMULACION=true no se admite con NODE_ENV=production/);
  const desarrollo = cargar({ NODE_ENV: "development", PAGOS_SIMULACION: "true" });
  assert.equal(desarrollo.status, 0, desarrollo.stderr);
  assert.match(desarrollo.stdout, /cargada/);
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
  assert.equal(simulacionPagosHabilitada(undefined, "development"), false);
  assert.equal(simulacionPagosHabilitada("", "development"), false);
  assert.equal(simulacionPagosHabilitada("1", "development"), false, "solo el valor explícito true");
  assert.equal(simulacionPagosHabilitada("TRUE", "development"), false);
  assert.equal(simulacionPagosHabilitada("true", "development"), true);
  assert.equal(simulacionPagosHabilitada(" true ", "test"), true);
  assert.equal(simulacionPagosHabilitada("false", "production"), false);
  assert.equal(simulacionPagosHabilitada(undefined, "production"), false);
  assert.throws(() => simulacionPagosHabilitada("true", "production"), /no se admite con NODE_ENV=production/);
});
