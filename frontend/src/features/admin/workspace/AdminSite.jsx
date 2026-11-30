import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";
import { Feedback, PageHeading } from "./AdminUI";

const photos = {
  "jj-poblado": "/landing/poblado.webp",
  "power-laureles": "/landing/laureles.webp",
  "fit-belen": "/landing/belen.webp",
};

export default function AdminSite({ slug, name, catalog }) {
  const site = catalog.sede(slug);
  return <main>
    <PageHeading title="Mi sede" description="Consulta la información registrada de tu gimnasio." />
    {catalog.cargando ? <Feedback loading /> : !site ? <Feedback error="La información de esta sede no está disponible." retry={catalog.error ? catalog.reintentar : undefined} /> :
      <div className="gym-stack">
        <article className="gym-card gym-site-profile">
          {photos[slug] ? <img src={photos[slug]} alt="" /> : <div className="gym-photo-placeholder"><HomeIcon name="house" /></div>}
          <div><h2>{name}</h2><p className="gym-muted">{site.ubicacion}</p></div>
        </article>
        <section className="gym-card gym-stack-sm">
          <h2>Información general</h2>
          <dl className="gym-grid gym-site-data"><div><dt>Nombre</dt><dd>{name}</dd></div><div><dt>Ubicación</dt><dd>{site.ubicacion}</dd></div></dl>
        </section>
      </div>}
  </main>;
}
