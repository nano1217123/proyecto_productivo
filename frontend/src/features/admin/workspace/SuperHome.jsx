"use client";

import Link from "next/link";
import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";
import { Feedback, PageHeading, initials } from "./AdminUI";
import { globalGroups } from "./AdminShell";

export default function SuperHome({ catalog }) {
  const shortcuts = [...globalGroups[1][1].slice(1), ...globalGroups[2][1]];
  const descriptions = [
    "Consulta clientes y gestiona sus vinculaciones.",
    "Supervisa valoraciones, respuestas y denuncias.",
    "Exporta membresías y reseñas por sede o en conjunto.",
    "Gestiona las imágenes del catálogo compartido.",
  ];

  return <main>
    <PageHeading eyebrow="Administración general" title="Superadministración"
      description="Gestiona y supervisa la plataforma J&J Gym." actions={<span className="gym-pill"><HomeIcon name="globe" />Alcance global</span>} />
    <div className="gym-stack">
      <section className="gym-card gym-card-accent super-hero">
        <div className="gym-stack-sm">
          <h2>Gestión de administradores</h2>
          <p>Asigna administradores a una o varias sedes de J&J Gym.</p>
          <div><Link href="/dashboard?seccion=crear-admin&accion=asignar" className="gym-button gym-primary">Asignar administrador</Link></div>
        </div>
        <span className="super-icon"><HomeIcon name="shield" /></span>
      </section>
      <section className="gym-stack-sm" aria-labelledby="super-shortcuts">
        <h2 id="super-shortcuts">Accesos rápidos</h2>
        <div className="gym-grid">{shortcuts.map(([id, title, icon, href], index) => <Link key={id} href={href} className="gym-card super-shortcut">
          <span className="super-icon"><HomeIcon name={icon} /></span>
          <div><h3>{title}</h3><p className="gym-muted">{descriptions[index]}</p></div>
          <HomeIcon name="arrow" />
        </Link>)}</div>
      </section>
      <section className="gym-stack-sm" aria-labelledby="super-sites">
        <h2 id="super-sites">Sedes registradas {catalog.sedes.length > 0 && <span className="gym-pill">{catalog.sedes.length}</span>}</h2>
        {catalog.cargando ? <Feedback loading /> : catalog.error ?
          <Feedback error="No se pudo cargar el catálogo de sedes." retry={catalog.reintentar} /> :
          catalog.sedes.length ? <ul className="gym-list">{catalog.sedes.map(site => <li className="gym-list-row" key={site.slug}>
            <div><strong>{site.nombre}</strong>{site.ubicacion && <p className="gym-muted">{site.ubicacion}</p>}</div>
            <Link className="gym-button" href={`/dashboard?seccion=clientes&sede=${encodeURIComponent(site.slug)}`}>Ver clientes</Link>
          </li>)}</ul> : <Feedback title="Todavía no hay sedes registradas." />}
      </section>
    </div>
  </main>;
}

export function SuperProfile({ profile, person }) {
  return <main>
    <PageHeading title="Perfil" description="Consulta los datos de tu cuenta administrativa." />
    <section className="gym-card gym-stack-sm">
      <div className="gym-inline"><span className="gym-avatar" aria-hidden="true">{initials(person)}</span>
        <div><h2>{person}</h2>{profile.correo && <p className="gym-muted">{profile.correo}</p>}</div></div>
      <div className="gym-inline"><span className="gym-pill">Superadministrador</span><span className="gym-pill">Alcance global</span></div>
      <div className="gym-inline">
        <Link href="/dashboard/resenas?vista=propias" className="gym-button">Mis reseñas</Link>
        <Link href="/dashboard/reportes?categoria=personales" className="gym-button">Mis reportes</Link>
      </div>
    </section>
  </main>;
}
