import { estadoUltimoPago } from "../lib/ultimoPago.js";
import {
  accionSuscripcion,
  estadoSuscripcion,
  formatearCop,
  formatearFechaColombia,
  formatearTasa,
  formatearUsd,
  nombrePeriodo,
  nombrePlan,
  nombreSede,
} from "../lib/payments.js";
import { cardClass, primaryButton, secondaryButton } from "../lib/estilos.js";

const TONOS = {
  exito: "border-[rgba(91,212,143,.45)] bg-[rgba(38,112,69,.18)] text-[#75dfa2]",
  error: "border-[rgba(255,121,121,.42)] bg-[rgba(120,42,42,.18)] text-[#ff9898]",
  neutro: "border-[#41433f] bg-[#171817] text-[#c8cbc5]",
};

// «Pago de prueba · Sin cobro real»: se muestra antes de abrir el checkout
// cuando el backend indica Wompi Sandbox (opcion.ambiente === "test").
export function AvisoPagoPrueba({ id }) {
  return (
    <p id={id} className="m-0 grid gap-0.5 rounded-md border border-dashed border-[#f5c26b] bg-[#f5c26b14] px-3 py-2 text-xs leading-snug text-[#f8d48f]">
      <strong className="text-sm font-extrabold">Pago de prueba · Sin cobro real</strong>
      <span className="text-[#a9afa7]">Wompi Sandbox: usa las tarjetas de prueba; no se debita dinero.</span>
    </p>
  );
}

// Estado de la suscripción de una sede: etiqueta y vencimiento.
function EstadoSede({ suscripcion }) {
  const estado = estadoSuscripcion(suscripcion);
  const vence = formatearFechaColombia(suscripcion?.vigente_hasta);
  return (
    <p className="m-0 mt-2 flex flex-wrap items-center gap-2 text-xs text-[#a9afa7]">
      <span className={`px-2 py-0.5 rounded border font-extrabold tracking-wide ${TONOS[estado.tono]}`}>
        {estado.etiqueta}
      </span>
      {vence && <span>{suscripcion.estado === "activa" ? `Vence el ${vence}` : `Venció el ${vence}`}</span>}
      {!vence && <span>Aún no hay pagos aprobados para esta sede.</span>}
    </p>
  );
}

// «Último pago de la sede» con «Consultar último pago»: concilia ese mismo
// intento con Wompi (sin crear otro). `consulta` = { aviso, error, cargando }:
// el aviso de la última consulta que respondió se conserva si otra falla.
export function UltimoPago({ ultimo, consulta, bloqueado, onConsultar, nombre }) {
  const estado = estadoUltimoPago(ultimo);
  const cargando = Boolean(consulta?.cargando);
  const aviso = consulta?.aviso;
  return (
    <div className="mt-3 rounded-md border border-[#41433f] bg-[#ffffff05] p-3">
      <p className="m-0 text-sm font-bold">Último pago de la sede</p>
      <p className="m-0 mt-1 flex flex-wrap items-center gap-2 text-xs text-[#a9afa7]">
        <span className={`rounded border px-2 py-0.5 font-extrabold ${TONOS[estado.tono]}`}>{estado.etiqueta}</span>
        <span>Iniciado el {formatearFechaColombia(ultimo.creado_en)}</span>
        <span className="break-all font-mono">{ultimo.referencia}</span>
      </p>
      {ultimo.estado === "PENDIENTE" && !aviso && (
        <p className="m-0 mt-2 text-xs text-[#a9afa7]">Consúltalo antes de iniciar otro pago para no pagar dos veces.</p>
      )}
      {/* Último resultado de Wompi; se mantiene mientras se consulta o si la consulta falla. */}
      <p role="status" className={aviso ? `m-0 mt-2 rounded-md border p-2.5 text-sm ${TONOS[aviso.tono]}` : "sr-only"}>
        {aviso?.texto ?? (cargando ? "Consultando el pago con Wompi…" : "")}
      </p>
      {consulta?.error && (
        <p role="alert" className={`m-0 mt-2 rounded-md border p-2.5 text-sm ${TONOS.error}`}>{consulta.error}</p>
      )}
      <button type="button" className={`${secondaryButton} mt-3`} onClick={onConsultar} disabled={cargando || bloqueado}
        aria-busy={cargando} aria-label={`Consultar último pago de ${nombre}`}>
        {cargando ? "Consultando..." : "Consultar último pago"}
      </button>
    </div>
  );
}

// Tarjeta de una opción de pago (sede del admin o cuenta del particular):
// importe, estado de la suscripción, aviso de prueba, «Pagar»/«Renovar» y,
// en sedes con intentos, «Consultar último pago».
export default function TarjetaSedePago({ opcion, Titulo = "h2", bloqueado, consulta, onElegir, onConsultar, botonRef, scoped = false }) {
  const sede = opcion.gym_slug ? nombreSede(opcion.gym_slug) : null;
  const idAviso = `aviso-prueba-${opcion.gym_slug ?? "personal"}`;
  const prueba = opcion.ambiente === "test";
  return (
    <article className={scoped ? "gym-card gym-card-accent gym-stack-sm" : `${cardClass} flex flex-col gap-4`}>
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="m-0 mb-1.5 text-[11px] font-extrabold tracking-[1.8px] uppercase text-[#b56cff]">
            {nombrePlan(opcion.plan)}
          </p>
          <Titulo className="m-0 text-xl">{sede ?? "Tu cuenta"}</Titulo>
          {scoped ? (
            <p className="gym-plan-price">{formatearUsd(opcion.precio_usd_centavos)} <small>/ {nombrePeriodo(opcion.periodo)}</small></p>
          ) : opcion.disponible ? (
            <p className="m-0 mt-2 text-2xl font-extrabold">
              {formatearCop(opcion.monto_en_centavos)}{" "}
              <span className="text-sm font-bold text-[#a9afa7]">{opcion.moneda} / {nombrePeriodo(opcion.periodo)}</span>
            </p>
          ) : (
            <p className="m-0 mt-1.5 text-sm text-[#c8cbc5]">{formatearUsd(opcion.precio_usd_centavos)} / {nombrePeriodo(opcion.periodo)}</p>
          )}
          <p className="m-0 mt-1 text-xs text-[#a9afa7]">
            {opcion.disponible
              ? scoped ? `Valor en Wompi · ${formatearCop(opcion.monto_en_centavos)} ${opcion.moneda}`
              : `${formatearUsd(opcion.precio_usd_centavos)} · tasa de prueba 1 USD = ${formatearTasa(opcion.tasa_usd_cop)} COP`
              : opcion.motivo_no_disponible || "Pago no disponible en este momento."}
          </p>
          {opcion.suscripcion && <EstadoSede suscripcion={opcion.suscripcion} />}
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          {prueba && <AvisoPagoPrueba id={idAviso} />}
          <button
            type="button"
            ref={botonRef}
            className={scoped ? "gym-button gym-primary" : primaryButton}
            disabled={!opcion.disponible || bloqueado}
            onClick={() => onElegir(opcion)}
            aria-describedby={prueba ? idAviso : undefined}
            aria-label={opcion.suscripcion
              ? `${accionSuscripcion(opcion.suscripcion)} la suscripción de ${sede}`
              : `Continuar con ${nombrePlan(opcion.plan)}${sede ? ` de ${sede}` : ""}`}
          >
            {opcion.suscripcion ? accionSuscripcion(opcion.suscripcion) : "Continuar al pago"}
          </button>
        </div>
      </div>
      {scoped && <div className="gym-stack-sm">
        <p>Suscripción de la sede a J&J Gym para administrar clientes, reseñas y reportes desde la plataforma.</p>
        <p>Proveedor de pago · Wompi</p>
      </div>}
      {opcion.ultimo_pago && (
        <UltimoPago ultimo={opcion.ultimo_pago} consulta={consulta} bloqueado={bloqueado} onConsultar={() => onConsultar(opcion)} nombre={sede} />
      )}
    </article>
  );
}
