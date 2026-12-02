// Pruebas de integración del backend (npm run test:integration).
//
// Cada ejecución es independiente:
// - Levanta su PROPIO PostgreSQL desechable (contenedor postgres:18 en
//   127.0.0.1, puerto aleatorio, credenciales aleatorias) y crea dentro las
//   bases de las suites. Nunca se conecta a otro servidor: ni a Neon ni a un
//   PostgreSQL local existente, así que una base preexistente con el mismo
//   nombre en otro servidor no se toca.
// - No borra nada al empezar. Si una base ya existiera en su servidor (no
//   debería: el contenedor es nuevo), falla con un mensaje claro sin tocarla.
// - Todos sus contenedores llevan las etiquetas jjgym.pruebas=integracion y
//   jjgym.pruebas.ejecucion=<id>, y nombres con ese <id>. Al terminar (bien,
//   con fallos o interrumpida con Ctrl+C, Ctrl+Break, SIGTERM o SIGHUP, también
//   durante la preparación) elimina solo los suyos.
// - Es estricta: deben ejecutarse las 9 suites esperadas, cada una con más de
//   cero casos y sin casos omitidos. Lo contrario es un fallo que se nombra.
//
// Requisito único: Docker (también en GitHub Actions). No hay modo reducido.
// Ver docs/pruebas.md.
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { setTimeout as pausa } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const BACKEND = fileURLToPath(new URL("../..", import.meta.url));
const PRISMA = fileURLToPath(new URL("../../node_modules/prisma/build/index.js", import.meta.url));
const IMAGEN_POSTGRES = process.env.PRUEBAS_IMAGEN_POSTGRES ?? "postgres:18";
const EJECUCION = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
const ETIQUETAS = ["--label", "jjgym.pruebas=integracion", "--label", `jjgym.pruebas.ejecucion=${EJECUCION}`];
// Conexión desde el host: «pg_isready» dentro del contenedor no garantiza que
// el puerto publicado ya acepte conexiones (p. ej., el reenvío de Docker Desktop).
const INTENTOS_HOST = 10;

// Suite → variable que lee y base que exige (cada suite valida ese nombre).
const SUITES_CON_BASE = [
  ["session.postgres.integration.ts", "JJGYM_SESSION_TEST_DATABASE", "jjgym_session_test"],
  ["entrenamientos.integration.ts", "JJGYM_TRAINING_TEST_DATABASE", "jjgym_training_test"],
  ["nutrition.integration.ts", "JJGYM_NUTRITION_TEST_DATABASE", "jjgym_nutrition_test"],
  ["ejercicioImagen.integration.ts", "JJGYM_IMAGENES_TEST_DATABASE", "jjgym_imagenes_test"],
  ["invitacionCliente.postgres.integration.ts", "JJGYM_INVITACIONES_TEST_DATABASE", "jjgym_invitaciones_test"],
  ["suscripcionSede.integration.ts", "JJGYM_SUSCRIPCIONES_TEST_DATABASE", "jjgym_suscripciones_test"],
  ["cuenta.postgres.integration.ts", "JJGYM_CUENTA_TEST_DATABASE", "jjgym_cuenta_test"],
];
// Suites que reciben su propio contenedor (ver scripts/metricas/README.md).
const SUITES_CON_CONTENEDOR = ["particular.postgres.integration.ts", "particular.expansion.integration.ts"];
const ESPERADAS = [...SUITES_CON_BASE.map(([archivo]) => archivo), ...SUITES_CON_CONTENEDOR];

class FalloPruebas extends Error {}
const fallar = (mensaje) => { throw new FalloPruebas(mensaje); };
const log = (mensaje) => console.log(`[pruebas ${EJECUCION}] ${mensaje}`);

// ---------------------------------------------------------------------------
// Recursos propios, señales y limpieza
// ---------------------------------------------------------------------------
const contenedores = []; // { nombre }: los que esta ejecución intentó crear
const basesCreadas = []; // solo las creadas con éxito; viven dentro del contenedor propio
const hijos = new Set(); // procesos hijo en curso
let interrupcion = null; // señal recibida, si la hubo
let limpiado = false;

// Síncrona a propósito: también se usa desde manejadores de señales y "exit".
function limpiar() {
  if (limpiado) return;
  limpiado = true;
  for (const hijo of hijos) hijo.kill();
  for (const { nombre } of [...contenedores].reverse()) {
    // Doble comprobación: el nombre lleva el id de esta ejecución y la
    // etiqueta debe coincidir. Nunca se elimina un contenedor ajeno.
    const etiqueta = spawnSync("docker", ["inspect", "--format", '{{index .Config.Labels "jjgym.pruebas.ejecucion"}}', nombre], { encoding: "utf8" });
    if (etiqueta.status !== 0) continue; // ya no existe
    if (etiqueta.stdout.trim() !== EJECUCION) {
      console.error(`[pruebas ${EJECUCION}] ${nombre} no pertenece a esta ejecución: no se toca.`);
      continue;
    }
    const r = spawnSync("docker", ["rm", "-f", "-v", nombre], { encoding: "utf8" });
    console.log(r.status === 0 ? `[pruebas ${EJECUCION}] eliminado ${nombre}` : `[pruebas ${EJECUCION}] no se pudo eliminar ${nombre}: ${r.stderr.trim()}`);
  }
}
process.on("exit", limpiar);
// SIGBREAK: Ctrl+Break en Windows. Códigos 128 + número de señal.
const SENALES = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129, SIGBREAK: 149 };
function interrumpir(senal) {
  if (interrupcion) return; // una segunda pulsación no corta la limpieza
  interrupcion = senal;
  console.error(`\n[pruebas ${EJECUCION}] interrumpida (${senal}): eliminando los recursos de esta ejecución…`);
  limpiar();
  process.exit(SENALES[senal]);
}
for (const senal of Object.keys(SENALES)) process.on(senal, () => interrumpir(senal));
// Con Ctrl+C la terminal también interrumpe al proceso hijo en curso, y su
// cierre puede llegar antes que la señal del lanzador. Un hijo terminado por
// una de estas señales (en Windows, STATUS_CONTROL_C_EXIT) cuenta como
// interrupción, así nunca se informa como un fallo con código 1.
const CONTROL_C_EXIT = 0xC000013A;
const interrumpidoPorSenal = (codigo, senal) =>
  Object.hasOwn(SENALES, senal ?? "") || codigo === CONTROL_C_EXIT || codigo === CONTROL_C_EXIT - 2 ** 32;

// Todos los pasos (docker, prisma y suites) son procesos hijo asíncronos: el
// bucle de eventos nunca queda bloqueado, así que una señal se atiende al
// instante, también durante la preparación.
function ejecutar(comando, args, { input, env, mostrar = false } = {}) {
  return new Promise((resolve) => {
    const hijo = spawn(comando, args, { cwd: BACKEND, env: { ...process.env, ...env },
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"] });
    hijos.add(hijo);
    let salida = "";
    for (const flujo of [hijo.stdout, hijo.stderr]) flujo.on("data", (d) => { salida += d; if (mostrar) process.stdout.write(d); });
    const fin = (codigo, senal) => {
      hijos.delete(hijo);
      if (!limpiado && interrumpidoPorSenal(codigo, senal)) return interrumpir(Object.hasOwn(SENALES, senal ?? "") ? senal : "SIGINT");
      resolve({ codigo, ok: codigo === 0, salida });
    };
    hijo.on("error", (error) => { salida += String(error); fin(null, null); });
    hijo.on("close", fin);
    if (input !== undefined) hijo.stdin.end(input);
  });
}
const docker = (...args) => ejecutar("docker", args);
const prisma = (args, url, input) => ejecutar(process.execPath, [PRISMA, ...args, "--config", "prisma7.config.ts"],
  { input, env: { DATABASE_URL: url, DIRECT_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" } });

// ---------------------------------------------------------------------------
// Contenedores y bases
// ---------------------------------------------------------------------------
async function levantarPostgres(nombre, usuario, clave, base, etiquetasExtra = []) {
  // El nombre se registra antes de crear: si «docker run» crea el contenedor
  // pero falla o se interrumpe después, la limpieza lo encuentra por nombre + etiqueta.
  contenedores.push({ nombre });
  const r = await docker("run", "-d", "--rm", "--name", nombre, ...ETIQUETAS, ...etiquetasExtra,
    "-e", `POSTGRES_USER=${usuario}`, "-e", `POSTGRES_PASSWORD=${clave}`, "-e", `POSTGRES_DB=${base}`,
    "-p", "127.0.0.1::5432", IMAGEN_POSTGRES);
  if (!r.ok) fallar(`No se pudo crear el contenedor ${nombre}:\n${r.salida.trim()}`);
  const id = r.salida.trim().split("\n").at(-1);
  // Listo dentro del contenedor cuando acepta conexiones TCP (el servidor
  // temporal de initdb solo escucha por socket)…
  let listo = false;
  for (let i = 0; i < 120 && !listo; i++) {
    listo = (await docker("exec", id, "pg_isready", "-h", "127.0.0.1", "-U", usuario, "-d", base)).ok;
    if (!listo) await pausa(1000);
  }
  if (!listo) fallar(`El PostgreSQL del contenedor ${nombre} no quedó listo.`);
  const puerto = (await docker("port", id, "5432/tcp")).salida.split("\n").find((l) => l.startsWith("127.0.0.1:"))?.split(":")[1]?.trim();
  if (!puerto) fallar(`El contenedor ${nombre} no publicó el puerto 5432 en 127.0.0.1.`);
  // …y desde el host, con el mismo cliente que aplicará las migraciones.
  const url = new URL(`postgresql://${usuario}:${clave}@127.0.0.1:${puerto}/${base}`);
  let ultimo = "";
  for (let intento = 1; intento <= INTENTOS_HOST; intento++) {
    const r = await prisma(["db", "execute", "--stdin"], url.href, "SELECT 1");
    if (r.ok) {
      if (intento > 1) log(`${nombre} acepta conexiones desde el host (intento ${intento}).`);
      return { id, puerto, url };
    }
    ultimo = r.salida.trim();
    await pausa(1000);
  }
  fallar(`El PostgreSQL de ${nombre} no acepta conexiones desde el host (127.0.0.1:${puerto}) tras ${INTENTOS_HOST} intentos:\n${ultimo}`);
}

async function crearBase(admin, base) {
  // Sin DROP previo. CREATE DATABASE no admite transacciones: una sentencia por llamada.
  const creada = await prisma(["db", "execute", "--stdin"], admin.href, `CREATE DATABASE ${base}`);
  if (!creada.ok) {
    if (/already exists|42P04|ya existe/i.test(creada.salida)) {
      fallar(`La base ${base} ya existe en el PostgreSQL de esta ejecución. No se modifica ni se borra; revisa qué la creó.`);
    }
    fallar(`No se pudo crear la base ${base}:\n${creada.salida}`);
  }
  basesCreadas.push(base);
  const url = new URL(admin.href);
  url.pathname = `/${base}`;
  const zona = await prisma(["db", "execute", "--stdin"], admin.href, `ALTER DATABASE ${base} SET timezone TO 'GMT'`);
  if (!zona.ok) fallar(`No se pudo dejar ${base} en GMT:\n${zona.salida}`);
  const migrar = await prisma(["migrate", "deploy"], url.href);
  if (!migrar.ok) fallar(`prisma migrate deploy falló en ${base}:\n${migrar.salida}`);
  return url.href;
}

// ---------------------------------------------------------------------------
// Suites
// ---------------------------------------------------------------------------
async function ejecutarSuite(archivo, env = {}) {
  const { codigo, salida } = await ejecutar(process.execPath,
    ["--test", "--test-concurrency=1", "--experimental-test-module-mocks", "--import", "tsx", `tests/${archivo}`],
    { env, mostrar: true });
  const total = (nombre) => Number(salida.match(new RegExp(`^ℹ ${nombre} (\\d+)`, "m"))?.[1] ?? 0);
  return { archivo, codigo, pruebas: total("tests"), pasan: total("pass"), fallan: total("fail"),
    omitidas: total("skipped"), pendientes: total("todo"), canceladas: total("cancelled") };
}

function problemaDe(r) {
  if (r.codigo !== 0 && r.fallan) return `${r.fallan} casos fallan`;
  if (r.codigo !== 0) return `terminó con código ${r.codigo}`;
  if (r.pruebas === 0) return "ejecutó cero casos";
  if (r.omitidas) return `${r.omitidas} casos omitidos`;
  if (r.pendientes) return `${r.pendientes} casos pendientes (todo)`;
  if (r.canceladas) return `${r.canceladas} casos cancelados`;
  return null;
}

async function main() {
  log(`inicio · imagen ${IMAGEN_POSTGRES} · etiqueta jjgym.pruebas.ejecucion=${EJECUCION}`);
  if (process.env.PRUEBAS_PG_URL) log("aviso: PRUEBAS_PG_URL ya no se usa; cada ejecución levanta su propio PostgreSQL.");

  // 1. Las suites del repositorio deben coincidir con las esperadas.
  const encontradas = readdirSync(new URL("../../tests/", import.meta.url)).filter((f) => f.endsWith(".integration.ts")).sort();
  const faltan = ESPERADAS.filter((s) => !encontradas.includes(s));
  const sobran = encontradas.filter((s) => !ESPERADAS.includes(s));
  if (faltan.length) fallar(`Faltan suites esperadas en tests/: ${faltan.join(", ")}`);
  if (sobran.length) fallar(`Hay suites de integración que el lanzador no ejecuta (agrégalas a scripts/pruebas/integracion.mjs): ${sobran.join(", ")}`);

  // 2. Docker es obligatorio: sin él no hay PostgreSQL propio.
  if (!(await docker("info", "--format", "{{.ServerVersion}}")).ok) {
    fallar(`Docker no está disponible: no se puede levantar el PostgreSQL de la ejecución. No se ejecutó ninguna de las ${ESPERADAS.length} suites: ${ESPERADAS.join(", ")}.`);
  }

  // 3. PostgreSQL propio de la ejecución y una base por suite.
  const principal = `jjgym-pruebas-${EJECUCION}`;
  log(`levantando ${principal} (PostgreSQL desechable de esta ejecución)…`);
  const { puerto, url: admin } = await levantarPostgres(principal, "jjgym_pruebas", randomUUID(), "postgres");
  log(`PostgreSQL de la ejecución en 127.0.0.1:${puerto}`);

  const resultados = [];
  for (const [archivo, variable, base] of SUITES_CON_BASE) {
    log(`${archivo}: creando ${base} y aplicando las migraciones del repositorio…`);
    const url = await crearBase(admin, base);
    resultados.push(await ejecutarSuite(archivo, { [variable]: url }));
  }

  for (const archivo of SUITES_CON_CONTENEDOR) {
    const expansion = archivo.includes("expansion");
    const nombre = expansion ? `jjgym-metricas-expansion-${EJECUCION}` : `jjgym-pruebas-${EJECUCION}-metricas`;
    log(`${archivo}: levantando ${nombre}…`);
    const { id } = await levantarPostgres(nombre, "metricas_test", "solo-pruebas-locales", "metricas_test",
      expansion ? ["--label", `jjgym.expansion=${nombre}`] : ["--label", "jjgym.purpose=metricas-integration"]);
    resultados.push(await ejecutarSuite(archivo, expansion ? { JJGYM_EXPANSION_CONTAINER: id } : { JJGYM_METRICAS_TEST_CONTAINER: id }));
  }

  // 4. Resumen estricto.
  console.log(`\n[pruebas ${EJECUCION}] Resumen de integración (bases creadas: ${basesCreadas.join(", ")})`);
  const problemas = [];
  for (const r of resultados) {
    const problema = problemaDe(r);
    if (problema) problemas.push(`${r.archivo} (${problema})`);
    console.log(`  ${problema ? "✖" : "✔"} ${r.archivo}: ${r.pasan}/${r.pruebas} pasan${problema ? ` — ${problema}` : ""}`);
  }
  const total = resultados.reduce((s, r) => s + r.pruebas, 0);
  console.log(`  Total: ${resultados.reduce((s, r) => s + r.pasan, 0)}/${total} casos en ${resultados.length} de ${ESPERADAS.length} suites esperadas.`);
  if (problemas.length) fallar(`Suites con problemas: ${problemas.join("; ")}`);
}

try {
  await main();
} catch (error) {
  console.error(`\n[pruebas ${EJECUCION}] ${error instanceof FalloPruebas ? error.message : error?.stack ?? error}`);
  process.exitCode = 1;
} finally {
  limpiar();
}
