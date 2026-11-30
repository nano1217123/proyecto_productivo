"use client";

import { useEffect, useState } from "react";
import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";
import { EstadoDescarga } from "@/src/features/reports/ReportActions";
import { crearDescargaResenas, obtenerReporteMembresias, obtenerReporteResenas } from "@/src/features/reviews/api/reviewsReportApi";
import RegistroPagos from "@/src/features/reports/RegistroPagos";
import { Feedback, PageHeading } from "./AdminUI";

const scopes = [
  ["consolidado", "Consolidado", "Todas las sedes vigentes.", "globe"],
  ["sede", "Por sede", "Una sede específica.", "house"],
];
const reports = [
  ["membresias", "Membresías", "Vínculos actuales de clientes. El periodo se aplica a la fecha de vinculación.", "card"],
  ["resenas", "Reseñas", "Comentarios y calificaciones. El periodo se aplica a la fecha de publicación.", "reviews"],
];

function Choices({ title, group, options, selected, change, disabled }) {
  return <fieldset className="super-report-fieldset">
    <legend>{title}</legend>
    <div className="gym-grid">{options.map(([id, label, detail, icon]) =>
      <label key={id} className="gym-card super-option">
        <input type="radio" name={group} value={id} checked={selected === id} onChange={() => change(id)} disabled={disabled} />
        <span className="super-icon"><HomeIcon name={icon} /></span>
        <span><strong>{label}</strong><small>{detail}</small></span>
      </label>)}</div>
  </fieldset>;
}

export default function SuperReports({ catalog, params }) {
  const [scope, setScope] = useState(params.get("gym") ? "sede" : "consolidado");
  const [category, setCategory] = useState(params.get("categoria") === "resenas" ? "resenas" : "membresias");
  const [site, setSite] = useState(params.get("gym") ?? "");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [format, setFormat] = useState("pdf");
  const [status, setStatus] = useState(null);
  const [download] = useState(() => crearDescargaResenas({
    obtener: ({ category, ...options }) => (category === "membresias" ? obtenerReporteMembresias : obtenerReporteResenas)(options),
  }));
  const busy = status?.estado === "cargando";
  const invalid = Boolean(desde && hasta && desde > hasta);
  const selected = catalog.sedes.find(entry => entry.slug === site);
  const siteName = scope === "consolidado" ? "Todas las sedes vigentes" : selected?.nombre ?? "Selecciona una sede";
  const period = desde || hasta ? `${desde || "Desde el inicio"} → ${hasta || "Sin fecha final"}` : "Todas las fechas";

  useEffect(() => download.cancelar, [download]);

  function change(setter, value) {
    setter(value);
    setStatus(null);
  }

  function submit(event) {
    event.preventDefault();
    if (busy || invalid || (scope === "sede" && !selected)) return;
    void download.iniciar({ category, alcance: scope, gymSlug: selected?.slug, desde, hasta, formato: format }, setStatus);
  }

  return <main>
    <PageHeading title="Centro de reportes" description="Consulta y exporta información administrativa de J&J Gym."
      actions={<span className="gym-pill">Alcance global</span>} />
    <form className="gym-stack super-workflow" onSubmit={submit} aria-busy={busy}>
      <Choices title="1. Selecciona el alcance" group="alcance" options={scopes} selected={scope}
        change={value => change(setScope, value)} disabled={busy} />
      <Choices title="2. Tipo de reporte" group="tipo" options={reports} selected={category}
        change={value => change(setCategory, value)} disabled={busy} />
      <fieldset className="gym-card super-report-fieldset" disabled={busy}>
        <legend>3. Configuración</legend>
        <div className="gym-stack-sm">
          {scope === "sede" && (catalog.cargando ? <Feedback loading /> : catalog.error ?
            <Feedback error="No se pudieron cargar las sedes." retry={catalog.reintentar} /> :
            <label className="gym-field">Sede del reporte<select required value={selected?.slug ?? ""} onChange={event => change(setSite, event.target.value)}>
              <option value="">{catalog.sedes.length ? "Selecciona una sede" : "No hay sedes disponibles"}</option>
              {catalog.sedes.map(entry => <option key={entry.slug} value={entry.slug}>{entry.nombre}</option>)}
            </select></label>)}
          <p className="gym-muted">Las fechas son opcionales. Puedes dejar el rango abierto.</p>
          <div className="gym-grid">
            <label className="gym-field">Fecha inicial<input type="date" value={desde} max={hasta || undefined}
              aria-invalid={invalid} aria-describedby={invalid ? "super-report-range" : undefined} onChange={event => change(setDesde, event.target.value)} /></label>
            <label className="gym-field">Fecha final<input type="date" value={hasta} min={desde || undefined}
              aria-invalid={invalid} aria-describedby={invalid ? "super-report-range" : undefined} onChange={event => change(setHasta, event.target.value)} /></label>
          </div>
          {invalid && <p id="super-report-range" role="alert" className="gym-error">La fecha inicial debe ser anterior o igual a la fecha final.</p>}
          <label className="gym-field">Formato<select value={format} onChange={event => change(setFormat, event.target.value)}>
            <option value="pdf">PDF</option><option value="csv">CSV</option>
          </select></label>
        </div>
      </fieldset>
      <section className="gym-card gym-card-accent gym-stack-sm" aria-labelledby="super-report-summary">
        <h2 id="super-report-summary">Resumen del reporte</h2>
        <dl className="super-report-summary">
          <dt>Alcance</dt><dd>{scopes.find(([id]) => scope === id)[1]}</dd>
          <dt>Sedes</dt><dd>{siteName}</dd>
          <dt>Tipo</dt><dd>{reports.find(([id]) => category === id)[1]}</dd>
          <dt>Periodo</dt><dd>{period}</dd>
          <dt>Formato</dt><dd>{format.toUpperCase()}</dd>
        </dl>
      </section>
      <div className="gym-actions super-flow-actions">
        <button type="submit" className="gym-button gym-primary" disabled={busy || invalid || (scope === "sede" && !selected)} aria-busy={busy}>
          {busy ? "Generando…" : "Generar reporte"}
        </button>
      </div>
      <EstadoDescarga resultado={status} />
    </form>
    {/* Registro de pagos y vigencias por sede: solo lectura, sin acciones de pago. */}
    {category === "membresias" && <RegistroPagos className="gym-card super-workflow super-payments-registry" />}
  </main>;
}
