"use client";

import { useCallback } from "react";
import Link from "next/link";
import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";
import reviewsApi from "@/src/features/reviews/api/reviewsApi";
import { sedesApi } from "@/src/features/sedes/api/sedesApi";
import { paymentsApi } from "@/src/features/payments/api/paymentsApi";
import { estadoSuscripcion, nombrePlan } from "@/src/features/payments/lib/payments";
import { Feedback, PageHeading, formatDate, useResource } from "./AdminUI";

const reviewsUrl = "/dashboard/resenas";
const clientsUrl = "/dashboard?seccion=clientes";
const subscriptionUrl = "/dashboard?seccion=suscripcion";
const quick = [
  [clientsUrl + "&accion=vincular", "Vincular cliente", "Busca una cuenta registrada por correo.", "routine"],
  [clientsUrl + "&vista=invitar&accion=generar", "Invitar cliente", "Genera un enlace de un solo uso.", "exit"],
  [reviewsUrl, "Gestionar reseñas", "Consulta opiniones y publica respuestas.", "reviews"],
  ["/dashboard/reportes", "Generar reporte", "Exporta información de esta sede.", "trend"],
];

export default function AdminHome({ slug, name, person }) {
  const clients = useResource(useCallback(() => sedesApi.listarClientes(slug), [slug]));
  const reviews = useResource(useCallback(() =>
    reviewsApi.getAdminReviewPage(slug, { estadoRespuesta: "pendiente" }), [slug]));
  const subscription = useResource(useCallback(async () =>
    (await paymentsApi.getOptions()).find(option => option.gym_slug === slug) ?? null, [slug]));
  const stats = reviews.data?.estadisticas;
  const metrics = [
    ["Clientes vinculados", clients.data?.length, "routine", clientsUrl],
    ["Calificación promedio", stats?.promedio == null ? undefined : `${stats.promedio} / 5`, "trophy", reviewsUrl],
    ["Total de reseñas", stats?.total, "reviews", reviewsUrl],
    ["Sin respuesta", reviews.data?.paginacion.total, "time", reviewsUrl + "?estado=pendiente"],
  ];

  return <main>
    <PageHeading title={`Hola, ${person === "Administrador" ? "administrador" : person.split(" ")[0]}`} site={name} description="Gestiona tus clientes y mantente al tanto de la actividad de tu gimnasio." />
    <div className="gym-stack">
      <section className="gym-stack-sm" aria-labelledby="gym-summary">
        <h2 id="gym-summary">Resumen de tu sede</h2>
        {clients.loading || reviews.loading ? <Feedback loading /> :
          <div className="gym-metrics">{metrics.map(([label, value, icon, url]) =>
            <Link key={label} href={url} className="gym-card gym-metric">
              <HomeIcon name={icon} /><strong>{value ?? "—"}</strong><span>{label}</span>
              {value === undefined && <small>{label === "Calificación promedio" && stats?.total === 0 ? "Sin valoraciones" : "Dato no disponible"}</small>}
            </Link>)}</div>}
        {clients.error && <Feedback error="No se pudo consultar el total de clientes." retry={clients.reload} />}
      </section>
      <section className="gym-stack-sm" aria-labelledby="gym-quick">
        <h2 id="gym-quick">Acciones rápidas</h2>
        <div className="gym-grid">{quick.map(([url, label, description, icon]) =>
          <Link key={url} href={url} className="gym-card gym-metric">
            <HomeIcon name={icon} /><h3>{label}</h3><small>{description}</small>
          </Link>)}</div>
      </section>
      <section className="gym-card">
        <header className="gym-card-head"><h2>Reseñas pendientes</h2><Link className="gym-button" href={reviewsUrl}>Ver todas</Link></header>
        {reviews.loading ? <Feedback loading /> : reviews.error ? <Feedback error="No se pudieron consultar las reseñas." retry={reviews.reload} /> :
          !reviews.data.resenas.length ? <p className="gym-muted">Estás al día con las respuestas de esta sede.</p> :
            <div className="gym-stack-sm">{reviews.data.resenas.slice(0, 3).map(review => <article key={review.id} className="gym-review-row">
              <div className="gym-stack-sm"><div className="gym-inline"><span className="gym-pill">{review.calificacion} de 5</span>
                <time className="gym-muted" dateTime={review.creado_en}>{formatDate(review.creado_en)}</time></div>
                <p className="gym-preview-text">{review.comentario || "Sin comentario"}</p></div>
              <Link className="gym-button" href={`${reviewsUrl}?estado=pendiente&responder=${encodeURIComponent(review.id)}`}>Responder</Link>
            </article>)}</div>}
      </section>
      <section className="gym-card gym-card-accent">
        <header className="gym-card-head"><h2>Suscripción del gimnasio</h2>
          <Link className="gym-button" href={subscriptionUrl}>Gestionar suscripción</Link></header>
        {subscription.loading ? <Feedback loading /> : subscription.error ? <Feedback error="No se pudo consultar la suscripción." retry={subscription.reload} /> :
          subscription.data ? <div className="gym-inline"><strong>{nombrePlan(subscription.data.plan)}</strong>
            <span className="gym-pill">{estadoSuscripcion(subscription.data.suscripcion).etiqueta}</span></div> :
            <p>Información de suscripción no disponible.</p>}
      </section>
    </div>
  </main>;
}
