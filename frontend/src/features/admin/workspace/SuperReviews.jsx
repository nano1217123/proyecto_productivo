"use client";

import { useRef, useState } from "react";
import MisResenas from "@/src/features/reviews/components/MisResenas";
import reviewsApi from "@/src/features/reviews/api/reviewsApi";
import ColaModeracion from "@/src/features/reviews/components/ColaModeracion";
import VotoUtil from "@/src/features/reviews/components/VotoUtil";
import { Feedback, PageHeading, Pagination, formatDate, useResource } from "./AdminUI";

const pageSize = 10;

export default function SuperReviews({ catalog }) {
  const list = useResource(reviewsApi.getAllReviews);
  const [moderation, setModeration] = useState(null);
  const [showModeration, setShowModeration] = useState(false);
  const [scope, setScope] = useState("");
  const [rating, setRating] = useState("");
  const [reply, setReply] = useState("");
  const [page, setPage] = useState(1);
  const scoped = list.data?.filter(review => !scope || review.gym_slug === scope) ?? [];
  const responded = scoped.filter(review => review.respuesta).length;
  const average = scoped.length ? (scoped.reduce((sum, review) => sum + review.calificacion, 0) / scoped.length)
    .toLocaleString("es-CO", { maximumFractionDigits: 1 }) : null;
  const rows = scoped.filter(review => (!rating || review.calificacion === Number(rating)) &&
    (!reply || Boolean(review.respuesta) === (reply === "responded")));
  const pages = Math.ceil(rows.length / pageSize);
  const current = Math.min(page, pages || 1);

  return <main>
    <PageHeading title={moderation ? "Reseñas y moderación" : "Reseñas de gimnasios"}
      description="Consulta las valoraciones visibles y las respuestas oficiales de las sedes."
      actions={<span className="gym-pill">Alcance global</span>} />
    <div className="gym-stack">
      {moderation && <nav className="gym-inline" aria-label="Secciones de reseñas">
        <button type="button" className="gym-button" aria-pressed={!showModeration} onClick={() => setShowModeration(false)}>Todas las reseñas</button>
        <button type="button" className="gym-button" aria-pressed={showModeration} onClick={() => setShowModeration(true)}>Moderación</button>
      </nav>}
      <div hidden={!showModeration && moderation === true}>
        <ColaModeracion global workspace showContent={showModeration} nombreSede={catalog.nombreSede}
          onAvailability={setModeration} actualizarResenas={list.reload} />
      </div>
      {(!showModeration || !moderation) && <div className="gym-stack">
        {catalog.error && <Feedback error="No se pudieron cargar los nombres de las sedes." retry={catalog.reintentar} />}
        <section className="gym-card gym-filters" aria-label="Filtros de reseñas">
          <label className="gym-field">Sede<select value={scope} onChange={event => { setScope(event.target.value); setPage(1); }}>
            <option value="">Todas las sedes</option>
            {catalog.sedes.map(site => <option key={site.slug} value={site.slug}>{site.nombre}</option>)}
          </select></label>
          <label className="gym-field">Calificación<select value={rating} onChange={event => { setRating(event.target.value); setPage(1); }}>
            <option value="">Todas</option>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} de 5</option>)}
          </select></label>
          <label className="gym-field">Respuesta oficial<select value={reply} onChange={event => { setReply(event.target.value); setPage(1); }}>
            <option value="">Todas</option><option value="responded">Respondidas</option><option value="pending">Sin respuesta</option>
          </select></label>
        </section>
        {list.loading ? <Feedback loading /> : list.error
          ? <Feedback error="No se pudieron cargar las reseñas." retry={list.reload} /> : <>
            <section className="gym-stack-sm" aria-label="Resumen de reseñas visibles">
              <h2>{scope ? catalog.nombreSede(scope) : "Todas las sedes"}</h2>
              <div className="gym-metrics">
                {[["Valoración promedio", average == null ? "—" : `${average} / 5`], ["Reseñas visibles", scoped.length],
                  ["Respondidas", responded], ["Sin respuesta", scoped.length - responded]].map(([label, value]) =>
                  <div key={label} className="gym-card gym-metric"><span>{label}</span><strong>{value}</strong></div>)}
              </div>
            </section>
            {!rows.length ? <Feedback title={list.data.length ? "No hay reseñas que coincidan con los filtros." : "Todavía no hay reseñas visibles."} /> :
              <section className="gym-stack-sm" aria-label="Reseñas visibles">
                {rows.slice((current - 1) * pageSize, current * pageSize).map(review => {
                  const stars = Math.round(review.calificacion);
                  const site = catalog.nombreSede(review.gym_slug);
                  return <article key={review.id} className="gym-card gym-stack-sm">
                    <div className="gym-card-head">
                      <div className="gym-inline">
                        <span className="gym-pill">{site}</span>
                        <time className="gym-muted" dateTime={review.creado_en}>{formatDate(review.creado_en)}</time>
                      </div>
                      <span className="gym-muted">{review.respuesta ? "Respondida" : "Sin respuesta"}</span>
                    </div>
                    <span className="gym-stars" role="img" aria-label={`${review.calificacion} de 5 estrellas`}>{"★".repeat(stars)}{"☆".repeat(5 - stars)}</span>
                    <p className="gym-review-comment">{review.comentario || "Sin comentario"}</p>
                    {review.respuesta && <div className="gym-card gym-card-accent gym-stack-sm">
                      <h3>Respuesta oficial · {site}</h3><p className="gym-review-comment">{review.respuesta.texto}</p>
                    </div>}
                    <VotoUtil resena={{ ...review, puede_votar: false }} />
                  </article>;
                })}
                <Pagination page={current} pages={pages} change={setPage} />
              </section>}
          </>}
      </div>}
    </div>
  </main>;
}


export function SuperOwnReviews({ catalog }) {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return <main>
    <PageHeading title="Reseñas de mi cuenta" description="Consulta las reseñas publicadas con tu cuenta." />
    <div className="gym-card">
      <MisResenas nombreSede={catalog.nombreSede} ocupado={busy}
        iniciarGestion={() => {
          if (lock.current) return false;
          lock.current = true;
          setBusy(true);
          return true;
        }}
        finalizarGestion={() => {
          lock.current = false;
          setBusy(false);
        }} />
    </div>
  </main>;
}
