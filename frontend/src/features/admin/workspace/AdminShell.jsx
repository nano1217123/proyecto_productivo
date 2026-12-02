"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/src/features/auth/context/AuthContext";
import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";
import DashboardNavigation from "@/src/features/dashboard/views/DashboardNavigation";
import { useSedes } from "@/src/features/sedes/hooks/useSedes";
import { claveSedeAdmin, leerSedeAdmin } from "../hooks/useAdminDashboard";
import { Feedback, closeDetailsOnEscape, initials } from "./AdminUI";

const base = "/dashboard";
const groups = [
  ["General", [["", "Inicio", "house", base]]],
  ["Gestión", [
    ["clientes", "Clientes", "routine", base + "?seccion=clientes"],
    ["resenas", "Reseñas", "reviews", base + "/resenas"],
    ["reportes", "Reportes", "trend", base + "/reportes"],
  ]],
  ["Gimnasio", [
    ["configuracion", "Información de sede", "house", base + "?seccion=configuracion"],
    // Catálogo global: los cambios de imágenes se ven en todas las sedes.
    ["imagenes", "Imágenes de ejercicios", "training", base + "?seccion=imagenes"],
  ]],
  ["Cuenta", [
    ["suscripcion", "Suscripción y pagos", "card", base + "?seccion=suscripcion"],
    ["perfil", "Mi perfil", "person", base + "/perfil"],
  ]],
];
// El catálogo de ejercicios (y sus imágenes) es global: lo ven todas las sedes.
// El super_admin lo gestiona desde «Plataforma» y el admin desde «Gimnasio».
export const globalGroups = [
  ["General", [["", "Inicio", "house", base]]],
  ["Administración", [
    ["crear-admin", "Administradores", "shield", base + "?seccion=crear-admin"],
    ["clientes", "Clientes por sede", "people", base + "?seccion=clientes"],
    ["resenas", "Reseñas y moderación", "reviews", base + "/resenas"],
    ["reportes", "Reportes", "trend", base + "/reportes"],
  ]],
  ["Plataforma", [["imagenes", "Catálogo de ejercicios", "training", base + "?seccion=imagenes"]]],
  ["Cuenta", [["perfil", "Mi perfil", "person", base + "/perfil"]]],
];

function GymShell({ profile, children }) {
  const global = profile.tipo_usuario === "super_admin";
  const navigationGroups = global ? globalGroups : groups;
  const modules = navigationGroups.flatMap(([, items]) => items);
  const path = usePathname();
  const params = useSearchParams();
  const { logout } = useAuth();
  const catalog = useSedes();
  const allowed = global ? [] : profile.sedes_administradas ?? [];
  const storageKey = claveSedeAdmin(profile);
  const [selected, setSelected] = useState(null);
  const [ready, setReady] = useState(false);
  const [logoutState, setLogoutState] = useState("");
  const requested = params.get("gym");
  const slug = allowed.includes(selected) ? selected : allowed[0];
  const name = slug ? catalog.nombreSede(slug) : "";
  const subsection = params.get("seccion");
  const section = path === base ? (modules.some(([id, , , href]) => id === subsection && href.startsWith(base + "?")) ? subsection : "")
    : path.startsWith(base + "/pagos") ? "suscripcion" : path.split("/")[2];
  const current = modules.find(([id]) => id === section);
  const person = [profile.nombres, profile.apellidos].filter(Boolean).join(" ") || "Administrador";

  useEffect(() => {
    if (global) return;
    const initial = [requested, leerSedeAdmin(storageKey), allowed[0]].find(value => allowed.includes(value));
    setSelected(initial);
    if (initial) {
      try { sessionStorage.setItem(storageKey, initial); } catch { /* optional storage */ }
    }
    setReady(true);
    // The persistent layout owns the selection after initial entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, global]);

  useEffect(() => {
    if (path !== base) return;
    const title = current?.[0] ? `${current[1]} | J&J GYM` : global ? "Superadministración | J&J GYM" : "Panel administrativo | J&J GYM";
    const previous = document.title;
    document.title = title;
    return () => { if (document.title === title) document.title = previous; };
  }, [path, current, global]);

  function choose(value) {
    if (!allowed.includes(value) || value === slug) return;
    const url = new URL(window.location.href);
    if (params.has("accion") || params.has("responder")) {
      url.searchParams.delete("accion");
      url.searchParams.delete("responder");
      window.history.replaceState(null, "", url);
    }
    setSelected(value);
    try { sessionStorage.setItem(storageKey, value); } catch { /* optional storage */ }
  }

  async function signOut() {
    if (logoutState === "pending") return;
    setLogoutState("pending");
    try { await logout(); } catch { setLogoutState("error"); }
  }

  function navigation() {
    return <nav aria-label={global ? "Superadministración" : "Administración de gimnasio"}>{navigationGroups.map(([label, items]) =>
      <div className="gym-nav-group" key={label}>
        <p>{label}</p>
        {items.map(([id, title, icon, href]) => <Link key={id} href={href}
          aria-current={current?.[0] === id ? "page" : undefined}
          onClick={event => { const menu = event.currentTarget.closest("details"); if (menu) menu.open = false; }}>
          <HomeIcon name={icon} />{title}
        </Link>)}
      </div>)}</nav>;
  }

  const picker = allowed.length > 1 && <label className="gym-site-picker">
    <span className="gym-visually-hidden">Sede activa</span>
    <select disabled={!ready} value={slug ?? ""} onChange={event => choose(event.target.value)}>
      {allowed.map(id => <option key={id} value={id}>{catalog.nombreSede(id)}</option>)}
    </select>
  </label>;
  const exit = <button type="button" className="gym-button" onClick={signOut} disabled={logoutState === "pending"}>
    <HomeIcon name="exit" />{logoutState === "pending" ? "Cerrando sesión…" : "Cerrar sesión"}
  </button>;
  const exitError = logoutState === "error" && <p role="alert">No se pudo cerrar la sesión.</p>;

  const role = global ? "Superadministrador" : "Administración de gimnasio";
  return <div className={global ? "gym-shell super-shell" : "gym-shell"}>
    <a href="#gym-content" className="gym-skip">Ir al contenido</a>
    <aside className="gym-sidebar">
      <Link href={base} className="gym-brand"><img src="/landing/icon.svg" alt="" width="32" height="32" /> J&amp;J GYM</Link>
      <div className="gym-site"><HomeIcon name={global ? "globe" : "house"} /><div><small>{global ? "Control global" : "Sede activa"}</small>{picker || <strong>{global ? role : name || "Sin sede asignada"}</strong>}</div></div>
      {navigation()}
      <div className="gym-side-account"><Link href={base + "/perfil"} className="gym-side-person" aria-label={`Mi perfil: ${person}`}><strong>{person}</strong></Link><small>{role}</small>{exit}{exitError}</div>
    </aside>
    <div className="gym-body">
      <header className="gym-topbar">
        <details className="gym-mobile-menu" onKeyDown={closeDetailsOnEscape}>
          <summary aria-label="Menú de navegación"><HomeIcon name="menu" /></summary>
          {navigation()}
        </details>
        <strong className="gym-module">{current?.[1] ?? "Panel"}</strong>
        <div className="gym-top-actions">
          {picker && <div className="gym-mobile-picker">{picker}</div>}
          <span className={picker ? "gym-site-label gym-desktop-site" : "gym-site-label"}>{global ? <span className="gym-pill">Alcance global</span> : name || "Sin sede asignada"}</span>
          <details className="gym-account" onKeyDown={closeDetailsOnEscape}>
            <summary aria-label={`Cuenta de ${person}`}><span className="gym-avatar">{initials(person)}</span><span>{global ? role : person}</span></summary>
            <div><strong>{person}</strong><small>{role}</small><Link className="gym-button" href={base + "/perfil"} onClick={event => { event.currentTarget.closest("details").open = false; }}><HomeIcon name="person" />Mi perfil</Link>{exit}{exitError}</div>
          </details>
        </div>
      </header>
      <div id="gym-content" tabIndex={-1} className="gym-content">
        {(global || ready) ? children({ slug, name, person, catalog, section, path, params, global, profile }) : <Feedback loading />}
      </div>
    </div>
  </div>;
}

export default function AdminShell({ children, workspace }) {
  const { profile } = useAuth();
  if (["admin", "super_admin"].includes(profile?.tipo_usuario)) {
    return <GymShell key={profile.idusuario} profile={profile}>
      {context => workspace(context, children)}
    </GymShell>;
  }
  return <div className="dashboard-layout"><DashboardNavigation /><div className="dashboard-content">{children}</div></div>;
}
