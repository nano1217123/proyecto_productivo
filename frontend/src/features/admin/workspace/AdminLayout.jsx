"use client";

import { Suspense } from "react";
import AdminReviews from "./AdminReviews";
import AdminClients from "./AdminClients";
import AdminHome from "./AdminHome";
import { Feedback, PageHeading } from "./AdminUI";
import AdminShell from "./AdminShell";

function renderWorkspace(context, children) {
  if (context.path === "/dashboard" && context.section === "") {
    return context.slug ? <AdminHome key={context.slug} {...context} /> : <main>
      <PageHeading title={`Hola, ${context.person.split(" ")[0]}`} description="Panel de administración de gimnasio." />
      <Feedback title="Todavía no tienes sedes asignadas."><p>Contacta con la administración de J&J Gym para obtener acceso a una sede.</p></Feedback>
    </main>;
  }
  if (context.path === "/dashboard" && context.section === "clientes") {
    return context.slug ? <AdminClients key={JSON.stringify([context.slug, context.params.get("vista"), context.params.get("accion")])} {...context} /> :
      <main><PageHeading title="Mis clientes" description="Gestiona las cuentas vinculadas." /><Feedback title="Todavía no tienes sedes asignadas." /></main>;
  }
  if (context.path === "/dashboard/resenas") {
    return context.slug ? <AdminReviews key={JSON.stringify([context.slug, context.params.get("estado"), context.params.get("responder")])} {...context} /> :
      <main><PageHeading title="Reseñas del gimnasio" description="Consulta y responde las reseñas de tu sede." /><Feedback title="Todavía no tienes sedes asignadas." /></main>;
  }
  return children;
}

export default function AdminLayout({ children }) {
  return <Suspense fallback={null}><AdminShell workspace={renderWorkspace}>{children}</AdminShell></Suspense>;
}
