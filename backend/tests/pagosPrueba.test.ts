import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { decidirPagosParticularesPrueba, decidirPagosPrueba, MOTIVO_PARTICULAR_BASE_COMPARTIDA, MOTIVO_SIN_SEDE_DESIGNADA } from "../src/lib/pagosPrueba.js";
import { esSedeValida } from "../src/lib/sedes.js";

// Hosts con la forma real de Neon; las pruebas no se conectan a ninguno.
const ENSAYO = ["ep-nameless-grass-b57vjbs8"];
const LOCAL = ["postgresql://u@127.0.0.1:55432/x", "postgresql://u@localhost:55432/x"];
const COMPARTIDA = [
  "postgresql://u@ep-late-union-b576nhwr-pooler.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require",
  "postgresql://u@ep-late-union-b576nhwr.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require",
];
const ENSAYO_URLS = ["postgresql://u@ep-nameless-grass-b57vjbs8-pooler.c-7.us-east-2.aws.neon.tech/neondb"];

const BASE_ENV = {
  DATABASE_URL: "postgresql://x@127.0.0.1:1/x", DIRECT_URL: "postgresql://x@127.0.0.1:1/x", JWT_SECRET: "x",
  GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "x", GOOGLE_REDIRECT_URI: "http://127.0.0.1/x",
  CLOUDINARY_CLOUD_NAME: "x", CLOUDINARY_API_KEY: "x", CLOUDINARY_API_SECRET: "x", CLIENT_ORIGIN: "https://app.example",
  USD_COP_TASA: "4000", NODE_ENV: "test", PAGOS_SIMULACION: "",
  WOMPI_PUBLIC_KEY: "pub_test_x", WOMPI_INTEGRITY_SECRET: "test_integrity_x", WOMPI_EVENTS_SECRET: "test_events_x", WOMPI_PRIVATE_KEY: "prv_test_x",
};
Object.assign(process.env, BASE_ENV);

test("política de pagos de prueba: base aislada, compartida con y sin sede designada", () => {
  assert.deepEqual(decidirPagosPrueba(undefined, LOCAL, ENSAYO, esSedeValida), { tipo: "todas" });
  assert.deepEqual(decidirPagosPrueba("", ENSAYO_URLS, ENSAYO, esSedeValida), { tipo: "todas" });
  assert.deepEqual(decidirPagosPrueba(undefined, COMPARTIDA, ENSAYO, esSedeValida), { tipo: "ninguna", motivo: MOTIVO_SIN_SEDE_DESIGNADA });
  // Una URL compartida basta para considerar compartida la base.
  assert.equal(decidirPagosPrueba(undefined, [LOCAL[0], COMPARTIDA[1]], ENSAYO, esSedeValida).tipo, "ninguna");
  assert.deepEqual(decidirPagosPrueba(" fit-belen ", COMPARTIDA, ENSAYO, esSedeValida), { tipo: "una", sede: "fit-belen" });
  assert.deepEqual(decidirPagosPrueba("fit-belen", LOCAL, ENSAYO, esSedeValida), { tipo: "una", sede: "fit-belen" });
  assert.throws(() => decidirPagosPrueba("sede-inventada", COMPARTIDA, ENSAYO, esSedeValida), /no es una sede del catálogo/);
});

test("plan particular: pagos de prueba solo con una base aislada", () => {
  assert.equal(decidirPagosParticularesPrueba(LOCAL, ENSAYO), null);
  assert.equal(decidirPagosParticularesPrueba(ENSAYO_URLS, ENSAYO), null);
  assert.equal(decidirPagosParticularesPrueba(COMPARTIDA, ENSAYO), MOTIVO_PARTICULAR_BASE_COMPARTIDA);
  assert.equal(decidirPagosParticularesPrueba([LOCAL[0], COMPARTIDA[1]], ENSAYO), MOTIVO_PARTICULAR_BASE_COMPARTIDA);
  assert.equal(decidirPagosParticularesPrueba([undefined, undefined], ENSAYO), MOTIVO_PARTICULAR_BASE_COMPARTIDA, "falla cerrado");
});

test("la configuración rechaza llaves y API de producción y aplica la sede designada", () => {
  const raiz = fileURLToPath(new URL("..", import.meta.url));
  const cargar = (extra: Record<string, string>) => spawnSync(process.execPath,
    ["--import", "tsx", "-e", "const { wompiConfig } = await import('./src/config/wompi.ts'); console.log('politica=' + JSON.stringify(wompiConfig.pagosPrueba)); console.log('particular=' + JSON.stringify(wompiConfig.motivoParticularSinPruebas))"],
    { cwd: raiz, encoding: "utf8", env: { ...process.env, ...BASE_ENV, ...extra } });
  for (const [nombre, valor] of [["WOMPI_PUBLIC_KEY", "pub_prod_x"], ["WOMPI_PRIVATE_KEY", "prv_prod_x"],
    ["WOMPI_INTEGRITY_SECRET", "prod_integrity_x"], ["WOMPI_EVENTS_SECRET", "prod_events_x"]]) {
    const r = cargar({ [nombre]: valor });
    assert.notEqual(r.status, 0, nombre);
    assert.match(r.stderr, new RegExp(`${nombre} debe ser una llave de Sandbox`), nombre);
  }
  const api = cargar({ WOMPI_API_URL: "https://production.wompi.co/v1" });
  assert.notEqual(api.status, 0);
  assert.match(api.stderr, /WOMPI_API_URL apunta a producción/);

  const local = cargar({});
  assert.equal(local.status, 0, local.stderr);
  assert.match(local.stdout, /politica=\{"tipo":"todas"\}/);
  assert.match(local.stdout, /particular=null/);
  assert.match(local.stdout, /Pagos de prueba particulares: habilitados \(base aislada\)/);
  const compartida = cargar({ DATABASE_URL: COMPARTIDA[0], DIRECT_URL: COMPARTIDA[1] });
  assert.equal(compartida.status, 0, compartida.stderr);
  assert.match(compartida.stdout, /"tipo":"ninguna"/);
  assert.match(compartida.stdout, /Pagos de prueba de sede: ninguna sede \(base compartida sin WOMPI_SEDE_PRUEBAS\)/);
  const designada = cargar({ DATABASE_URL: COMPARTIDA[0], DIRECT_URL: COMPARTIDA[1], WOMPI_SEDE_PRUEBAS: "fit-belen" });
  assert.equal(designada.status, 0, designada.stderr);
  assert.match(designada.stdout, /politica=\{"tipo":"una","sede":"fit-belen"\}/);
  assert.match(designada.stdout, /particular="Los pagos de prueba de la suscripción personal están deshabilitados/);
  assert.match(designada.stdout, /Pagos de prueba particulares: deshabilitados \(base compartida\)/);
  const invalida = cargar({ WOMPI_SEDE_PRUEBAS: "sede-inventada" });
  assert.notEqual(invalida.status, 0);
  assert.match(invalida.stderr, /no es una sede del catálogo/);
});

test("con una sede designada, solo esa sede se ofrece, se cobra y recibe vigencia por Sandbox", async () => {
  const { createPagosService } = await import("../src/service/pagos.service.js");
  const { wompiConfig } = await import("../src/config/wompi.js");
  const llamadas: string[] = [];
  const intentoAjeno = { id: "p1", referencia: "jjgym-ajena", estado: "PENDIENTE", gymSlug: "jj-poblado", ambiente: "test",
    proveedor: "wompi", moneda: "COP", montoEnCentavos: 60_000_000, wompiTransaccionId: null, plan: "suscripcion_sede" };
  const repo = new Proxy({}, {
    get: (_t, nombre: string) => async (...args: unknown[]) => {
      llamadas.push(nombre);
      if (nombre === "findSuscripcionesSede" || nombre === "findUltimosIntentosSede") return new Map();
      if (nombre === "findSedesAdministradas") return ["jj-poblado", "fit-belen"];
      if (nombre === "administraSede") return true;
      if (nombre === "crearIntento") return { referencia: (args[0] as { referencia: string }).referencia, gym_slug: (args[0] as { gymSlug: string }).gymSlug, monto_en_centavos: 60_000_000 };
      if (nombre === "findIntentoConsultable") return { pago: { referencia: "jjgym-ajena", plan: "suscripcion_sede", gym_slug: "jj-poblado", estado: "PENDIENTE" }, usuarioId: "u" };
      if (nombre === "findIntentoPorReferencia") return intentoAjeno;
      return null;
    },
  }) as never;
  const aprobada = { id: "tx-1", reference: "jjgym-ajena", status: "APPROVED", amountInCents: 60_000_000, currency: "COP", finalizadaEn: new Date() };
  const config = { ...wompiConfig, publicKey: "pub_test_x", integritySecret: "test_integrity_x", privateKey: "prv_test_x", tasaUsdCop: "4000",
    pagosPrueba: { tipo: "una" as const, sede: "fit-belen" } };
  const servicio = createPagosService(repo, config, () => "jjgym-nueva", async () => aprobada as never, async () => [aprobada] as never);

  const opciones = await servicio.listarOpciones("u", "admin");
  assert.deepEqual(opciones.map((o) => [o.gym_slug, o.disponible, o.ambiente]), [["jj-poblado", false, "test"], ["fit-belen", true, "test"]]);
  assert.match(opciones[0].motivo_no_disponible!, /solo están habilitados para la sede de demostración \(Fit Lab Belén\)/);
  await assert.rejects(servicio.iniciarCheckoutWompi("u", undefined, "admin", { gymSlug: "jj-poblado", montoEnCentavos: 60_000_000 }),
    { statusCode: 403, message: /sede de demostración/ });
  // super_admin no inicia pagos ni ve opciones de pago.
  await assert.rejects(servicio.iniciarCheckoutWompi("u", undefined, "super_admin", { gymSlug: "fit-belen", montoEnCentavos: 60_000_000 }), { statusCode: 403 });
  await assert.rejects(servicio.listarOpciones("u", "super_admin"), { statusCode: 403 });
  assert.ok(!llamadas.includes("crearIntento"), "una sede no designada no crea intentos");
  const { checkoutUrl } = await servicio.iniciarCheckoutWompi("u", undefined, "admin", { gymSlug: "fit-belen", montoEnCentavos: 60_000_000 });
  assert.match(checkoutUrl, /^https:\/\/checkout\.wompi\.co\/p\/\?/);
  assert.ok(llamadas.includes("crearIntento"));

  // Un intento de otra sede (por ejemplo, creado antes) no recibe vigencia aunque Wompi lo apruebe.
  await assert.rejects(servicio.conciliarPago("u", "admin", { referencia: "jjgym-ajena" }), { statusCode: 409, message: /sede de demostración/ });
  await assert.rejects(servicio.conciliarPago("u", "super_admin", { referencia: "jjgym-ajena" }), { statusCode: 403 });
  assert.ok(!llamadas.includes("aplicarEstadoWompi"), "no se aplica ninguna aprobación a una sede no designada");

  // Base compartida sin sede designada: ninguna sede.
  const cerrado = createPagosService(repo, { ...config, pagosPrueba: { tipo: "ninguna" as const, motivo: "sin sede" } });
  assert.ok((await cerrado.listarOpciones("u", "admin")).every((o) => !o.disponible && o.motivo_no_disponible === "sin sede"));
  await assert.rejects(cerrado.iniciarCheckoutWompi("u", undefined, "admin", { gymSlug: "fit-belen", montoEnCentavos: 60_000_000 }), { statusCode: 403 });
});

test("con una base compartida, el plan particular no se ofrece, no se cobra y una aprobación previa no se aplica", async () => {
  const { createPagosService } = await import("../src/service/pagos.service.js");
  const { wompiConfig } = await import("../src/config/wompi.js");
  const llamadas: string[] = [];
  const intentoParticular = { id: "p2", referencia: "jjgym-personal", estado: "PENDIENTE", gymSlug: null, ambiente: "test",
    proveedor: "wompi", moneda: "COP", montoEnCentavos: 4_000_000, wompiTransaccionId: null, plan: "suscripcion_particular" };
  const repo = new Proxy({}, {
    get: (_t, nombre: string) => async () => {
      llamadas.push(nombre);
      if (nombre === "findIntentoConsultable") return { pago: { referencia: "jjgym-personal", plan: "suscripcion_particular", gym_slug: null, estado: "PENDIENTE" }, usuarioId: "u" };
      if (nombre === "findIntentoPorReferencia") return intentoParticular;
      return null;
    },
  }) as never;
  const aprobada = { id: "tx-2", reference: "jjgym-personal", status: "APPROVED", amountInCents: 4_000_000, currency: "COP", finalizadaEn: new Date() };
  const config = { ...wompiConfig, publicKey: "pub_test_x", integritySecret: "test_integrity_x", privateKey: "prv_test_x", tasaUsdCop: "4000",
    pagosPrueba: { tipo: "una" as const, sede: "fit-belen" }, motivoParticularSinPruebas: MOTIVO_PARTICULAR_BASE_COMPARTIDA };
  const servicio = createPagosService(repo, config, () => "jjgym-nueva", async () => aprobada as never, async () => [aprobada] as never);

  const [opcion] = await servicio.listarOpciones("u", "usuario_particular");
  assert.deepEqual([opcion.plan, opcion.disponible, opcion.motivo_no_disponible], ["suscripcion_particular", false, MOTIVO_PARTICULAR_BASE_COMPARTIDA]);
  await assert.rejects(servicio.iniciarCheckoutWompi("u", undefined, "usuario_particular", { gymSlug: null, montoEnCentavos: 4_000_000 }),
    { statusCode: 403, message: MOTIVO_PARTICULAR_BASE_COMPARTIDA });
  assert.ok(!llamadas.includes("crearIntento"), "el checkout bloqueado no crea intentos");
  await assert.rejects(servicio.conciliarPago("u", "usuario_particular", { referencia: "jjgym-personal" }), { statusCode: 409, message: MOTIVO_PARTICULAR_BASE_COMPARTIDA });
  assert.ok(!llamadas.includes("aplicarEstadoWompi") && !llamadas.includes("recuperarAprobacionWompi"), "no se aplica la aprobación");

  // En una base aislada el mismo plan sigue disponible.
  const aislado = createPagosService(repo, { ...config, motivoParticularSinPruebas: null });
  const [opcionAislada] = await aislado.listarOpciones("u", "usuario_particular");
  assert.deepEqual([opcionAislada.disponible, opcionAislada.motivo_no_disponible], [true, null]);
});
