"use client";

import { Suspense } from "react";
import ReportesPersonales from "@/src/features/training/components/ReportesPersonales";
import PaymentOptions from "@/src/features/payments/components/PaymentOptions";
import AdminImages from "./AdminImages";
import AdminReports from "./AdminReports";
import AdminSite from "./AdminSite";
import AdminReviews from "./AdminReviews";
import AdminClients from "./AdminClients";
import AdminHome from "./AdminHome";
import { Feedback, PageHeading } from "./AdminUI";
import AdminShell from "./AdminShell";
import SuperReports from "./SuperReports";
import SuperReviews, { SuperOwnReviews } from "./SuperReviews";
import SuperClients from "./SuperClients";
import SuperAdministrators from "./SuperAdministrators";
import SuperHome, { SuperProfile } from "./SuperHome";

function renderWorkspace(context, children) {
  if (context.global) {
    if (context.path === "/dashboard" && context.section === "") return <SuperHome {...context} />;
    if (context.path === "/dashboard" && context.section === "crear-admin") {
      return <SuperAdministrators catalog={context.catalog} assigning={context.params.get("accion") === "asignar"} />;
    }
    if (context.path === "/dashboard" && context.section === "clientes") {
      const site = context.params.get("sede");
      return <SuperClients key={site ?? ""} catalog={context.catalog} initialSite={site} />;
    }
    if (context.path === "/dashboard" && context.section === "perfil") return <SuperProfile {...context} />;
    if (context.path === "/dashboard" && context.section === "imagenes") return <AdminImages global />;
    if (context.path === "/dashboard/resenas") {
      return context.params.get("vista") === "propias" ? <SuperOwnReviews catalog={context.catalog} /> : <SuperReviews catalog={context.catalog} />;
    }
    if (context.path === "/dashboard/reportes") {
      if (context.params.get("categoria") === "personales") return <main>
        <PageHeading title="Mis reportes" description="Exporta tu actividad personal." />
        <ReportesPersonales enCentro />
      </main>;
      return <SuperReports key={context.params.toString()} {...context} />;
    }
    if (context.path === "/dashboard/pagos" || context.path.startsWith("/dashboard/pagos/")) return <main>
      <PageHeading title="Suscripción y pagos" description="Esta sección está disponible para los perfiles autorizados a gestionar sus pagos." />
    </main>;
    return children;
  }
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
  if (context.path === "/dashboard/reportes") {
    if (context.params.get("categoria") === "personales") return <main>
      <PageHeading title="Mis reportes" description="Exporta tu actividad personal." />
      <ReportesPersonales enCentro />
    </main>;
    return context.slug ? <AdminReports key={JSON.stringify([context.slug, context.params.get("categoria")])} {...context} /> :
      <main><PageHeading title="Centro de reportes" description="Descarga los reportes de tu sede." /><Feedback title="Todavía no tienes sedes asignadas." /></main>;
  }
  if (context.path === "/dashboard" && context.section === "configuracion") {
    return context.slug ? <AdminSite key={context.slug} {...context} /> :
      <main><PageHeading title="Mi sede" description="Consulta la información de tu gimnasio." /><Feedback title="Todavía no tienes sedes asignadas." /></main>;
  }
  if (context.path === "/dashboard" && context.section === "imagenes") return <AdminImages />;
  if ((context.path === "/dashboard" && context.section === "suscripcion") || context.path === "/dashboard/pagos") {
    return <main><PageHeading title="Suscripción y pagos" site={context.name}
      description="Gestiona la suscripción de la sede a J&J Gym. Los clientes abonan su membresía directamente al gimnasio." />
      {context.slug ? <PaymentOptions key={context.slug} gymSlug={context.slug} embedded /> :
        <Feedback title="Todavía no tienes sedes asignadas." />}
    </main>;
  }
  return children;
}

export default function AdminLayout({ children }) {
  return <Suspense fallback={null}><AdminShell workspace={renderWorkspace}>{children}</AdminShell></Suspense>;
}
