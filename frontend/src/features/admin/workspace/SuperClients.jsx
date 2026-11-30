"use client";

import { useCallback, useMemo, useState } from "react";
import { sedesApi } from "@/src/features/sedes/api/sedesApi";
import { Dialog, Feedback, PageHeading, Pagination, initials, useAction, useResource } from "./AdminUI";
import { LinkClient } from "./AdminClients";

const pageSize = 10;
const fullName = account => [account.nombres, account.apellidos].filter(Boolean).join(" ") || account.correo;

async function clientsAt(slug) {
  const accounts = await (slug ? sedesApi.listarClientes(slug) : sedesApi.clientesSinSede());
  return accounts.map(account => ({ ...account, slug }));
}

export default function SuperClients({ catalog, initialSite }) {
  const [scope, setScope] = useState(initialSite ?? "");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");
  const unlink = useAction();
  const catalogReady = !catalog.cargando && !catalog.error;
  const selected = catalog.sedes.some(site => site.slug === scope) ? scope : scope === "sin-sede" ? scope : "";
  const data = useResource(useCallback(async () => {
    if (selected === "sin-sede") return clientsAt(null);
    if (selected) return clientsAt(selected);
    if (!catalogReady) return null;
    const lists = await Promise.all([...catalog.sedes.map(site => clientsAt(site.slug)), clientsAt(null)]);
    return lists.flat().sort((a, b) => fullName(a).localeCompare(fullName(b), "es"));
  }, [catalogReady, catalog.sedes, selected]));
  const results = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    return (data.data ?? []).filter(account => `${fullName(account)} ${account.correo}`.toLocaleLowerCase("es").includes(term));
  }, [data.data, search]);
  const pages = Math.ceil(results.length / pageSize);
  const current = Math.min(page, pages || 1);
  const scopedName = selected === "sin-sede" ? "Sin sede" : selected ? catalog.nombreSede(selected) : "Todas las sedes";
  const linked = data.data?.filter(account => account.slug).length;

  function done(message) {
    setNotice(message);
    setModal(null);
    data.reload();
  }

  async function confirmUnlink() {
    const ok = await unlink.run(() => sedesApi.desvincularCliente(modal.slug, modal.idusuario),
      "No se pudo desvincular al cliente. Actualiza el listado e intenta de nuevo.");
    if (ok) done("Cliente desvinculado correctamente.");
  }

  return <main>
    <PageHeading title="Clientes por sede" description="Consulta a los clientes de la plataforma y gestiona sus vinculaciones."
      actions={<button className="gym-button gym-primary" disabled={!catalog.sedes.length} onClick={() => setModal("link")}>Vincular cliente</button>} />
    <div className="gym-stack">
      {notice && <p role="status" className="gym-success">{notice}</p>}
      {catalog.error && <Feedback error="No se pudo cargar el catálogo de sedes." retry={catalog.reintentar} />}
      <div className="gym-card gym-filters">
        <label className="gym-field">Buscar cliente<input type="search" placeholder="Nombre o correo" value={search}
          onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
        <label className="gym-field">Alcance<select value={selected} onChange={event => { setScope(event.target.value); setPage(1); }}>
          <option value="">Todas las sedes</option>
          {catalog.sedes.map(site => <option key={site.slug} value={site.slug}>{site.nombre}</option>)}
          <option value="sin-sede">Sin sede</option>
        </select></label>
      </div>
      {(data.loading || (catalog.cargando && selected !== "sin-sede")) ? <Feedback loading /> :
        data.error ? <Feedback error="No se pudo cargar el listado completo de este alcance." retry={data.reload} /> :
        data.data && <>
          <section className="gym-stack-sm" aria-label="Resumen de clientes">
            <h2>{scopedName}</h2>
            {!selected && <p className="gym-muted">El total global incluye a los clientes sin sede registrada.</p>}
            <div className="super-metrics">
              <div className="gym-card gym-metric"><span>Clientes en este alcance</span><strong>{data.data.length}</strong></div>
              {selected !== "sin-sede" && <div className="gym-card gym-metric"><span>Con sede</span><strong>{linked}</strong></div>}
              {!selected && <div className="gym-card gym-metric"><span>Sin sede</span><strong>{data.data.length - linked}</strong></div>}
            </div>
          </section>
          {!results.length ? <Feedback title={data.data.length ? "No encontramos coincidencias." : "Todavía no hay clientes en este alcance."}>
            {data.data.length > 0 && <button className="gym-button" onClick={() => setSearch("")}>Limpiar búsqueda</button>}
          </Feedback> : <section className="gym-card gym-stack-sm" aria-label="Listado de clientes">
            <table className="gym-table super-client-table">
              <thead><tr><th scope="col">Cliente</th><th scope="col">Sede y vinculación</th><th scope="col">Acciones</th></tr></thead>
              <tbody>{results.slice((current - 1) * pageSize, current * pageSize).map(account =>
                <tr key={`${account.idusuario}:${account.slug}`}>
                  <td><div className="gym-inline"><span className="gym-avatar" aria-hidden="true">{initials(fullName(account))}</span>
                    <div><strong>{fullName(account)}</strong><p className="gym-muted">{account.correo}</p></div></div></td>
                  <td><span className="gym-pill">{account.slug ? catalog.nombreSede(account.slug) : "Sin sede"}</span>
                    <p className="gym-muted">{account.slug ? "Vinculado" : "Sin vinculación"}</p></td>
                  <td>{account.slug && <button className="gym-button" aria-label={`Desvincular cliente ${fullName(account)}`}
                    onClick={() => { unlink.clear(); setModal(account); }}>Desvincular</button>}</td>
                </tr>)}</tbody>
            </table>
            <p className="gym-muted">{results.length} {results.length === 1 ? "resultado" : "resultados"}</p>
            <Pagination page={current} pages={pages} change={setPage} />
          </section>}
        </>}
    </div>
    {modal === "link" && <LinkClient slug={selected === "sin-sede" ? "" : selected} catalog={catalog} close={() => setModal(null)} done={done} />}
    {modal && modal !== "link" && <Dialog title="¿Desvincular cliente?" close={() => setModal(null)} busy={unlink.busy}>
      <div className="gym-stack-sm">
        <div className="gym-card"><strong>{fullName(modal)}</strong><p>{modal.correo}</p><p className="gym-muted">{catalog.nombreSede(modal.slug)}</p></div>
        <p>Se retirará la vinculación con esa sede. La cuenta volverá al rol de usuario particular y conservará sus credenciales y pagos.</p>
        {unlink.error && <p role="alert" className="gym-error">{unlink.error}</p>}
        <div className="gym-actions">
          <button className="gym-button" disabled={unlink.busy} onClick={() => setModal(null)}>Cancelar</button>
          <button className="gym-button gym-destructive" disabled={unlink.busy} aria-busy={unlink.busy} onClick={confirmUnlink}>Desvincular cliente</button>
        </div>
      </div>
    </Dialog>}
  </main>;
}
