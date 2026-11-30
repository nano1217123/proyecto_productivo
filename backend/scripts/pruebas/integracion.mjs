// Pruebas de integración del backend (npm run test:integration).
//
// Requisitos:
// - PRUEBAS_PG_URL: URL de administración de un PostgreSQL desechable en
//   loopback (127.0.0.1, localhost o ::1), con permiso para crear bases.
//   Ejemplo: postgresql://usuario:clave@127.0.0.1:5432/postgres
//   Nunca se admite otra base: el script se niega a continuar.
// - Docker (opcional en local, obligatorio con PRUEBAS_EXIGIR_DOCKER=1): las
//   suites de métricas del usuario particular levantan su propio contenedor
//   de PostgreSQL. Sin Docker se omiten y el resumen lo indica.
//
// Para cada suite con base propia: borra y crea su base *_test, la deja en
// zona GMT (como Neon) y aplica las migraciones con el Prisma del lockfile.
// Las suites corren de una en una; los servicios externos (Wompi, Cloudinary,
// correo) los sustituyen dobles de prueba dentro de cada suite.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const BACKEND = fileURLToPath(new URL("../..", import.meta.url));
const PRISMA = fileURLToPath(new URL("../../node_modules/prisma/build/index.js", import.meta.url));
const IMAGEN_POSTGRES = process.env.PRUEBAS_IMAGEN_POSTGRES ?? "postgres:18";
const exigirDocker = process.env.PRUEBAS_EXIGIR_DOCKER === "1";

// Suite → variable que lee y base que exige (nombre fijo en cada suite).
const SUITES_CON_BASE = [
  ["session.postgres.integration.ts", "JJGYM_SESSION_TEST_DATABASE", "jjgym_session_test"],
  ["entrenamientos.integration.ts", "JJGYM_TRAINING_TEST_DATABASE", "jjgym_training_test"],
  ["nutrition.integration.ts", "JJGYM_NUTRITION_TEST_DATABASE", "jjgym_nutrition_test"],
  ["ejercicioImagen.integration.ts", "JJGYM_IMAGENES_TEST_DATABASE", "jjgym_imagenes_test"],
  ["invitacionCliente.postgres.integration.ts", "JJGYM_INVITACIONES_TEST_DATABASE", "jjgym_invitaciones_test"],
  ["suscripcionSede.integration.ts", "JJGYM_SUSCRIPCIONES_TEST_DATABASE", "jjgym_suscripciones_test"],
];
// Suites que manejan su propio contenedor (ver scripts/metricas/README.md).
const SUITES_CON_CONTENEDOR = ["particular.postgres.integration.ts", "particular.expansion.integration.ts"];

function fallar(mensaje) {
  console.error(`\n[pruebas] ${mensaje}`);
  process.exit(1);
}

const admin = (() => {
  if (!process.env.PRUEBAS_PG_URL) fallar("Falta PRUEBAS_PG_URL (PostgreSQL desechable en loopback). Ver docs/pruebas.md.");
  let url;
  try { url = new URL(process.env.PRUEBAS_PG_URL); } catch { fallar("PRUEBAS_PG_URL no es una URL válida."); }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!/^postgres(ql)?:$/.test(url.protocol) || !["127.0.0.1", "localhost", "::1"].includes(host)) {
    fallar("PRUEBAS_PG_URL debe apuntar a un PostgreSQL local (loopback). Nunca a Neon ni a otra base compartida.");
  }
  url.hostname = "127.0.0.1"; // las suites exigen 127.0.0.1
  return url;
})();
const urlDe = (base) => { const u = new URL(admin.href); u.pathname = `/${base}`; return u.href; };

function prisma(args, url, opciones = {}) {
  const r = spawnSync(process.execPath, [PRISMA, ...args, "--config", "prisma7.config.ts"], {
    cwd: BACKEND, encoding: "utf8", input: opciones.input,
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
  });
  if (r.status !== 0) fallar(`prisma ${args[0]} ${args[1] ?? ""} falló:\n${(r.stdout ?? "") + (r.stderr ?? "")}`);
  return r.stdout;
}
// DROP/CREATE DATABASE no admiten transacciones: una sentencia por llamada.
const sqlAdmin = (sentencia) => prisma(["db", "execute", "--stdin"], admin.href, { input: sentencia });

function prepararBase(base) {
  sqlAdmin(`DROP DATABASE IF EXISTS ${base} WITH (FORCE)`);
  sqlAdmin(`CREATE DATABASE ${base}`);
  sqlAdmin(`ALTER DATABASE ${base} SET timezone TO 'GMT'`);
  prisma(["migrate", "deploy"], urlDe(base));
}

// Ejecuta una suite y devuelve sus totales según el resumen de node --test.
function ejecutarSuite(archivo, env = {}) {
  return new Promise((resolve) => {
    const hijo = spawn(process.execPath, ["--test", "--test-concurrency=1", "--experimental-test-module-mocks", "--import", "tsx", `tests/${archivo}`],
      { cwd: BACKEND, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let salida = "";
    for (const flujo of [hijo.stdout, hijo.stderr]) flujo.on("data", (d) => { salida += d; process.stdout.write(d); });
    hijo.on("close", (codigo) => {
      const total = (nombre) => Number(salida.match(new RegExp(`^ℹ ${nombre} (\\d+)`, "m"))?.[1] ?? 0);
      resolve({ archivo, codigo, pruebas: total("tests"), pasan: total("pass"), fallan: total("fail"), omitidas: total("skipped") });
    });
  });
}

function dockerDisponible() {
  return spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], { encoding: "utf8" }).status === 0;
}
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" }).trim();

function levantarContenedor(opciones) {
  const id = docker("run", "-d", "--rm", ...opciones, "-e", "POSTGRES_USER=metricas_test", "-e", "POSTGRES_PASSWORD=solo-pruebas-locales",
    "-e", "POSTGRES_DB=metricas_test", "-p", "127.0.0.1::5432", IMAGEN_POSTGRES);
  // Listo cuando acepta conexiones TCP (el servidor temporal de initdb solo escucha por socket).
  for (let i = 0; i < 120; i++) {
    if (spawnSync("docker", ["exec", id, "pg_isready", "-h", "127.0.0.1", "-U", "metricas_test", "-d", "metricas_test"]).status === 0) return id;
    spawnSync(process.execPath, ["-e", "setTimeout(() => {}, 1000)"]);
  }
  docker("rm", "-f", id);
  fallar("El contenedor de PostgreSQL para las métricas no quedó listo.");
}

const resultados = [];
console.log(`[pruebas] PostgreSQL de pruebas: ${admin.host} · imagen para contenedores: ${IMAGEN_POSTGRES}`);
for (const [archivo, variable, base] of SUITES_CON_BASE) {
  console.log(`\n[pruebas] ${archivo}: preparando ${base} (migraciones del repositorio)…`);
  prepararBase(base);
  resultados.push(await ejecutarSuite(archivo, { [variable]: urlDe(base) }));
}

if (dockerDisponible()) {
  for (const archivo of SUITES_CON_CONTENEDOR) {
    const expansion = archivo.includes("expansion");
    const nombre = `jjgym-metricas-expansion-${randomUUID().slice(0, 8)}`;
    console.log(`\n[pruebas] ${archivo}: levantando un contenedor ${IMAGEN_POSTGRES} desechable…`);
    const id = levantarContenedor(expansion
      ? ["--name", nombre, "--label", `jjgym.expansion=${nombre}`]
      : ["--label", "jjgym.purpose=metricas-integration"]);
    try {
      resultados.push(await ejecutarSuite(archivo, expansion ? { JJGYM_EXPANSION_CONTAINER: id } : { JJGYM_METRICAS_TEST_CONTAINER: id }));
    } finally {
      spawnSync("docker", ["rm", "-f", id]);
    }
  }
} else if (exigirDocker) {
  fallar("Docker no está disponible y PRUEBAS_EXIGIR_DOCKER=1: no se pueden ejecutar las suites de métricas.");
} else {
  for (const archivo of SUITES_CON_CONTENEDOR) resultados.push({ archivo, omitida: true });
}

console.log("\n[pruebas] Resumen de integración");
for (const r of resultados) {
  console.log(r.omitida
    ? `  ⚠ ${r.archivo}: OMITIDA (sin Docker; en la CI es obligatoria)`
    : `  ${r.codigo === 0 && r.pruebas > 0 ? "✔" : "✖"} ${r.archivo}: ${r.pasan}/${r.pruebas} pasan${r.fallan ? `, ${r.fallan} fallan` : ""}${r.omitidas ? `, ${r.omitidas} omitidas` : ""}`);
}
const ejecutadas = resultados.filter((r) => !r.omitida);
const total = ejecutadas.reduce((s, r) => s + r.pruebas, 0);
const fallidas = ejecutadas.filter((r) => r.codigo !== 0 || r.pruebas === 0);
console.log(`  Total: ${ejecutadas.reduce((s, r) => s + r.pasan, 0)}/${total} pruebas en ${ejecutadas.length} suites${resultados.length > ejecutadas.length ? ` (${resultados.length - ejecutadas.length} omitidas)` : ""}.`);
if (fallidas.length) fallar(`Fallaron: ${fallidas.map((r) => r.archivo).join(", ")}`);
