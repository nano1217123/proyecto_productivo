// Suscripción SaaS por sede de punta a punta sobre PostgreSQL aislado, con
// la API de Wompi simulada por HTTP. El backend real verifica cada
// transacción contra ese servidor con la llave privada de prueba.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createConnection } from "node:net";
import { after, before, test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { crearSesiones } from "./helpers/sesionPrueba.js";

const database = new URL(process.env.JJGYM_SUSCRIPCIONES_TEST_DATABASE ?? "");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/jjgym_suscripciones_test");
assert.ok(database.port);

// --- Wompi simulado ------------------------------------------------------
const LLAVE_PRIVADA = "prv_test_integracion";
type Tx = { id: string; reference: string; status: string; amount_in_cents: number; currency: string; finalized_at?: string };
const transacciones = new Map<string, Tx>();
const llamadasWompi: string[] = [];
// Error temporal de Wompi al buscar transacciones por referencia.
let fallarBusqueda = false;
const wompi = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://wompi.test");
  llamadasWompi.push(`${req.method} ${url.pathname}${url.search}`);
  const json = (status: number, body: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.headers.authorization !== `Bearer ${LLAVE_PRIVADA}`) return json(401, { error: "llave" });
  const porId = url.pathname.match(/^\/v1\/transactions\/([^/]+)$/);
  if (porId) {
    const tx = transacciones.get(decodeURIComponent(porId[1]));
    return tx ? json(200, { data: tx }) : json(404, { error: "NOT_FOUND" });
  }
  if (url.pathname === "/v1/transactions") {
    if (fallarBusqueda) return json(503, { error: "temporalmente no disponible" });
    const ref = url.searchParams.get("reference");
    return json(200, { data: [...transacciones.values()].filter((t) => t.reference === ref) });
  }
  json(404, {});
});
wompi.listen(0, "127.0.0.1");
await once(wompi, "listening");
const puertoWompi = (wompi.address() as { port: number }).port;

Object.assign(process.env, {
  DATABASE_URL: database.href,
  DIRECT_URL: database.href,
  JWT_SECRET: randomUUID(),
  GOOGLE_CLIENT_ID: "test", GOOGLE_CLIENT_SECRET: "test", GOOGLE_REDIRECT_URI: "http://127.0.0.1/test",
  CLOUDINARY_CLOUD_NAME: "test", CLOUDINARY_API_KEY: "test", CLOUDINARY_API_SECRET: "test",
  RESEND_API_KEY: "",
  WOMPI_PUBLIC_KEY: "pub_test_integracion",
  WOMPI_INTEGRITY_SECRET: "test_integrity_integracion",
  WOMPI_EVENTS_SECRET: "test_events_integracion",
  WOMPI_PRIVATE_KEY: LLAVE_PRIVADA,
  WOMPI_API_URL: `http://127.0.0.1:${puertoWompi}/v1`,
  WOMPI_REDIRECT_URL: "https://app.jjgym.example/dashboard/pagos/resultado",
  USD_COP_TASA: "4000",
  // «Simular pago aprobado» (solo desarrollo o ensayo).
  NODE_ENV: "test",
  PAGOS_SIMULACION: "true",
});

// Transporte de prueba para usar el cliente habitual con el PostgreSQL local.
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

const { default: app } = await import("../src/app.js");
const { prisma } = await import("../src/lib/prisma.js");
const { signAccessToken } = await import("../src/lib/tokens.js");
const acceso = crearSesiones(prisma, signAccessToken);
const { calcularChecksumEvento } = await import("../src/lib/wompi.js");
const { sumarMesCalendario, diaDelMesEnColombia } = await import("../src/lib/suscripcionSede.js");

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;

// --- Datos de prueba -----------------------------------------------------
const SEDE_P = "jj-poblado";
const SEDE_L = "power-laureles";
const SEDE_B = "fit-belen";
const MONTO_SEDE = 150_00 * 4000; // 150 USD × 4000 = 60.000.000 centavos = $600.000 COP
const MONTO_PARTICULAR = 10_00 * 4000;
const cuentas = {
  adminP: randomUUID(), adminP2: randomUUID(), adminP3: randomUUID(), adminL: randomUUID(), adminB: randomUUID(),
  particular: randomUUID(), cliente: randomUUID(), superAdmin: randomUUID(),
};
type Cuenta = keyof typeof cuentas;
const roles: Record<Cuenta, string> = {
  adminP: "admin", adminP2: "admin", adminP3: "admin", adminL: "admin", adminB: "admin", particular: "usuario_particular", cliente: "cliente", superAdmin: "super_admin",
};
const co = (local: string) => new Date(`${local}-05:00`);
const AHORA = Date.now();

async function api(method: string, path: string, cuenta: Cuenta | null, body?: unknown, headers: Record<string, string> = {}) {
  const id = cuenta ? cuentas[cuenta] : null;
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(id ? { Cookie: `access_token=${await acceso(id, `${id}@example.test`)}` } : {}),
      "Content-Type": "application/json", ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function esperar(status: number, p: Promise<{ status: number; body: any }>, contexto: string) {
  const r = await p;
  assert.equal(r.status, status, `${contexto}: ${JSON.stringify(r.body)}`);
  return r.body;
}

async function checkout(cuenta: Cuenta, gymSlug: string | null, monto = MONTO_SEDE) {
  const r = await esperar(201, api("POST", "/pagos/wompi/checkout", cuenta, { ...(gymSlug ? { gymSlug } : {}), montoEnCentavos: monto }), `checkout ${cuenta} ${gymSlug}`);
  return r as { pago: { referencia: string; monto_en_centavos: number; gym_slug: string | null }; checkoutUrl: string };
}

function transaccion(referencia: string, status: string, finalizadaEn: Date | null, extra: Partial<Tx> = {}): Tx {
  const tx: Tx = { id: `tx-${randomUUID()}`, reference: referencia, status, amount_in_cents: MONTO_SEDE, currency: "COP",
    ...(finalizadaEn ? { finalized_at: finalizadaEn.toISOString() } : {}), ...extra };
  transacciones.set(tx.id, tx);
  return tx;
}

let reloj = Math.floor(AHORA / 1000);
function evento(tx: Tx, opciones: { environment?: string; cambio?: Partial<Tx>; firmaMala?: boolean } = {}) {
  const transaction = { ...tx, ...(opciones.cambio ?? {}) };
  const ev = {
    event: "transaction.updated",
    data: { transaction },
    environment: opciones.environment ?? "test",
    signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum: "" },
    timestamp: ++reloj,
    sent_at: new Date().toISOString(),
  };
  ev.signature.checksum = opciones.firmaMala ? "0".repeat(64) : calcularChecksumEvento(ev as any, "test_events_integracion")!;
  return ev;
}
const webhook = (tx: Tx, opciones?: Parameters<typeof evento>[1]) => api("POST", "/pagos/wompi/webhook", null, evento(tx, opciones));

const pagoDb = (referencia: string) => prisma.pagoIntento.findUniqueOrThrow({ where: { referencia } });
const periodos = (gymSlug: string) => prisma.suscripcionSedePeriodo.findMany({ where: { gymSlug }, orderBy: { desde: "asc" } });
const vigencia = async (gymSlug: string) => (await prisma.suscripcionSede.findUnique({ where: { gymSlug } }))?.vigenteHasta ?? null;
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

async function limpiar() {
  await prisma.$executeRawUnsafe(`TRUNCATE suscripciones_sede_periodos, suscripciones_sede, pagos_transacciones_revision, pagos_intentos, admin_sedes CASCADE`);
  await prisma.usuario.deleteMany({ where: { idusuario: { in: Object.values(cuentas) } } });
}

before(async () => {
  // Neon usa la zona GMT. El adaptador de Prisma para Neon envía y lee las
  // fechas sin zona horaria, así que una base local con otra zona guarda
  // las fechas desplazadas aunque la aplicación las lea bien.
  const [{ zona }] = await prisma.$queryRaw<{ zona: string }[]>`SELECT current_setting('TimeZone') AS zona`;
  assert.ok(["GMT", "UTC", "Etc/UTC"].includes(zona),
    `La base de prueba usa la zona "${zona}". Ejecuta: ALTER DATABASE jjgym_suscripciones_test SET timezone TO 'GMT'`);
  await limpiar();
  await prisma.usuario.createMany({ data: (Object.keys(cuentas) as Cuenta[]).map((c) => ({
    idusuario: cuentas[c], nombres: "Prueba", apellidos: c, correo: `${cuentas[c]}@example.test`, tipoUsuario: roles[c],
  })) });
  await prisma.adminSede.createMany({ data: [
    { usuarioId: cuentas.adminP, gymSlug: SEDE_P }, { usuarioId: cuentas.adminP2, gymSlug: SEDE_P }, { usuarioId: cuentas.adminP3, gymSlug: SEDE_P },
    { usuarioId: cuentas.adminL, gymSlug: SEDE_L }, { usuarioId: cuentas.adminB, gymSlug: SEDE_B },
  ].map((d) => ({ ...d, id: randomUUID() })) });
});

after(async () => {
  server.close();
  wompi.close();
  try { await limpiar(); } finally { await prisma.$disconnect(); }
});

// La vigencia de la sede P se encadena a lo largo de los escenarios.
let esperadoP: Date;
let diaCorteP: number;
const siguienteP = () => (esperadoP = sumarMesCalendario(esperadoP, diaCorteP));

test("primer pago aprobado: activa la sede con un mes desde la aprobación y muestra $600.000", async () => {
  const opciones = (await esperar(200, api("GET", "/pagos/opciones", "adminP"), "opciones")).opciones;
  assert.equal(opciones.length, 1);
  assert.deepEqual([opciones[0].gym_slug, opciones[0].monto_en_centavos, opciones[0].tasa_usd_cop, opciones[0].suscripcion.estado, opciones[0].suscripcion.vigente_hasta],
    [SEDE_P, 60_000_000, "4000", "sin_suscripcion", null]);

  const { pago, checkoutUrl } = await checkout("adminP", SEDE_P);
  const url = new URL(checkoutUrl);
  assert.equal(url.searchParams.get("amount-in-cents"), "60000000");
  assert.equal(url.searchParams.get("currency"), "COP");
  assert.equal(url.searchParams.get("signature:integrity"),
    createHash("sha256").update(`${pago.referencia}60000000COPtest_integrity_integracion`).digest("hex"));
  assert.equal(new URL(url.searchParams.get("redirect-url")!).searchParams.get("referencia"), pago.referencia);
  assert.equal((await pagoDb(pago.referencia)).ambiente, "test");

  const aprobadoEn = new Date(AHORA - 60 * 60 * 1000);
  const tx = transaccion(pago.referencia, "APPROVED", aprobadoEn);
  assert.equal((await esperar(200, webhook(tx), "webhook")).resultado, "aplicado");

  diaCorteP = diaDelMesEnColombia(aprobadoEn);
  esperadoP = sumarMesCalendario(aprobadoEn, diaCorteP);
  const [p1] = await periodos(SEDE_P);
  assert.deepEqual([p1.tipo, iso(p1.desde), iso(p1.hasta), p1.wompiTransaccionId], ["activacion", iso(aprobadoEn), iso(esperadoP), tx.id]);
  assert.equal(iso(await vigencia(SEDE_P)), iso(esperadoP));

  const estado = (await esperar(200, api("GET", `/pagos/estado?referencia=${pago.referencia}`, "adminP"), "estado")).pago;
  assert.equal(estado.estado, "APROBADO");
  assert.deepEqual([estado.gym_slug, estado.suscripcion.estado, iso(estado.suscripcion.vigente_hasta), estado.suscripcion.periodo_pago.tipo],
    [SEDE_P, "activa", iso(esperadoP), "activacion"]);
  const despues = (await esperar(200, api("GET", "/pagos/opciones", "adminP"), "opciones")).opciones[0];
  assert.deepEqual([despues.suscripcion.estado, iso(despues.suscripcion.vigente_hasta)], ["activa", iso(esperadoP)]);

  // Eventos repetidos y conciliación posterior: no suman vigencia.
  assert.equal((await esperar(200, webhook(tx), "repetido")).resultado, "duplicado");
  assert.equal((await esperar(200, webhook(tx), "repetido 2")).resultado, "duplicado");
  const conciliado = await esperar(200, api("POST", "/pagos/conciliar", "adminP", { referencia: pago.referencia }), "conciliar");
  assert.equal(conciliado.conciliacion, "no_necesaria");
  assert.equal(conciliado.pago.suscripcion.periodo_pago.tipo, "activacion");
  assert.equal((await periodos(SEDE_P)).length, 1);
  assert.equal(iso(await vigencia(SEDE_P)), iso(esperadoP));
});

test("sede vencida: el nuevo pago cuenta desde la aprobación (reactivación)", async () => {
  const primero = await checkout("adminL", SEDE_L);
  const antiguo = co("2026-01-15T10:00:00");
  await esperar(200, webhook(transaccion(primero.pago.referencia, "APPROVED", antiguo)), "pago antiguo");
  assert.equal(iso(await vigencia(SEDE_L)), iso(co("2026-02-15T10:00:00")));
  // Lo guardado en PostgreSQL, leído sin Prisma, es la misma hora de Colombia.
  const [crudo] = await prisma.$queryRaw<{ local: string }[]>`
    SELECT to_char(vigente_hasta AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD HH24:MI') AS local
    FROM suscripciones_sede WHERE gym_slug = ${SEDE_L}`;
  assert.equal(crudo.local, "2026-02-15 10:00");
  const opcion = (await esperar(200, api("GET", "/pagos/opciones", "adminL"), "opciones L")).opciones[0];
  assert.equal(opcion.suscripcion.estado, "vencida");

  const segundo = await checkout("adminL", SEDE_L);
  const aprobadoEn = new Date(AHORA - 5 * 60 * 1000);
  await esperar(200, webhook(transaccion(segundo.pago.referencia, "APPROVED", aprobadoEn)), "reactivación");
  const [, p2] = await periodos(SEDE_L);
  const hasta = sumarMesCalendario(aprobadoEn, diaDelMesEnColombia(aprobadoEn));
  assert.deepEqual([p2.tipo, iso(p2.desde), iso(p2.hasta)], ["reactivacion", iso(aprobadoEn), iso(hasta)]);
  assert.equal(iso(await vigencia(SEDE_L)), iso(hasta));
});

test("renovación anticipada: cuenta desde el vencimiento actual y no toca otras sedes", async () => {
  const vigenciaL = iso(await vigencia(SEDE_L));
  const vencimientoAnterior = esperadoP;
  const { pago } = await checkout("adminP", SEDE_P);
  await esperar(200, webhook(transaccion(pago.referencia, "APPROVED", new Date(AHORA))), "renovación");
  siguienteP();
  const p = (await periodos(SEDE_P)).at(-1)!;
  assert.deepEqual([p.tipo, iso(p.desde), iso(p.hasta)], ["renovacion", iso(vencimientoAnterior), iso(esperadoP)]);
  assert.equal(iso(await vigencia(SEDE_P)), iso(esperadoP));
  assert.equal(iso(await vigencia(SEDE_L)), vigenciaL, "la otra sede conserva su vigencia");
});

test("finales de mes: aprobación el 31 de enero a las 23:30 de Colombia", async () => {
  const primero = await checkout("adminB", SEDE_B);
  await esperar(200, webhook(transaccion(primero.pago.referencia, "APPROVED", co("2027-01-31T23:30:00"))), "31 ene");
  assert.equal(iso(await vigencia(SEDE_B)), "2027-03-01T04:30:00.000Z", "vence el 28 feb 23:30 en Colombia");
  const segundo = await checkout("adminB", SEDE_B);
  await esperar(200, webhook(transaccion(segundo.pago.referencia, "APPROVED", co("2027-02-10T09:00:00"))), "renovación");
  const [p1, p2] = await periodos(SEDE_B);
  assert.equal(p1.tipo, "activacion");
  assert.deepEqual([p2.tipo, iso(p2.desde), iso(p2.hasta)], ["renovacion", "2027-03-01T04:30:00.000Z", "2027-04-01T04:30:00.000Z"],
    "conserva el día de corte 31: vence el 31 mar 23:30 en Colombia");
  assert.equal((await prisma.suscripcionSede.findUniqueOrThrow({ where: { gymSlug: SEDE_B } })).diaCorte, 31);
});

test("un administrador no puede consultar ni pagar una sede ajena", async () => {
  const { pago } = await checkout("adminP", SEDE_P);
  await esperar(404, api("GET", `/pagos/estado?referencia=${pago.referencia}`, "adminL"), "estado ajeno");
  await esperar(404, api("POST", "/pagos/conciliar", "adminL", { referencia: pago.referencia }), "conciliar ajeno");
  await esperar(403, api("POST", "/pagos/wompi/checkout", "adminL", { gymSlug: SEDE_P, montoEnCentavos: MONTO_SEDE }), "checkout ajeno");
  const opcionesL = (await esperar(200, api("GET", "/pagos/opciones", "adminL"), "opciones L")).opciones;
  assert.deepEqual(opcionesL.map((o: { gym_slug: string }) => o.gym_slug), [SEDE_L]);
  await esperar(403, api("GET", "/pagos/opciones", "cliente"), "cliente");
  await esperar(401, api("GET", "/pagos/opciones", null), "sin sesión");
  // Ese intento sigue pendiente: se usa en el escenario siguiente.
  pendienteP = pago.referencia;
});
let pendienteP = "";

test("pendiente, rechazado y error conservan la vigencia anterior", async () => {
  const antes = iso(await vigencia(SEDE_P));
  const cuantos = (await periodos(SEDE_P)).length;
  const pendiente = transaccion(pendienteP, "PENDING", null);
  await esperar(200, webhook(pendiente), "pendiente");
  assert.equal((await pagoDb(pendienteP)).estado, "PENDIENTE");
  const rechazada = { ...pendiente, status: "DECLINED", finalized_at: new Date(AHORA).toISOString() };
  transacciones.set(rechazada.id, rechazada);
  await esperar(200, webhook(rechazada), "rechazo");
  assert.equal((await pagoDb(pendienteP)).estado, "RECHAZADO");

  const conError = await checkout("adminP", SEDE_P);
  await esperar(200, webhook(transaccion(conError.pago.referencia, "ERROR", new Date(AHORA))), "error");
  assert.equal((await pagoDb(conError.pago.referencia)).estado, "ERROR");
  assert.equal((await periodos(SEDE_P)).length, cuantos);
  assert.equal(iso(await vigencia(SEDE_P)), antes);
});

test("datos que no coinciden con el intento no cambian nada", async () => {
  const { pago } = await checkout("adminP", SEDE_P);
  const antes = iso(await vigencia(SEDE_P));
  const tx = transaccion(pago.referencia, "APPROVED", new Date(AHORA));
  await esperar(409, webhook(tx, { cambio: { amount_in_cents: 1 } }), "importe del evento");
  await esperar(409, webhook(tx, { cambio: { currency: "USD" } }), "moneda del evento");
  await esperar(422, webhook(tx, { environment: "prod" }), "ambiente");
  await esperar(401, webhook(tx, { firmaMala: true }), "firma");
  await esperar(404, webhook(tx, { cambio: { reference: "jjgym-no-existe" } }), "referencia desconocida");
  // El evento coincide, pero la API de Wompi dice otra cosa.
  transacciones.set(tx.id, { ...tx, amount_in_cents: MONTO_SEDE + 100 });
  await esperar(409, webhook(tx), "importe verificado");
  transacciones.set(tx.id, { ...tx, reference: "jjgym-otra" });
  await esperar(409, webhook(tx), "referencia verificada");
  transacciones.set(tx.id, { ...tx, currency: "USD" });
  await esperar(409, webhook(tx), "moneda verificada");
  transacciones.delete(tx.id);
  await esperar(409, webhook(tx), "transacción inexistente en Wompi");
  // Intento de otro ambiente.
  await prisma.pagoIntento.update({ where: { referencia: pago.referencia }, data: { ambiente: "prod" } });
  transacciones.set(tx.id, tx);
  await esperar(422, webhook(tx), "intento de otro ambiente");
  await prisma.pagoIntento.update({ where: { referencia: pago.referencia }, data: { ambiente: "test" } });

  const fila = await pagoDb(pago.referencia);
  assert.deepEqual([fila.estado, fila.wompiTransaccionId], ["PENDIENTE", null]);
  assert.equal(iso(await vigencia(SEDE_P)), antes);
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pagoId: fila.id } }), 0);
  // Con los datos correctos, el mismo intento sí se aplica una vez.
  await esperar(200, webhook(tx), "datos correctos");
  siguienteP();
  assert.equal(iso(await vigencia(SEDE_P)), iso(esperadoP));
});

test("webhook y conciliación simultáneos conceden un solo período", async () => {
  const { pago } = await checkout("adminP2", SEDE_P);
  const tx = transaccion(pago.referencia, "APPROVED", new Date(AHORA));
  const [porWebhook, porConciliacion] = await Promise.all([
    webhook(tx),
    api("POST", "/pagos/conciliar", "adminP2", { referencia: pago.referencia }),
  ]);
  assert.equal(porWebhook.status, 200, JSON.stringify(porWebhook.body));
  assert.equal(porConciliacion.status, 200, JSON.stringify(porConciliacion.body));
  const resultados = [porWebhook.body.resultado, porConciliacion.body.conciliacion].sort();
  assert.ok(resultados.includes("aplicado"), `uno de los dos aplica: ${resultados}`);
  const fila = await pagoDb(pago.referencia);
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pagoId: fila.id } }), 1);
  siguienteP();
  assert.equal(iso(await vigencia(SEDE_P)), iso(esperadoP));
});

test("dos pagos distintos simultáneos de la misma sede: ninguna renovación se pierde", async () => {
  const a = await checkout("adminP", SEDE_P);
  const b = await checkout("adminP2", SEDE_P);
  const inicio = esperadoP;
  const resultados = await Promise.all([
    webhook(transaccion(a.pago.referencia, "APPROVED", new Date(AHORA))),
    webhook(transaccion(b.pago.referencia, "APPROVED", new Date(AHORA))),
  ]);
  assert.deepEqual(resultados.map((r) => [r.status, r.body.resultado]), [[200, "aplicado"], [200, "aplicado"]]);
  siguienteP();
  const intermedio = esperadoP;
  siguienteP();
  const ultimos = (await periodos(SEDE_P)).slice(-2);
  assert.deepEqual(ultimos.map((p) => [p.tipo, iso(p.desde), iso(p.hasta)]),
    [["renovacion", iso(inicio), iso(intermedio)], ["renovacion", iso(intermedio), iso(esperadoP)]]);
  assert.equal(iso(await vigencia(SEDE_P)), iso(esperadoP));
});

test("dos aprobaciones para una referencia: evidencia para revisión y un solo período", async () => {
  // Segunda aprobación después de la primera.
  const uno = await checkout("adminP2", SEDE_P);
  const primera = transaccion(uno.pago.referencia, "APPROVED", new Date(AHORA));
  await esperar(200, webhook(primera), "primera");
  siguienteP();
  const segunda = transaccion(uno.pago.referencia, "APPROVED", new Date(AHORA));
  await esperar(409, webhook(segunda), "segunda");
  await esperar(409, webhook(segunda), "segunda repetida");
  const filaUno = await pagoDb(uno.pago.referencia);
  assert.equal(filaUno.wompiTransaccionId, primera.id);
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pagoId: filaUno.id } }), 1);
  const revision = await prisma.pagoTransaccionRevision.findMany({ where: { pagoId: filaUno.id } });
  assert.deepEqual(revision.map((r) => [r.wompiTransaccionId, r.transaccionAplicadaId, r.motivo, r.origen]),
    [[segunda.id, primera.id, "segunda_aprobacion", "Webhook de Wompi"]]);

  // Dos aprobaciones que llegan a la vez mientras el intento está pendiente.
  const dos = await checkout("adminP2", SEDE_P);
  const a = transaccion(dos.pago.referencia, "APPROVED", new Date(AHORA));
  const b = transaccion(dos.pago.referencia, "APPROVED", new Date(AHORA));
  const estados = (await Promise.all([webhook(a), webhook(b)])).map((r) => r.status).sort();
  assert.deepEqual(estados, [200, 409]);
  siguienteP();
  const filaDos = await pagoDb(dos.pago.referencia);
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pagoId: filaDos.id } }), 1);
  const revDos = await prisma.pagoTransaccionRevision.findMany({ where: { pagoId: filaDos.id } });
  assert.equal(revDos.length, 1);
  assert.equal(revDos[0].transaccionAplicadaId, filaDos.wompiTransaccionId);

  // La conciliación ve dos aprobadas en la lista de Wompi.
  const tres = await checkout("adminP2", SEDE_P);
  transaccion(tres.pago.referencia, "APPROVED", new Date(AHORA));
  transaccion(tres.pago.referencia, "APPROVED", new Date(AHORA));
  const conc = await esperar(200, api("POST", "/pagos/conciliar", "adminP2", { referencia: tres.pago.referencia }), "conciliar dos aprobadas");
  assert.equal(conc.conciliacion, "aplicado");
  siguienteP();
  const filaTres = await pagoDb(tres.pago.referencia);
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pagoId: filaTres.id } }), 1);
  const revTres = await prisma.pagoTransaccionRevision.findMany({ where: { pagoId: filaTres.id } });
  assert.deepEqual(revTres.map((r) => [r.origen, r.transaccionAplicadaId]), [["Conciliación de Wompi", filaTres.wompiTransaccionId]]);
  assert.equal(iso(await vigencia(SEDE_P)), iso(esperadoP));
});

test("reintento aprobado tras un rechazo concede vigencia una vez; una anulación posterior no la cambia", async () => {
  const { pago } = await checkout("adminB", SEDE_B);
  const antes = await vigencia(SEDE_B);
  await esperar(200, webhook(transaccion(pago.referencia, "DECLINED", new Date(AHORA))), "rechazo");
  const aprobada = transaccion(pago.referencia, "APPROVED", new Date(AHORA));
  assert.equal((await esperar(200, webhook(aprobada), "reintento")).resultado, "aplicado");
  const fila = await pagoDb(pago.referencia);
  assert.deepEqual([fila.estado, fila.wompiTransaccionId], ["APROBADO", aprobada.id]);
  const vence = sumarMesCalendario(antes!, 31);
  assert.equal(iso(await vigencia(SEDE_B)), iso(vence));
  // Anulación (VOIDED) después de aprobar: el intento queda ANULADO y la
  // vigencia no cambia (caso pendiente de política, ver documentación).
  const anulada = { ...aprobada, status: "VOIDED" };
  transacciones.set(aprobada.id, anulada);
  await esperar(200, webhook(anulada), "anulación");
  assert.equal((await pagoDb(pago.referencia)).estado, "ANULADO");
  assert.equal(iso(await vigencia(SEDE_B)), iso(vence));
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pagoId: fila.id } }), 1);
});

test("el flujo del usuario particular no cambia", async () => {
  const antes = await prisma.suscripcionSedePeriodo.count();
  const opciones = (await esperar(200, api("GET", "/pagos/opciones", "particular"), "opciones")).opciones;
  assert.deepEqual(opciones.map((o: Record<string, unknown>) => [o.plan, o.gym_slug, o.monto_en_centavos, "suscripcion" in o]),
    [["suscripcion_particular", null, MONTO_PARTICULAR, false]]);
  await esperar(400, api("POST", "/pagos/wompi/checkout", "particular", { gymSlug: SEDE_P, montoEnCentavos: MONTO_PARTICULAR }), "particular con sede");
  const { pago } = await checkout("particular", null, MONTO_PARTICULAR);
  assert.equal(pago.gym_slug, null);
  const tx = transaccion(pago.referencia, "APPROVED", new Date(AHORA), { amount_in_cents: MONTO_PARTICULAR });
  assert.equal((await esperar(200, webhook(tx), "webhook particular")).resultado, "aplicado");
  const estado = (await esperar(200, api("GET", `/pagos/estado?referencia=${pago.referencia}`, "particular"), "estado")).pago;
  assert.equal(estado.estado, "APROBADO");
  assert.equal("suscripcion" in estado, false);
  await esperar(404, api("GET", `/pagos/estado?referencia=${pago.referencia}`, "adminP"), "un admin no ve pagos particulares");
  assert.equal(await prisma.suscripcionSedePeriodo.count(), antes);
});

test("base compartida con fit-belen: el plan particular de Sandbox no se cobra ni se aprueba; Fit Lab Belén sí", async () => {
  // Mismo PostgreSQL y mismo Wompi simulado, pero con la configuración que
  // tendría el backend publicado (base compartida, WOMPI_SEDE_PRUEBAS=fit-belen).
  const { createPagosService } = await import("../src/service/pagos.service.js");
  const { pagosRepository } = await import("../src/repositories/pagos.repository.js");
  const { wompiConfig } = await import("../src/config/wompi.js");
  const { MOTIVO_PARTICULAR_BASE_COMPARTIDA } = await import("../src/lib/pagosPrueba.js");
  assert.equal(wompiConfig.motivoParticularSinPruebas, null, "esta base es aislada");
  const compartido = createPagosService(pagosRepository, {
    ...wompiConfig, pagosPrueba: { tipo: "una", sede: SEDE_B }, motivoParticularSinPruebas: MOTIVO_PARTICULAR_BASE_COMPARTIDA,
  });
  const aprobadosPersonales = () => prisma.pagoIntento.count({ where: { usuarioId: cuentas.particular, plan: "suscripcion_particular", estado: "APROBADO" } });
  const intentosPersonales = () => prisma.pagoIntento.count({ where: { usuarioId: cuentas.particular } });

  // Un intento particular creado antes (con la base aislada) que Wompi aprueba después.
  const { pago: anterior } = await checkout("particular", null, MONTO_PARTICULAR);
  const tx = transaccion(anterior.referencia, "APPROVED", new Date(AHORA), { amount_in_cents: MONTO_PARTICULAR });
  const [intentosAntes, aprobadosAntes] = [await intentosPersonales(), await aprobadosPersonales()];

  // Opción no disponible y checkout 403 sin crear intentos.
  const [opcion] = await compartido.listarOpciones(cuentas.particular, "usuario_particular");
  assert.deepEqual([opcion.disponible, opcion.motivo_no_disponible], [false, MOTIVO_PARTICULAR_BASE_COMPARTIDA]);
  await assert.rejects(compartido.iniciarCheckoutWompi(cuentas.particular, undefined, "usuario_particular", { gymSlug: null, montoEnCentavos: MONTO_PARTICULAR }),
    { statusCode: 403, message: MOTIVO_PARTICULAR_BASE_COMPARTIDA });
  assert.equal(await intentosPersonales(), intentosAntes, "el checkout bloqueado no crea un intento");

  // El webhook y la conciliación rechazan la aprobación con 409 y no cambian nada.
  const consultasAntes = llamadasWompi.length;
  await assert.rejects(compartido.procesarEventoWompi(evento(tx) as never), { statusCode: 409, message: MOTIVO_PARTICULAR_BASE_COMPARTIDA });
  await assert.rejects(compartido.conciliarPago(cuentas.particular, "usuario_particular", { referencia: anterior.referencia }),
    { statusCode: 409, message: MOTIVO_PARTICULAR_BASE_COMPARTIDA });
  const sigue = await pagoDb(anterior.referencia);
  assert.deepEqual([sigue.estado, sigue.wompiTransaccionId, sigue.wompiEventoEn], ["PENDIENTE", null, null], "el intento no pasa a APROBADO");
  assert.equal(await aprobadosPersonales(), aprobadosAntes, "el contador de pagos personales aprobados no aumenta");
  assert.ok(llamadasWompi.slice(consultasAntes).every((l) => l.startsWith("GET /v1/transactions?")), "el webhook no llega a consultar la transacción");

  // Fit Lab Belén sigue admitiendo pagos de prueba con esa configuración.
  const periodosB = (await periodos(SEDE_B)).length;
  const opcionB = (await compartido.listarOpciones(cuentas.adminB, "admin")).find((o) => o.gym_slug === SEDE_B)!;
  assert.deepEqual([opcionB.disponible, opcionB.motivo_no_disponible], [true, null]);
  const { pago: pagoB } = await compartido.iniciarCheckoutWompi(cuentas.adminB, undefined, "admin", { gymSlug: SEDE_B, montoEnCentavos: MONTO_SEDE });
  const txB = transaccion(pagoB.referencia, "APPROVED", new Date(AHORA));
  assert.equal((await compartido.procesarEventoWompi(evento(txB) as never)).resultado, "aplicado");
  assert.equal((await pagoDb(pagoB.referencia)).estado, "APROBADO");
  assert.equal((await periodos(SEDE_B)).length, periodosB + 1, "Fit Lab Belén recibe un período");

  // Con la base aislada (configuración real de esta prueba) el mismo intento particular sí se aprueba.
  assert.equal((await esperar(200, webhook(tx), "webhook particular en base aislada")).resultado, "aplicado");
  assert.equal((await pagoDb(anterior.referencia)).estado, "APROBADO");
  assert.equal(await aprobadosPersonales(), aprobadosAntes + 1);
});

test("simular pago aprobado (solo super_admin): misma lógica que Wompi y reprocesar la referencia no suma otro mes", async () => {
  const simular = (cuenta: Cuenta | null, body: unknown) => api("POST", "/pagos/simulacion/aprobar", cuenta, body);
  // El panel de pagos ya no anuncia la simulación a nadie.
  for (const cuenta of ["adminL", "particular"] as const) {
    assert.equal("simulacion" in (await esperar(200, api("GET", "/pagos/opciones", cuenta), `opciones ${cuenta}`)), false);
  }
  // Estado de la simulación: todas las sedes del catálogo.
  const estado = await esperar(200, api("GET", "/pagos/simulacion", "superAdmin"), "estado de la simulación");
  assert.deepEqual(estado.sedes.map((s: { gym_slug: string }) => s.gym_slug), [SEDE_P, SEDE_L, SEDE_B]);
  assert.equal(iso(estado.sedes.find((s: { gym_slug: string }) => s.gym_slug === SEDE_L).suscripcion.vigente_hasta), iso(await vigencia(SEDE_L)));
  for (const cuenta of ["adminL", "particular", "cliente"] as const) {
    await esperar(403, api("GET", "/pagos/simulacion", cuenta), `estado como ${cuenta}`);
  }

  const sede = await prisma.suscripcionSede.findUniqueOrThrow({ where: { gymSlug: SEDE_L } });
  const esperado = sumarMesCalendario(sede.vigenteHasta!, sede.diaCorte!);
  const otrasAntes = [iso(await vigencia(SEDE_P)), iso(await vigencia(SEDE_B))];

  // Pago simulado nuevo por el super_admin.
  const primero = await esperar(200, simular("superAdmin", { gymSlug: SEDE_L }), "simular");
  assert.equal(primero.resultado, "aplicado");
  const ref = primero.pago.referencia as string;
  assert.match(ref, /^sim-jjgym-/);
  assert.deepEqual([primero.pago.estado, primero.pago.gym_slug, primero.pago.monto_en_centavos], ["APROBADO", SEDE_L, MONTO_SEDE]);
  assert.deepEqual([primero.pago.suscripcion.estado, iso(primero.pago.suscripcion.vigente_hasta), primero.pago.suscripcion.periodo_pago.tipo],
    ["activa", iso(esperado), "renovacion"]);
  const fila = await pagoDb(ref);
  assert.deepEqual([fila.proveedor, fila.ambiente, fila.estado, fila.usuarioId], ["simulacion", "test", "APROBADO", cuentas.superAdmin]);
  assert.match(fila.wompiTransaccionId!, /^sim-/);
  assert.deepEqual([iso(await vigencia(SEDE_P)), iso(await vigencia(SEDE_B))], otrasAntes, "solo cambia la sede elegida");

  // Reprocesar la misma referencia: una vez y tres a la vez.
  const repetido = await esperar(200, simular("superAdmin", { referencia: ref }), "reprocesar");
  assert.equal(repetido.resultado, "duplicado");
  const concurrentes = await Promise.all([1, 2, 3].map(() => simular("superAdmin", { referencia: ref })));
  assert.deepEqual(concurrentes.map((r) => [r.status, r.body.resultado]), [[200, "duplicado"], [200, "duplicado"], [200, "duplicado"]]);
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pagoId: fila.id } }), 1);
  assert.equal(iso(await vigencia(SEDE_L)), iso(esperado), "reprocesar no añade otro mes");
  assert.equal((await pagoDb(ref)).wompiTransaccionId, fila.wompiTransaccionId);

  // Un pago simulado no admite transacciones de Wompi.
  await esperar(409, webhook(transaccion(ref, "APPROVED", new Date(AHORA))), "webhook sobre un pago simulado");
  assert.equal(iso(await vigencia(SEDE_L)), iso(esperado));

  // Otros roles, aunque llamen directamente al endpoint (con su propia sede o un pago existente).
  await esperar(403, simular("adminL", { gymSlug: SEDE_L }), "admin con su sede");
  await esperar(403, simular("adminL", { referencia: ref }), "admin reprocesando");
  await esperar(403, simular("particular", { gymSlug: SEDE_L }), "particular");
  await esperar(403, simular("cliente", { gymSlug: SEDE_L }), "cliente");
  await esperar(401, simular(null, { gymSlug: SEDE_L }), "sin sesión");
  assert.equal(iso(await vigencia(SEDE_L)), iso(esperado), "ningún rechazo cambia la vigencia");

  // Validación de la sede y del cuerpo.
  const noExiste = await simular("superAdmin", { gymSlug: "sede-inexistente" });
  assert.deepEqual([noExiste.status, noExiste.body.message], [404, "La sede no existe."]);
  const { pago: real } = await checkout("adminL", SEDE_L);
  await esperar(404, simular("superAdmin", { referencia: real.referencia }), "un intento real de Wompi no se simula");
  await esperar(400, simular("superAdmin", { gymSlug: SEDE_L, referencia: ref }), "los dos campos");
  await esperar(400, simular("superAdmin", {}), "sin campos");
  await esperar(400, simular("superAdmin", { gymSlug: SEDE_L, montoEnCentavos: 1 }), "campos extra");
  assert.equal((await pagoDb(real.referencia)).estado, "PENDIENTE", "el intento real no cambia");

  // Dos pagos simulados distintos a la vez: dos meses encadenados.
  const dobles = await Promise.all([simular("superAdmin", { gymSlug: SEDE_L }), simular("superAdmin", { gymSlug: SEDE_L })]);
  assert.deepEqual(dobles.map((r) => [r.status, r.body.resultado]), [[200, "aplicado"], [200, "aplicado"]]);
  assert.equal(iso(await vigencia(SEDE_L)), iso(sumarMesCalendario(sumarMesCalendario(esperado, sede.diaCorte!), sede.diaCorte!)));
});

test("página de resultado: consultar y conciliar el mismo intento no crea pagos y solo lo ven admins de su sede", async () => {
  const { pago } = await checkout("adminP", SEDE_P);
  const ref = pago.referencia;
  const estado = (cuenta: Cuenta) => api("GET", `/pagos/estado?referencia=${ref}`, cuenta);
  const conciliar = (cuenta: Cuenta) => api("POST", "/pagos/conciliar", cuenta, { referencia: ref });
  const intentos = () => prisma.pagoIntento.count();

  // Checkout abierto y cerrado sin pagar: PENDIENTE sin transacción.
  const inicial = (await esperar(200, estado("adminP"), "estado inicial")).pago;
  assert.deepEqual([inicial.estado, inicial.transaccion_registrada], ["PENDIENTE", false]);
  assert.equal("wompi_transaccion_id" in inicial, false, "no expone el id de la transacción");

  // La página consulta y concilia varias veces: nunca crea otro intento.
  const antes = await intentos();
  for (let i = 0; i < 3; i++) await esperar(200, estado("adminP"), `estado ${i}`);
  assert.equal((await esperar(200, conciliar("adminP"), "conciliar sin transacciones")).conciliacion, "sin_cambios");
  assert.equal((await esperar(200, conciliar("adminP"), "conciliar otra vez")).conciliacion, "en_espera");
  assert.equal((await esperar(200, estado("adminP2"), "otro admin de la misma sede")).pago.referencia, ref);
  assert.equal(await intentos(), antes, "consultar no crea pagos");

  // Otras sedes y otros roles no ven el intento (404, sin revelar que existe).
  for (const cuenta of ["adminL", "adminB", "particular"] as const) {
    await esperar(404, estado(cuenta), `estado como ${cuenta}`);
    await esperar(404, conciliar(cuenta), `conciliar como ${cuenta}`);
  }
  await esperar(403, estado("cliente"), "cliente");

  // Wompi registra una transacción pendiente y después la rechaza.
  const tx = transaccion(ref, "PENDING", null);
  await esperar(200, webhook(tx), "pendiente");
  assert.deepEqual(((await esperar(200, estado("adminP"), "pendiente con transacción")).pago as { estado: string; transaccion_registrada: boolean }).transaccion_registrada, true);
  const rechazada = { ...tx, status: "DECLINED", finalized_at: new Date(AHORA).toISOString() };
  transacciones.set(tx.id, rechazada);
  await esperar(200, webhook(rechazada), "rechazo");
  const final = (await esperar(200, estado("adminP"), "rechazado")).pago;
  assert.deepEqual([final.estado, final.transaccion_registrada], ["RECHAZADO", true]);
  assert.equal(await intentos(), antes, "el rechazo tampoco crea pagos");
});

test("resultado incierto: aprobación con webhook retrasado y error temporal al conciliar", async () => {
  const conciliar = (cuenta: Cuenta, referencia: string) => api("POST", "/pagos/conciliar", cuenta, { referencia });
  const estado = async (cuenta: Cuenta, referencia: string) =>
    (await esperar(200, api("GET", `/pagos/estado?referencia=${referencia}`, cuenta), `estado ${referencia}`)).pago;
  const intentos = () => prisma.pagoIntento.count();

  // 1. Wompi ya aprobó, pero el webhook no ha llegado.
  const aprobado = (await checkout("adminB", SEDE_B)).pago.referencia;
  const sedeB = await prisma.suscripcionSede.findUniqueOrThrow({ where: { gymSlug: SEDE_B } });
  const txAprobada = transaccion(aprobado, "APPROVED", new Date(AHORA));
  const antes = await intentos();
  const sinConfirmar = await estado("adminB", aprobado);
  assert.deepEqual([sinConfirmar.estado, sinConfirmar.transaccion_registrada], ["PENDIENTE", false], "sin webhook, el intento sigue sin transacción");
  const conciliado = await esperar(200, conciliar("adminB", aprobado), "conciliar aprobación retrasada");
  assert.deepEqual([conciliado.conciliacion, conciliado.pago.estado, conciliado.pago.transaccion_registrada, conciliado.puede_reintentar],
    ["aplicado", "APROBADO", true, false]);
  assert.equal(iso(await vigencia(SEDE_B)), iso(sumarMesCalendario(sedeB.vigenteHasta!, sedeB.diaCorte!)), "un mes, una vez");
  assert.equal((await esperar(200, webhook(txAprobada), "webhook retrasado")).resultado, "duplicado");
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pago: { referencia: aprobado } } }), 1);
  assert.equal(await intentos(), antes, "conciliar no crea pagos");

  // 2. Error temporal de Wompi al conciliar: sigue incierto y se puede reintentar enseguida.
  const conError = (await checkout("adminL", SEDE_L)).pago.referencia;
  fallarBusqueda = true;
  const fallo = await conciliar("adminL", conError);
  assert.equal(fallo.status, 502, JSON.stringify(fallo.body));
  const trasFallo = await estado("adminL", conError);
  assert.deepEqual([trasFallo.estado, trasFallo.transaccion_registrada], ["PENDIENTE", false]);
  fallarBusqueda = false;
  const recuperada = await esperar(200, conciliar("adminL", conError), "conciliar tras el error");
  assert.deepEqual([recuperada.conciliacion, recuperada.puede_reintentar], ["sin_cambios", true], "Wompi confirma que no hay pago: se puede reintentar");
  assert.equal((await esperar(200, conciliar("adminL", conError), "conciliar enseguida")).puede_reintentar, false, "en_espera no confirma nada");

  // 3. Transacción PENDING en Wompi sin webhook: se registra y no se puede reintentar.
  const pendiente = (await checkout("adminP2", SEDE_P)).pago.referencia;
  transaccion(pendiente, "PENDING", null);
  const conPendiente = await esperar(200, conciliar("adminP2", pendiente), "conciliar pendiente");
  assert.deepEqual([conPendiente.conciliacion, conPendiente.pago.estado, conPendiente.pago.transaccion_registrada, conPendiente.puede_reintentar],
    ["aplicado", "PENDIENTE", true, false]);

  // 4. Rechazado sin otras transacciones: la conciliación confirma el cierre.
  const rechazado = (await checkout("adminB", SEDE_B)).pago.referencia;
  await esperar(200, webhook(transaccion(rechazado, "DECLINED", new Date(AHORA))), "rechazo");
  const cierre = await esperar(200, conciliar("adminB", rechazado), "conciliar rechazo");
  assert.deepEqual([cierre.pago.estado, cierre.puede_reintentar], ["RECHAZADO", true]);
  assert.equal(await intentos(), antes + 3, "solo los checkouts crearon intentos");
});

test("la base impide conceder dos veces el mismo pago o usar otra sede u otro plan", async () => {
  const [periodo] = await periodos(SEDE_P);
  const duplicado = prisma.$executeRawUnsafe(
    `INSERT INTO suscripciones_sede_periodos (id, gym_slug, pago_id, wompi_transaccion_id, tipo, aprobado_en, desde, hasta)
     VALUES ($1::uuid, $2, $3::uuid, 'tx-x', 'renovacion', now(), now() + interval '10 years', now() + interval '11 years')`,
    randomUUID(), SEDE_P, periodo.pagoId);
  await assert.rejects(duplicado, /suscripciones_sede_periodos_pago_id_key|unique/i);
  const otraSede = prisma.$executeRawUnsafe(
    `INSERT INTO suscripciones_sede_periodos (id, gym_slug, pago_id, wompi_transaccion_id, tipo, aprobado_en, desde, hasta)
     VALUES ($1::uuid, $2, $3::uuid, 'tx-y', 'renovacion', now(), now() + interval '20 years', now() + interval '21 years')`,
    randomUUID(), SEDE_L, randomUUID());
  await assert.rejects(otraSede, /foreign key|suscripciones_sede_periodos_pago_fkey/i);
  const particular = await prisma.pagoIntento.findFirstOrThrow({ where: { plan: "suscripcion_particular" } });
  const plan = prisma.$executeRawUnsafe(
    `INSERT INTO suscripciones_sede_periodos (id, gym_slug, pago_id, wompi_transaccion_id, tipo, aprobado_en, desde, hasta)
     VALUES ($1::uuid, $2, $3::uuid, 'tx-z', 'activacion', now(), now() + interval '30 years', now() + interval '31 years')`,
    randomUUID(), SEDE_P, particular.id);
  await assert.rejects(plan, /foreign key|suscripciones_sede_periodos_pago_fkey/i);
  // Ninguna consulta a Wompi usó otra llave ni otra ruta.
  assert.ok(llamadasWompi.length > 0 && llamadasWompi.every((l) => l.startsWith("GET /v1/transactions")));
});


test("el admin paga y consulta solo su sede; el super_admin no puede iniciar, consultar ni conciliar pagos", async () => {
  const sedes = [SEDE_P, SEDE_L, SEDE_B];
  const vigencias = async () => Object.fromEntries(await Promise.all(sedes.map(async (s) => [s, iso(await vigencia(s))])));
  const opcionB = async () => (await esperar(200, api("GET", "/pagos/opciones", "adminB"), "opciones adminB")).opciones;

  // Opciones del admin: solo su sede, plan de sede, 150 USD y $600.000 COP de prueba.
  const opciones = await opcionB();
  assert.deepEqual(opciones.map((o: Record<string, unknown>) => [o.plan, o.gym_slug, o.precio_usd_centavos, o.monto_en_centavos, o.disponible, o.ambiente]),
    [["suscripcion_sede", SEDE_B, 150_00, MONTO_SEDE, true, "test"]]);

  // Otra sede: no puede pagarla ni ver o conciliar sus pagos.
  const ajeno = (await checkout("adminP", SEDE_P)).pago.referencia;
  const intentosAntes = await prisma.pagoIntento.count();
  await esperar(403, api("POST", "/pagos/wompi/checkout", "adminB", { gymSlug: SEDE_P, montoEnCentavos: MONTO_SEDE }), "admin en sede ajena");
  await esperar(404, api("GET", `/pagos/estado?referencia=${ajeno}`, "adminB"), "estado de sede ajena");
  await esperar(404, api("POST", "/pagos/conciliar", "adminB", { referencia: ajeno }), "conciliar sede ajena");

  // super_admin: sin acciones de pago (403 en opciones, checkout, estado y conciliación).
  await esperar(403, api("GET", "/pagos/opciones", "superAdmin"), "opciones super_admin");
  await esperar(403, api("POST", "/pagos/wompi/checkout", "superAdmin", { gymSlug: SEDE_B, montoEnCentavos: MONTO_SEDE }), "checkout super_admin");
  await esperar(403, api("GET", `/pagos/estado?referencia=${ajeno}`, "superAdmin"), "estado super_admin");
  await esperar(403, api("POST", "/pagos/conciliar", "superAdmin", { referencia: ajeno }), "conciliar super_admin");
  assert.equal(await prisma.pagoIntento.count(), intentosAntes, "los rechazos no crean intentos");

  // Checkout firmado de su sede: un intento PENDIENTE a nombre del admin.
  const antes = await vigencias();
  const periodosAntes = (await periodos(SEDE_B)).length;
  const { pago, checkoutUrl } = await checkout("adminB", SEDE_B);
  const ref = pago.referencia;
  const url = new URL(checkoutUrl);
  assert.deepEqual([url.searchParams.get("amount-in-cents"), url.searchParams.get("currency"), url.searchParams.get("public-key")],
    ["60000000", "COP", "pub_test_integracion"]);
  const fila = await pagoDb(ref);
  assert.deepEqual([fila.plan, fila.gymSlug, fila.estado, fila.proveedor, fila.ambiente, fila.usuarioId],
    ["suscripcion_sede", SEDE_B, "PENDIENTE", "wompi", "test", cuentas.adminB]);

  // «Consultar último pago» desde su tarjeta: el intento aparece en /opciones y conciliarlo sin transacción no cambia nada.
  const pendiente = (await opcionB())[0].ultimo_pago;
  assert.deepEqual([pendiente.referencia, pendiente.estado, pendiente.transaccion_registrada], [ref, "PENDIENTE", false]);
  assert.equal("wompi_transaccion_id" in pendiente, false);
  const sinTx = await esperar(200, api("POST", "/pagos/conciliar", "adminB", { referencia: ref }), "consulta sin transacción");
  assert.deepEqual([sinTx.conciliacion, sinTx.pago.estado, sinTx.puede_reintentar], ["sin_cambios", "PENDIENTE", true]);
  assert.deepEqual(await vigencias(), antes);

  // Aprobación verificada: solo su sede, un período; repetir no suma.
  const tx = transaccion(ref, "APPROVED", new Date(AHORA));
  assert.equal((await esperar(200, webhook(tx), "webhook aprobado")).resultado, "aplicado");
  assert.equal((await esperar(200, webhook(tx), "webhook repetido")).resultado, "duplicado");
  assert.equal((await esperar(200, api("POST", "/pagos/conciliar", "adminB", { referencia: ref }), "consulta repetida")).conciliacion, "no_necesaria");
  const despues = await vigencias();
  assert.deepEqual({ ...despues, [SEDE_B]: null }, { ...antes, [SEDE_B]: null }, "las otras sedes no cambian");
  assert.ok(despues[SEDE_B] && (!antes[SEDE_B] || despues[SEDE_B]! > antes[SEDE_B]!));
  assert.equal((await periodos(SEDE_B)).length, periodosAntes + 1, "un solo período por pago");
  const aprobado = (await opcionB())[0];
  assert.deepEqual([aprobado.ultimo_pago.referencia, aprobado.ultimo_pago.estado, iso(aprobado.suscripcion.vigente_hasta)], [ref, "APROBADO", despues[SEDE_B]]);
  // Los simulados nunca cuentan como último pago.
  const ultimoL = (await esperar(200, api("GET", "/pagos/opciones", "adminL"), "opciones adminL")).opciones[0].ultimo_pago;
  assert.ok(ultimoL && !ultimoL.referencia.startsWith("sim-"));
});

test("consultar el último pago: sin transacción no cambia nada; cuando Wompi la registra, una consulta posterior extiende la vigencia una sola vez", async () => {
  const { ESPERA_CONCILIACION_MS } = await import("../src/service/pagos.service.js");
  const conciliar = (referencia: string) => api("POST", "/pagos/conciliar", "adminP3", { referencia });
  // Cuenta propia: la ruta limita las conciliaciones por usuario y minuto.
  const ultimo = async () => (await esperar(200, api("GET", "/pagos/opciones", "adminP3"), "opciones")).opciones[0];

  const { pago } = await checkout("adminP3", SEDE_P);
  const ref = pago.referencia;
  const vigenciaInicial = iso(await vigencia(SEDE_P));
  const periodosIniciales = (await periodos(SEDE_P)).length;
  const intentos = await prisma.pagoIntento.count();

  const sinTx = await esperar(200, conciliar(ref), "consulta sin transacción");
  assert.deepEqual([sinTx.conciliacion, sinTx.pago.estado, sinTx.pago.transaccion_registrada], ["sin_cambios", "PENDIENTE", false]);
  const opcion1 = await ultimo();
  assert.deepEqual([opcion1.ultimo_pago.referencia, iso(opcion1.suscripcion.vigente_hasta)], [ref, vigenciaInicial]);

  const tx = transaccion(ref, "APPROVED", new Date(AHORA));
  assert.equal((await esperar(200, conciliar(ref), "consulta inmediata")).conciliacion, "en_espera");
  assert.equal(iso(await vigencia(SEDE_P)), vigenciaInicial);

  await new Promise((r) => setTimeout(r, ESPERA_CONCILIACION_MS + 250));
  const aplicada = await esperar(200, conciliar(ref), "consulta posterior");
  assert.deepEqual([aplicada.conciliacion, aplicada.pago.estado], ["aplicado", "APROBADO"]);
  const vigenciaNueva = iso(await vigencia(SEDE_P));
  assert.ok(vigenciaNueva && (!vigenciaInicial || vigenciaNueva > vigenciaInicial));

  assert.equal((await esperar(200, conciliar(ref), "consulta repetida")).conciliacion, "no_necesaria");
  assert.equal((await esperar(200, webhook(tx), "webhook tardío")).resultado, "duplicado");
  assert.equal(iso(await vigencia(SEDE_P)), vigenciaNueva);
  assert.equal((await periodos(SEDE_P)).length, periodosIniciales + 1);
  assert.equal(await prisma.suscripcionSedePeriodo.count({ where: { pago: { referencia: ref } } }), 1);
  assert.equal(await prisma.pagoIntento.count(), intentos, "consultar no crea pagos");
});

test("registro de pagos y vigencias (solo super_admin): quién pagó, «Prueba» para Sandbox y exportaciones auditadas", async () => {
  const registro = (cuenta: Cuenta | null, query = "") => api("GET", `/reportes/pagos/registro${query}`, cuenta);
  // Solo super_admin.
  for (const cuenta of ["adminB", "particular", "cliente"] as const) {
    await esperar(403, registro(cuenta), `registro como ${cuenta}`);
    await esperar(403, api("GET", "/reportes/pagos/vigencias", cuenta), `vigencias como ${cuenta}`);
  }
  await esperar(401, registro(null), "sin sesión");
  await esperar(400, registro("superAdmin", "?gym=sede-inexistente"), "sede inválida");
  await esperar(400, registro("superAdmin", "?desde=2026-12-31&hasta=2026-01-01"), "fechas en desorden");

  const intentosAntes = await prisma.pagoIntento.count();
  const todo = await esperar(200, registro("superAdmin"), "registro completo");
  assert.equal(todo.total, await prisma.pagoIntento.count({ where: { plan: "suscripcion_sede" } }));
  assert.ok(todo.pagos.length <= 20 && todo.paginas === Math.max(1, Math.ceil(todo.total / 20)));

  // El último pago aprobado del admin de Belén: quién pagó, «Prueba» y la vigencia concedida.
  const aprobadoB = await prisma.pagoIntento.findFirstOrThrow({ where: { gymSlug: SEDE_B, estado: "APROBADO", usuarioId: cuentas.adminB, proveedor: "wompi" }, orderBy: { creadoEn: "desc" } });
  const deB = await esperar(200, registro("superAdmin", `?gym=${SEDE_B}&estado=APROBADO`), "registro filtrado");
  assert.ok(deB.pagos.every((p: { gym_slug: string; estado: string }) => p.gym_slug === SEDE_B && p.estado === "APROBADO"));
  const fila = deB.pagos.find((p: { referencia: string }) => p.referencia === aprobadoB.referencia);
  assert.ok(fila, "el pago del admin aparece en el registro");
  assert.deepEqual([fila.sede, fila.tipo, fila.prueba, fila.monto_en_centavos, fila.moneda, fila.pagador.correo, fila.pagador.rol, fila.pagador.nombre],
    ["Fit Lab Belén", "Prueba", true, MONTO_SEDE, "COP", `${cuentas.adminB}@example.test`, "admin", "Prueba adminB"]);
  assert.ok(fila.periodo && fila.periodo.hasta, "muestra la vigencia que concedió");
  assert.equal("wompi_transaccion_id" in fila, false);
  // Los simulados se distinguen.
  const simulado = await prisma.pagoIntento.findFirst({ where: { proveedor: "simulacion" } });
  if (simulado) {
    const deL = await esperar(200, registro("superAdmin", `?gym=${simulado.gymSlug}`), "registro con simulados");
    const filaSim = deL.pagos.find((p: { referencia: string }) => p.referencia === simulado.referencia);
    if (filaSim) assert.equal(filaSim.tipo, "Simulado");
  }

  // Vigencias por sede.
  const { sedes } = await esperar(200, api("GET", "/reportes/pagos/vigencias", "superAdmin"), "vigencias");
  assert.deepEqual(sedes.map((s: { gym_slug: string }) => s.gym_slug), [SEDE_P, SEDE_L, SEDE_B]);
  const b = sedes.find((s: { gym_slug: string }) => s.gym_slug === SEDE_B);
  assert.equal(iso(b.vigente_hasta), iso(await vigencia(SEDE_B)));
  assert.equal(b.estado, "activa");
  assert.equal(typeof b.dias_restantes, "number");
  assert.ok(b.ultimo_pago && b.ultimo_pago.gym_slug === SEDE_B && b.ultimo_pago.pagador.rol === "admin");

  // Exportaciones auditadas (tipo «pagos»).
  const auditoria = () => prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM auditoria_reportes WHERE tipo_reporte = 'pagos' AND evento = 'archivo_generado'`;
  const antes = Number((await auditoria())[0].n);
  const csv = await fetch(`${base}/reportes/pagos/registro.csv?gym=${SEDE_B}`, { headers: { Cookie: `access_token=${await acceso(cuentas.superAdmin, "x@example.test")}` } });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type") ?? "", /^text\/csv/);
  const bytes = Buffer.from(await csv.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "CSV con BOM UTF-8");
  const texto = bytes.subarray(3).toString("utf8");
  assert.match(texto, /^fecha_utc,sede,pagador,correo_pagador,rol_pagador,valor_cop,moneda,estado,tipo,referencia,vigencia_concedida_hasta_utc\r\n/);
  assert.match(texto, new RegExp(`"${aprobadoB.referencia}"`));
  assert.match(texto, /"Prueba"/);
  const pdf = await fetch(`${base}/reportes/pagos/registro.pdf`, { headers: { Cookie: `access_token=${await acceso(cuentas.superAdmin, "x@example.test")}` } });
  assert.equal(pdf.status, 200);
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(Number((await auditoria())[0].n), antes + 2, "cada exportación queda auditada");
  const exportAdmin = await fetch(`${base}/reportes/pagos/registro.csv`, { headers: { Cookie: `access_token=${await acceso(cuentas.adminB, "x@example.test")}` } });
  assert.equal(exportAdmin.status, 403);

  // Consultar el registro no crea ni concilia pagos.
  assert.equal(await prisma.pagoIntento.count(), intentosAntes);
});
