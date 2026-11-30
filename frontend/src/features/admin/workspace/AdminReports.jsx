"use client";

import Link from "next/link";
import { useState } from "react";
import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";
import ReviewsReportTab from "@/src/features/reviews/components/ReviewsReportTab";
import { PageHeading } from "./AdminUI";

const reports = [
  ["membresias", "Reporte de membresías", "Exporta los vínculos actuales de los clientes.", "card"],
  ["resenas", "Reporte de reseñas", "Exporta comentarios y calificaciones de la sede.", "reviews"],
];

export default function AdminReports({ slug, name, params }) {
  const [category, setCategory] = useState(params.get("categoria") === "resenas" ? "resenas" : "membresias");
  return <main>
    <PageHeading title="Centro de reportes" site={name} description="Configura y descarga los reportes de tu gimnasio." />
    <div className="gym-stack">
      <section className="gym-stack-sm" aria-labelledby="gym-report-type">
        <h2 id="gym-report-type">Selecciona un reporte</h2>
        <div className="gym-grid">{reports.map(([id, label, description, icon]) =>
          <button key={id} type="button" aria-pressed={category === id} className="gym-card gym-report-choice" onClick={() => setCategory(id)}>
            <HomeIcon name={icon} /><strong>{label}</strong><small className="gym-muted">{description}</small>
          </button>)}</div>
      </section>
      <Link className="gym-secondary-link" href="/dashboard/reportes?categoria=personales">Mis reportes personales</Link>
      <ReviewsReportTab key={category} sede={{ id: slug, nombre: name }} membresias={category === "membresias"} />
    </div>
  </main>;
}
