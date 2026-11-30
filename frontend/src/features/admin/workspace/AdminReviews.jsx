"use client";

import { useCallback, useState } from "react";
import reviewsApi from "@/src/features/reviews/api/reviewsApi";
import MisResenas from "@/src/features/reviews/components/MisResenas";
import VotoUtil from "@/src/features/reviews/components/VotoUtil";
import ColaModeracion from "@/src/features/reviews/components/ColaModeracion";
import { Dialog, Feedback, PageHeading, Pagination, formatDate, useAction, useResource } from "./AdminUI";

const statuses = [["", "Todas"], ["pendiente", "Sin responder"], ["respondida", "Respondidas"]];

function Stars({ value }) {
  const rounded = Math.round(value);
  return <span className="gym-stars" role="img" aria-label={`${value} de 5 estrellas`}>{"★".repeat(rounded)}{"☆".repeat(5 - rounded)}</span>;
}

function Reply({ review, site, mode, close, done }) {
  const [text, setText] = useState(review.respuesta?.texto ?? "");
  const action = useAction();
  async function submit(event) {
    event.preventDefault();
    if (mode !== "retirar" && !text.trim()) return;
    const ok = await action.run(() => reviewsApi.manageOfficialReply(review.id, mode, text.trim()),
      "No se pudo guardar el cambio. Intenta de nuevo.");
    if (ok) done({ retirar: "Respuesta eliminada.", editar: "Respuesta actualizada.", publicar: "Respuesta publicada." }[mode]);
  }

  const label = { publicar: "Publicar respuesta", editar: "Guardar cambios", retirar: "Eliminar respuesta" }[mode];
  return <Dialog title={mode === "publicar" ? "Responder reseña" : mode === "editar" ? "Editar respuesta" : "¿Eliminar respuesta?"} close={close} busy={action.busy}>
    <form onSubmit={submit} className="gym-stack-sm">
      <div className="gym-card"><Stars value={review.calificacion} /><p>{review.comentario || "Sin comentario"}</p></div>
      <p className="gym-pill">Sede · {site}</p>
      {mode === "retirar" ? <p>Se retirará la respuesta oficial. La reseña seguirá disponible.</p> :
        <label className="gym-field">Respuesta oficial<textarea required rows={5} maxLength={1000} value={text} onChange={event => setText(event.target.value)} disabled={action.busy} />
          <small className="gym-muted">{text.length} / 1000 caracteres</small></label>}
      {action.error && <p role="alert" className="gym-error">{action.error}</p>}
      <div className="gym-actions"><button type="button" className="gym-button" disabled={action.busy} onClick={close}>Cancelar</button>
        <button className={`gym-button ${mode === "retirar" ? "gym-destructive" : "gym-primary"}`} disabled={action.busy || (mode !== "retirar" && !text.trim())} aria-busy={action.busy}>{label}</button></div>
    </form>
  </Dialog>;
}

export default function AdminReviews({ slug, name, params }) {
  const initial = { estadoRespuesta: params.get("estado") === "pendiente" ? "pendiente" : "", buscar: "", orden: "recientes", calificacion: "", pagina: 1 };
  const [query, setQuery] = useState(initial);
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState(params.get("responder"));
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState("");
  const [ownBusy, setOwnBusy] = useState(false);
  const data = useResource(useCallback(() => reviewsApi.getAdminReviewPage(slug, query), [slug, query]));
  const pending = useResource(useCallback(() => reviewsApi.getAdminReviewPage(slug, { estadoRespuesta: "pendiente" }), [slug]));
  const stats = data.data?.estadisticas ?? pending.data?.estadisticas;
  const options = statuses.map(([id, title]) => <button type="button" className="gym-button" key={id} aria-pressed={query.estadoRespuesta === id}
    onClick={() => change({ estadoRespuesta: id })}>{title}</button>);
  const directed = data.data?.resenas.find(review => review.id === target && !review.respuesta);
  const opened = editor ?? (directed ? { review: directed, mode: "publicar" } : null);

  function close() { setEditor(null); setTarget(null); }
  function change(fields) { setTarget(null); setQuery(current => ({ ...current, pagina: 1, ...fields })); }
  function reload() { data.reload(); pending.reload(); }
  function done(text) { close(); setNotice(text); reload(); }

  return <main>
    <PageHeading title="Reseñas del gimnasio" site={name} description="Consulta las valoraciones y responde como gimnasio." />
    <div className="gym-stack">
      {stats && <section className="gym-grid" aria-label="Valoraciones de la sede">
        <div className="gym-card gym-stack-sm"><h2>Calificación promedio</h2>
          {stats.promedio == null ? <p>Sin valoraciones</p> : <div className="gym-inline"><strong>{stats.promedio} / 5</strong><Stars value={stats.promedio} /></div>}
          <span>{stats.total} reseñas</span>
          {pending.data && <p className="gym-muted">{Math.max(0, pending.data.estadisticas.total - pending.data.paginacion.total)} respondidas · {pending.data.paginacion.total} sin responder</p>}
        </div>
        <div className="gym-card gym-stack-sm"><h2>Distribución</h2>
          {[...stats.distribucion].sort((a, b) => b.valor - a.valor).map(item => <div className="gym-rating-bar" key={item.valor}>
            <span>{item.valor} ★</span><meter min={0} max={Math.max(1, stats.total)} value={item.cantidad} aria-label={`Reseñas de ${item.valor} estrellas`} /><span>{item.cantidad}</span>
          </div>)}
        </div>
      </section>}
      <section className="gym-card gym-stack-sm" aria-label="Filtros de reseñas">
        <div className="gym-inline">{options}</div>
        <form className="gym-filters" onSubmit={event => { event.preventDefault(); change({ buscar: search.trim() }); }}>
          <label className="gym-field">Buscar en comentarios<input type="search" maxLength={120} value={search} onChange={event => setSearch(event.target.value)} /></label>
          <label className="gym-field">Calificación<select value={query.calificacion} onChange={event => change({ calificacion: event.target.value })}>
            <option value="">Todas</option>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} de 5</option>)}</select></label>
          <label className="gym-field">Orden<select value={query.orden} onChange={event => change({ orden: event.target.value })}>
            <option value="recientes">Más recientes</option><option value="antiguas">Más antiguas</option>
            <option value="mejor">Mayor calificación</option><option value="peor">Menor calificación</option></select></label>
          <button className="gym-button">Buscar</button>
        </form>
      </section>
      {notice && <p role="status" className="gym-success">{notice}</p>}
      {target && data.data && !directed && <p role="status">La reseña ya no aparece entre las pendientes de esta sede.</p>}
      {data.loading ? <Feedback loading /> : data.error ? <Feedback error="No se pudieron cargar las reseñas." retry={reload} /> :
        !data.data.resenas.length ? <Feedback title={stats?.total ? "Ninguna reseña coincide con los filtros." : "Todavía no hay reseñas."} /> :
        <section className="gym-stack-sm" aria-label="Reseñas">
          {data.data.resenas.map(review => <article key={review.id} className="gym-card gym-stack-sm">
            <div className="gym-card-head"><div className="gym-inline"><Stars value={review.calificacion} />
              <time className="gym-muted" dateTime={review.creado_en}>{formatDate(review.creado_en)}</time></div>
              <span className="gym-pill">{review.respuesta ? "Respondida" : "Sin respuesta"}</span></div>
            <p className="gym-review-comment">{review.comentario || "Sin comentario"}</p>
            <VotoUtil resena={{ ...review, puede_votar: false }} />
            {review.respuesta ? <div className="gym-card gym-card-accent gym-stack-sm"><h3>Respuesta oficial · {name}</h3>
              <p className="gym-review-comment">{review.respuesta.texto}</p><div className="gym-actions">
                <button className="gym-button" onClick={() => setEditor({ review, mode: "editar" })}>Editar respuesta</button>
                <button className="gym-button" onClick={() => setEditor({ review, mode: "retirar" })}>Eliminar respuesta</button>
              </div></div> : <div className="gym-actions"><button className="gym-button gym-primary" onClick={() => setEditor({ review, mode: "publicar" })}>Responder</button></div>}
          </article>)}
          <Pagination page={data.data.paginacion.pagina} pages={data.data.paginacion.paginas} change={pagina => change({ pagina })} />
        </section>}
      <ColaModeracion gymSlug={slug} actualizarResenas={reload} integrada />
      <details className="gym-card"><summary>Mis reseñas de esta sede</summary>
        <MisResenas sedeFiltro={slug} nombreSede={() => name} alCambiar={reload} ocupado={ownBusy}
          iniciarGestion={() => { if (ownBusy) return false; setOwnBusy(true); return true; }}
          finalizarGestion={() => setOwnBusy(false)} />
      </details>
    </div>
    {opened && <Reply {...opened} site={name} close={close} done={done} />}
  </main>;
}
