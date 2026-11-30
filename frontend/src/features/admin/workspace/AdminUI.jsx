"use client";

import { useEffect, useId, useRef, useState } from "react";
import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";

export function PageHeading({ title, description, site, actions }) {
  return <header className="gym-page-heading">
    <div>{site && <p className="gym-eyebrow"><HomeIcon name="house" />{site}</p>}<h1>{title}</h1><p>{description}</p></div>
    {actions && <div className="gym-actions">{actions}</div>}
  </header>;
}

export function Feedback({ loading, error, retry, title, children }) {
  if (loading) return <div className="gym-card gym-skeleton" role="status">
    <span className="sr-only">Cargando información…</span><i /><i /><i />
  </div>;
  return <div className="gym-card gym-feedback" role={error ? "alert" : undefined}>
    <HomeIcon name={error ? "reviews" : "routine"} />
    <strong>{error || title}</strong>
    {children}
    {retry && <button type="button" className="gym-button" onClick={retry}>Reintentar</button>}
  </div>;
}

export function Dialog({ title, close, busy, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={ref} className="gym-dialog" aria-labelledby={id} onCancel={event => {
    event.preventDefault();
    if (!busy) close();
  }}>
    <div className="gym-dialog-heading"><h2 id={id}>{title}</h2>
      <button type="button" className="gym-button" aria-label="Cerrar ventana" onClick={close} disabled={busy}>×</button></div>
    {children}
  </dialog>;
}

export function useResource(load) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({});
  useEffect(() => {
    let active = true;
    Promise.resolve().then(load).then(
      data => { if (active) setResult({ load, version, data }); },
      error => { if (active) setResult({ load, version, error }); },
    );
    return () => { active = false; };
  }, [load, version]);
  return {
    ...(result.load === load && result.version === version ? result : { loading: true }),
    reload: () => setVersion(value => value + 1),
  };
}

export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action, message) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (err) {
      setError(err.status === 403 ? "Tu cuenta no tiene permiso para esta operación." : message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run, clear: () => setError("") };
}

export function Pagination({ page, pages, change }) {
  if (pages < 2) return null;
  return <nav className="gym-pagination" aria-label="Paginación">
    <button type="button" className="gym-button" disabled={page <= 1} onClick={() => change(page - 1)}>Anterior</button>
    <span>Página {page} de {pages}</span>
    <button type="button" className="gym-button" disabled={page >= pages} onClick={() => change(page + 1)}>Siguiente</button>
  </nav>;
}

export function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
}

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });
export function formatDate(value) {
  return value ? date.format(new Date(value)) : "Sin fecha";
}
