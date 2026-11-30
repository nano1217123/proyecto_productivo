"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { sedesApi } from "@/src/features/sedes/api/sedesApi";
import BuscarCuenta, { VistaCuenta } from "../components/BuscarCuenta";
import InvitacionesSedeTab from "../components/InvitacionesSedeTab";
import { Dialog, Feedback, PageHeading, Pagination, closeDetailsOnEscape, formatDate, initials, useAction, useResource } from "./AdminUI";

const url = "/dashboard?seccion=clientes";
const pageSize = 10;
const fullName = account => [account.nombres, account.apellidos].filter(Boolean).join(" ");

export function LinkClient({ slug: initialSlug, name, catalog, done, close }) {
  const [slug, setSlug] = useState(initialSlug ?? "");
  const destination = catalog ? catalog.nombreSede(slug) : name;
  const [account, setAccount] = useState(null);
  const action = useAction();
  let warning;
  if (account) {
    if (!account.email_verified) warning = "El cliente debe verificar su correo.";
    else if (account.tipo_usuario === "cliente" && account.sede) warning = account.sede === slug
      ? "Esta cuenta ya está vinculada a la sede." : "La cuenta ya tiene una vinculación activa.";
    else if (!["cliente", "usuario_particular"].includes(account.tipo_usuario)) warning = "Esta cuenta no es elegible para la vinculación.";
  }

  async function confirm() {
    if (!account || warning || !slug) return;
    const ok = await action.run(() => sedesApi.vincularCliente(slug, { usuarioId: account.idusuario, correo: account.correo }),
      "No se pudo vincular la cuenta. Verifica su estado e intenta de nuevo.");
    if (ok) done("Cliente vinculado correctamente.");
  }

  return <Dialog title="Vincular cliente" close={close} busy={action.busy}>
    <div className="gym-stack-sm">
      {!catalog && <p className="gym-card gym-card-accent"><small>Sede de destino</small><br /><strong>{destination}</strong></p>}
      <BuscarCuenta safeErrors workspace={!!catalog} onResultado={result => { setAccount(result); action.clear(); }} deshabilitado={action.busy} />
      {account && <VistaCuenta workspace={!!catalog} cuenta={account} ocultarSedes={!catalog} nombreSede={catalog?.nombreSede} />}
      {catalog && <>
        <label className="gym-field">Sede de destino<select value={slug} disabled={action.busy} onChange={event => {
          setSlug(event.target.value);
          action.clear();
        }}>
          <option value="">Selecciona una sede</option>
          {catalog.sedes.map(site => <option key={site.slug} value={site.slug}>{site.nombre}</option>)}
        </select></label>
        {account && slug && !warning && <p className="gym-card gym-card-accent">
          {account.correo} quedará vinculada como cliente de {destination}.
        </p>}
      </>}
      {warning && <p role="status" className="gym-error">{warning}</p>}
      {action.error && <p role="alert" className="gym-error">{action.error}</p>}
      <div className="gym-actions">
        <button type="button" className="gym-button" onClick={close} disabled={action.busy}>Cancelar</button>
        <button type="button" className="gym-button gym-primary" onClick={confirm} disabled={!account || !slug || !!warning || action.busy} aria-busy={action.busy}>Confirmar vinculación</button>
      </div>
    </div>
  </Dialog>;
}

export default function AdminClients({ slug, name, params }) {
  const data = useResource(useCallback(() => sedesApi.listarClientes(slug), [slug]));
  const invitations = params.get("vista") === "invitar";
  const available = useResource(useCallback(async () =>
    invitations ? null : (await sedesApi.listarInvitaciones(slug)).filter(item => item.estado === "disponible").length,
  [invitations, slug]));
  const [modal, setModal] = useState(params.get("accion") === "vincular" ? "link" : null);
  const [generate, setGenerate] = useState(invitations && params.get("accion") === "generar");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const unlink = useAction();
  const filtered = data.data?.filter(account => `${fullName(account)} ${account.correo}`.toLocaleLowerCase("es").includes(search.trim().toLocaleLowerCase("es"))) ?? [];
  const pages = Math.ceil(filtered.length / pageSize);
  const current = Math.min(page, pages || 1);
  const shown = filtered.slice((current - 1) * pageSize, current * pageSize);

  function done(message) {
    setNotice(message);
    setModal(null);
    data.reload();
  }

  async function confirmUnlink() {
    const ok = await unlink.run(() => sedesApi.desvincularCliente(slug, modal.idusuario), "No se pudo desvincular al cliente. Intenta de nuevo.");
    if (ok) done("Cliente desvinculado correctamente.");
  }

  return <main>
    <PageHeading title="Mis clientes" site={name} description="Consulta y gestiona las cuentas vinculadas a esta sede."
      actions={<><button type="button" className="gym-button gym-primary" onClick={() => setModal("link")}>Vincular cliente</button>
        {invitations ? <button type="button" className="gym-button" onClick={() => setGenerate(true)}>Invitar cliente</button> :
          <Link className="gym-button" href={url + "&vista=invitar&accion=generar"}>Invitar cliente</Link>}</>} />
    <div className="gym-stack">
      <div className="gym-grid">
        <section className="gym-card gym-metric"><span>Total de clientes vinculados</span><strong>{data.loading ? "…" : data.data?.length ?? "—"}</strong></section>
        {!invitations && <Link className="gym-card gym-metric" href={url + "&vista=invitar"}>
          <span>Invitaciones disponibles</span><strong>{available.loading ? "…" : available.data ?? "—"}</strong>
          {available.error && <small>Dato no disponible</small>}
        </Link>}
      </div>
      <nav className="gym-inline" aria-label="Vistas de clientes">
        <Link className="gym-button" aria-current={!invitations ? "page" : undefined} href={url}>Clientes vinculados</Link>
        <Link className="gym-button" aria-current={invitations ? "page" : undefined} href={url + "&vista=invitar"}>Invitaciones</Link>
      </nav>
      {notice && <p role="status" className="gym-success">{notice}</p>}
      {invitations ? <InvitacionesSedeTab gymSlug={slug} nombreSede={name} modalAbierto={generate} cerrarModal={() => setGenerate(false)} /> :
        <section className="gym-card gym-stack-sm" aria-label="Clientes vinculados">
          <label className="gym-field">Buscar clientes vinculados
            <input type="search" placeholder="Nombre o correo electrónico" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
          </label>
          {data.loading ? <Feedback loading /> : data.error ? <Feedback error="No se pudo cargar el listado de clientes." retry={data.reload} /> :
            !data.data.length ? <Feedback title="Aún no hay clientes vinculados."><button type="button" className="gym-button gym-primary" onClick={() => setModal("link")}>Vincular primer cliente</button></Feedback> :
            !shown.length ? <Feedback title="No encontramos coincidencias."><button type="button" className="gym-button" onClick={() => { setSearch(""); setPage(1); }}>Limpiar búsqueda</button></Feedback> :
            <>
              <table className="gym-table">
                <thead><tr><th scope="col">Cliente</th><th scope="col">Fecha de vinculación</th><th scope="col">Acciones</th></tr></thead>
                <tbody>{shown.map(account => <tr key={account.idusuario}>
                  <td><div className="gym-inline"><span className="gym-avatar" aria-hidden="true">{initials(fullName(account) || account.correo)}</span>
                    <div><strong>{fullName(account)}</strong><br /><span className="gym-muted">{account.correo}</span></div></div></td>
                  <td><time dateTime={account.vinculado_en}>{formatDate(account.vinculado_en)}</time></td>
                  <td><details className="gym-row-menu" onKeyDown={closeDetailsOnEscape}><summary className="gym-button" aria-label={`Acciones para ${fullName(account) || account.correo}`}>⋯</summary>
                    <button type="button" className="gym-button" onClick={() => { unlink.clear(); setModal(account); }}>Desvincular cliente</button></details></td>
                </tr>)}</tbody>
              </table>
              <p className="gym-muted">{filtered.length} {filtered.length === 1 ? "resultado" : "resultados"}</p>
              <Pagination page={current} pages={pages} change={setPage} />
            </>}
        </section>}
    </div>
    {modal === "link" && <LinkClient slug={slug} name={name} done={done} close={() => setModal(null)} />}
    {modal && modal !== "link" && <Dialog title="¿Desvincular cliente?" close={() => setModal(null)} busy={unlink.busy}>
      <div className="gym-stack-sm">
        <div className="gym-card"><strong>{fullName(modal)}</strong><p>{modal.correo}</p><p className="gym-muted">{name}</p></div>
        <p>Se eliminará la vinculación con esta sede. La cuenta volverá a ser de usuario particular y conservará sus credenciales y pagos.</p>
        {unlink.error && <p role="alert" className="gym-error">{unlink.error}</p>}
        <div className="gym-actions"><button type="button" className="gym-button" onClick={() => setModal(null)} disabled={unlink.busy}>Cancelar</button>
          <button type="button" className="gym-button gym-destructive" onClick={confirmUnlink} disabled={unlink.busy} aria-busy={unlink.busy}>Desvincular cliente</button></div>
      </div>
    </Dialog>}
  </main>;
}
