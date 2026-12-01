import { estadoSuscripcion, nombrePlan, SIN_VENCIMIENTO, vencimientoSuscripcion } from "@/src/features/payments/lib/payments";
import { Feedback } from "./AdminUI";

// Las semanas llegan como fechas calendario (AAAA-MM-DD) ya calculadas en hora
// de Bogotá por el backend: se formatean en UTC para no desplazarlas.
const rango = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });
const dia = (fecha) => new Date(`${fecha}T00:00:00Z`);

export function weekLabel({ inicio, fin }) {
  return rango.formatRange(dia(inicio), dia(fin));
}

// «Actividad de la sede»: nuevas vinculaciones por semana (desde la auditoría,
// así una baja posterior no cambia el conteo) e invitaciones del mismo período.
// `result` es el estado de useResource: { loading, error, data, reload }.
export function SedeActivity({ result }) {
  const actividad = result.data;
  return <section className="gym-card" aria-labelledby="gym-activity">
    <header className="gym-card-head">
      <h2 id="gym-activity">Actividad de la sede</h2>
      {actividad && <span className="gym-muted">Últimos {actividad.dias} días · {weekLabel({ inicio: actividad.desde, fin: actividad.hasta })}</span>}
    </header>
    {result.loading ? <Feedback loading /> :
      result.error ? <Feedback error="No se pudo consultar la actividad de la sede." retry={result.reload} /> :
        <ActivityContent actividad={actividad} />}
  </section>;
}

function ActivityContent({ actividad }) {
  const { semanas, total_vinculaciones: total, invitaciones } = actividad;
  if (total === 0 && invitaciones.creadas === 0) {
    return <p className="gym-muted">Sin nuevas vinculaciones ni invitaciones en los últimos {actividad.dias} días.</p>;
  }
  const max = Math.max(...semanas.map(({ vinculaciones }) => vinculaciones), 1);
  return <div className="gym-activity">
    <div className="gym-stack-sm">
      <p className="gym-activity-total"><strong>{total}</strong> Nuevas vinculaciones</p>
      {total === 0 ? <p className="gym-muted">Sin nuevas vinculaciones en este período.</p> :
        <ul className="gym-chart" aria-label="Nuevas vinculaciones por semana">
          {semanas.map((semana) => <li key={semana.inicio}>
            <strong>{semana.vinculaciones}</strong>
            <div className="gym-chart-track" aria-hidden="true">
              <span style={{ height: `${semana.vinculaciones / max * 100}%` }} />
            </div>
            <small><span className="gym-visually-hidden">Semana del </span>{weekLabel(semana)}</small>
          </li>)}
        </ul>}
    </div>
    <dl className="gym-activity-stats">
      <div><dt>Invitaciones creadas</dt><dd>{invitaciones.creadas}</dd></div>
      <div><dt>Invitaciones canjeadas</dt><dd>{invitaciones.canjeadas}
        {invitaciones.creadas > 0 && <small> de {invitaciones.creadas}</small>}</dd></div>
    </dl>
  </div>;
}

// Plan, estado y vencimiento de la suscripción de la sede. Usa el mismo dato
// (opciones de pago) y el mismo formateador que el módulo de pagos.
export function SubscriptionSummary({ result }) {
  if (result.loading) return <Feedback loading />;
  if (result.error) return <Feedback error="No se pudo consultar la suscripción." retry={result.reload} />;
  if (!result.data) return <p>Información de suscripción no disponible.</p>;
  const { plan, suscripcion, ultimo_pago: ultimoPago } = result.data;
  return <div className="gym-stack-sm">
    <div className="gym-inline"><strong>{nombrePlan(plan)}</strong>
      <span className="gym-pill">{estadoSuscripcion(suscripcion).etiqueta}</span></div>
    <p className="gym-muted">{vencimientoSuscripcion(suscripcion) ?? sinVencimiento(ultimoPago)}</p>
  </div>;
}

// Sin vigente_hasta solo se afirma que no hay pagos aprobados si el backend
// confirma que la sede no tiene ningún intento de pago (ultimo_pago: null): un
// pago aprobado siempre deja una vigencia. Con un intento (pendiente,
// rechazado…) o sin ese dato, solo se dice que no hay fecha registrada.
export const SIN_FECHA_VENCIMIENTO = "Sin fecha de vencimiento registrada.";

function sinVencimiento(ultimoPago) {
  return ultimoPago === null ? SIN_VENCIMIENTO : SIN_FECHA_VENCIMIENTO;
}
