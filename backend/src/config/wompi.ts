import "dotenv/config";
import { env } from "./env.js";
import { redirectAdmitidaPorWompi } from "../lib/wompi.js";
import { decidirSimulacionPagos } from "../lib/pagosSimulacion.js";
import { decidirPagosParticularesPrueba, decidirPagosPrueba, describirPagosPrueba, type PoliticaPagosPrueba } from "../lib/pagosPrueba.js";
import { esSedeValida } from "../lib/sedes.js";
import { endpoint as endpointEnsayo } from "../dev/ensayo.js";

// «Simular pago aprobado»: solo con PAGOS_SIMULACION=true, fuera de
// producción y con una base local o la rama Neon de ensayo autorizada.
const simulacion = decidirSimulacionPagos(
  process.env.PAGOS_SIMULACION,
  env.nodeEnv,
  [env.databaseUrl, env.directUrl],
  [endpointEnsayo]
);
if (simulacion.motivo) {
  console.warn(`[pagos] PAGOS_SIMULACION=true ignorado: ${simulacion.motivo}.`);
}

// Pagos de prueba de sede: en una base compartida, solo la sede designada en
// WOMPI_SEDE_PRUEBAS (ver lib/pagosPrueba.ts).
const pagosPrueba = decidirPagosPrueba(
  process.env.WOMPI_SEDE_PRUEBAS,
  [env.databaseUrl, env.directUrl],
  [endpointEnsayo],
  esSedeValida
);
console.info(`[pagos] Pagos de prueba de sede: ${describirPagosPrueba(pagosPrueba)}.`);

// Pagos de prueba del plan particular: solo con una base aislada.
const motivoParticularSinPruebas = decidirPagosParticularesPrueba([env.databaseUrl, env.directUrl], [endpointEnsayo]);
console.info(`[pagos] Pagos de prueba particulares: ${motivoParticularSinPruebas ? "deshabilitados (base compartida)" : "habilitados (base aislada)"}.`);

// Configuración del módulo de pagos con Wompi.
// Se mantiene fuera de config/env.ts para que el módulo de pagos sea
// independiente: si faltan las llaves o la tasa, el servidor arranca igual y
// los endpoints de pago responden 503 hasta que se configuren.
//
// Este paso solo admite el ambiente Sandbox de Wompi: se rechazan las
// llaves de producción al arrancar.

const CHECKOUT_URL_POR_DEFECTO = "https://checkout.wompi.co/p/";
const API_URL_POR_DEFECTO = "https://sandbox.wompi.co/v1";

// Exige el prefijo de Sandbox si la variable viene definida: una llave de
// producción (pub_prod_, prv_prod_, prod_integrity_, prod_events_) detiene el
// arranque.
export function validarLlaveSandbox(nombre: string, valor: string | undefined, prefijo: string): string {
  const limpio = valor?.trim() ?? "";
  if (limpio && !limpio.startsWith(prefijo)) {
    throw new Error(
      `${nombre} debe ser una llave de Sandbox (prefijo "${prefijo}").`
    );
  }
  return limpio;
}

function leerLlaveSandbox(nombre: string, prefijo: string): string {
  return validarLlaveSandbox(nombre, process.env[nombre], prefijo);
}

// La API de producción de Wompi nunca se usa en este paso.
export function validarApiSandbox(url: string): string {
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); } catch { throw new Error("WOMPI_API_URL no es una URL válida."); }
  if (host === "production.wompi.co") throw new Error("WOMPI_API_URL apunta a producción: solo se admite Wompi Sandbox.");
  return url;
}

// redirect-url es opcional en Wompi. Si apunta a localhost o a una red
// privada, el checkout responde 403 (CloudFront) antes de cargar, así que
// se omite: el pago se confirma por el webhook, no por la redirección.
// Para probar la redirección en local, usa WOMPI_REDIRECT_URL con un túnel
// público (https) hacia el frontend.
function resolverRedirectUrl(): string {
  const url =
    process.env.WOMPI_REDIRECT_URL?.trim() ||
    `${env.frontendUrl}/dashboard/pagos/resultado`;
  if (!redirectAdmitidaPorWompi(url)) {
    console.warn(
      `[wompi] redirect-url omitida: ${url} es local o privada y Wompi la bloquea (403).`
    );
    return "";
  }
  return url;
}

export interface WompiConfig {
  publicKey: string;
  integritySecret: string;
  checkoutUrl: string;
  redirectUrl: string;
  // Secreto de eventos: valida la firma de los webhooks. Si falta, el
  // webhook rechaza todos los eventos (503).
  eventsSecret: string;
  // Llave privada: consulta la transacción en la API de Wompi antes de
  // actualizar un pago. Nunca sale del backend.
  privateKey: string;
  // URL base de la API de Wompi (Sandbox por defecto).
  apiUrl: string;
  // Tasa USD → COP tal como viene del entorno. Se valida en el servicio
  // en cada intento (ver lib/pagosPrecios.ts). Solo para Sandbox: la
  // política de conversión de producción está pendiente.
  tasaUsdCop: string;
  // Ambiente de Wompi ("test" = Sandbox). Se guarda en cada intento y se
  // compara con el de los eventos y con el de la API que verifica la
  // transacción. Las llaves de producción se rechazan al arrancar.
  ambiente: "test" | "prod";
  // «Simular pago aprobado» (solo desarrollo o ensayo). Se activa con
  // PAGOS_SIMULACION=true; con NODE_ENV=production el arranque falla y con
  // una base compartida queda deshabilitada.
  simulacionHabilitada: boolean;
  // Sedes que admiten pagos de prueba (ver lib/pagosPrueba.ts).
  pagosPrueba: PoliticaPagosPrueba;
  // null si el plan particular admite pagos de prueba; si no, el motivo
  // (base compartida). Ver lib/pagosPrueba.ts.
  motivoParticularSinPruebas: string | null;
}

export const wompiConfig: WompiConfig = {
  publicKey: leerLlaveSandbox("WOMPI_PUBLIC_KEY", "pub_test_"),
  integritySecret: leerLlaveSandbox("WOMPI_INTEGRITY_SECRET", "test_integrity_"),
  checkoutUrl: process.env.WOMPI_CHECKOUT_URL?.trim() || CHECKOUT_URL_POR_DEFECTO,
  redirectUrl: resolverRedirectUrl(),
  eventsSecret: leerLlaveSandbox("WOMPI_EVENTS_SECRET", "test_events_"),
  privateKey: leerLlaveSandbox("WOMPI_PRIVATE_KEY", "prv_test_"),
  apiUrl: validarApiSandbox((process.env.WOMPI_API_URL?.trim() || API_URL_POR_DEFECTO).replace(/\/+$/, "")),
  tasaUsdCop: process.env.USD_COP_TASA?.trim() ?? "",
  ambiente: "test",
  simulacionHabilitada: simulacion.habilitada,
  pagosPrueba,
  motivoParticularSinPruebas,
};
