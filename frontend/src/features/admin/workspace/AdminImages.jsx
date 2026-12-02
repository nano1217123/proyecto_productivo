"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ImagenEjercicio from "@/src/features/exercises/components/ImagenEjercicio";
import { muscleGroupBySlug } from "@/src/features/exercises/lib/muscleGroups";
import { etiquetasEjercicios, normalizarBusqueda, useImageAssignment } from "../hooks/useImageAssignment";
import { Dialog, Feedback, PageHeading, Pagination } from "./AdminUI";

const pageSize = 18;

export default function AdminImages({ global = false }) {
  const state = useImageAssignment();
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [image, setImage] = useState("");
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState(null);
  const [preview, setPreview] = useState("");
  const catalog = useMemo(() => state.grupos.flatMap(item => {
    const options = etiquetasEjercicios(item.ejercicios ?? []);
    return (item.ejercicios ?? []).map((exercise, index) => ({ ...exercise, group: item, label: options[index].etiqueta }));
  }), [state.grupos]);
  const eligible = catalog.filter(item =>
    (!group || item.group.slug === group) &&
    (!image || Boolean(item.imagen_url) === (image === "with")) &&
    normalizarBusqueda(`${item.label} ${item.equipo ?? ""}`).includes(normalizarBusqueda(search)));
  const pages = Math.ceil(eligible.length / pageSize);
  const current = Math.min(page, pages || 1);
  const selected = catalog.find(item => item.group.slug === state.grupoSlug && String(item.id) === state.ejercicioId);
  const busy = state.enviando || state.quitando;

  useEffect(() => {
    if (!state.archivo) { setPreview(""); return; }
    const url = URL.createObjectURL(state.archivo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [state.archivo]);

  useEffect(() => {
    if (state.fase === "exito" || state.quitar.fase === "exito" || state.quitar.fase === "conflicto") setMode(null);
  }, [state.fase, state.quitar.fase]);

  function open(item) {
    state.seleccionarGrupo(item.group.slug);
    state.seleccionarEjercicio(item.id);
    state.seleccionarArchivo(null);
    setMode("upload");
  }

  function close() {
    if (mode === "remove") {
      state.cancelarQuitar();
      setMode("upload");
    } else {
      state.seleccionarArchivo(null);
      setMode(null);
    }
  }

  function remove() {
    state.pedirQuitar();
    setMode("remove");
  }

  function retryRemove() {
    state.pedirQuitar();
    void state.confirmarQuitar();
  }

  return <main>
    <PageHeading title={global ? "Catálogo de ejercicios" : "Imágenes de ejercicios"} actions={<span className="gym-pill">Catálogo global</span>}
      description={global ? "Gestiona las imágenes del catálogo compartido por todas las sedes."
        : "Estas imágenes pertenecen al catálogo global: los cambios que hagas se ven en todas las sedes, no solo en la tuya."} />
    <div className="gym-stack">
      {state.fase === "exito" && <p role="status" className="gym-success">Imagen actualizada correctamente.</p>}
      {state.quitar.fase === "exito" && <p role="status" className="gym-success">Imagen retirada del catálogo.</p>}
      {state.quitar.fase === "conflicto" && <p role="alert" className="gym-error">La imagen cambió. El catálogo muestra la versión vigente.</p>}
      {state.estadoCatalogo === "cargando" ? <Feedback loading /> : state.estadoCatalogo === "error" ?
        <Feedback error="No se pudo cargar el catálogo." retry={state.recargarCatalogo} /> : !catalog.length ?
          <Feedback title="Todavía no hay ejercicios en el catálogo." /> : <>
            <div className="gym-card gym-filters">
              <label className="gym-field">Buscar ejercicio<input type="search" placeholder="Nombre o equipo" value={search}
                onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
              <label className="gym-field">Grupo muscular<select value={group} onChange={event => { setGroup(event.target.value); setPage(1); }}>
                <option value="">Todos</option>{state.grupos.map(item => <option key={item.slug} value={item.slug}>{item.nombre}</option>)}
              </select></label>
              <label className="gym-field">Estado de imagen<select value={image} onChange={event => { setImage(event.target.value); setPage(1); }}>
                <option value="">Todas</option><option value="with">Con imagen</option><option value="without">Sin imagen</option>
              </select></label>
            </div>
            {eligible.length === 0 ? <Feedback title="No encontramos ejercicios que coincidan con los filtros." /> :
              <div className="gym-image-grid">{eligible.slice((current - 1) * pageSize, current * pageSize).map(item =>
                <article className="gym-card gym-exercise" key={`${item.group.slug}:${item.id}`}>
                  <ImagenEjercicio className="gym-exercise-photo" src={item.imagen_url} alt="" />
                  <div className="gym-stack-sm"><h2>{item.label}</h2><p className="gym-muted">{item.group.nombre}</p>
                    <span className="gym-pill">{item.imagen_url ? "Con imagen" : "Sin imagen"}</span>
                    <button type="button" className={`gym-button ${item.imagen_url ? "" : "gym-primary"}`} onClick={() => open(item)}>
                      {item.imagen_url ? "Cambiar imagen" : "Subir imagen"}</button></div>
                </article>)}</div>}
            <Pagination page={current} pages={pages} change={setPage} />
          </>}
    </div>
    {mode && selected && <Dialog title={mode === "remove" ? "¿Quitar imagen?" : selected.imagen_url ? "Cambiar imagen" : "Subir imagen"} close={close} busy={busy}>
      <div className="gym-stack-sm">
        <div className="gym-card"><strong>{selected.label}</strong><p className="gym-muted">{selected.group.nombre}</p></div>
        <div className="gym-grid">
          <figure><figcaption>Imagen actual</figcaption><ImagenEjercicio src={selected.imagen_url} alt="Imagen actual" className="gym-exercise-photo" avisoFallo /></figure>
          {preview && mode === "upload" && <figure><figcaption>Vista previa</figcaption><img src={preview} alt="Nueva imagen" className="gym-exercise-photo" /></figure>}
        </div>
        {mode === "remove" ? <>
          <p>El ejercicio quedará sin imagen en todas las sedes. El archivo seguirá almacenado en Cloudinary.</p>
          {state.quitar.fase === "error" && <p role="alert" className="gym-error">No se pudo quitar la imagen. Intenta de nuevo.</p>}
          <div className="gym-actions"><button className="gym-button" disabled={busy} onClick={close}>Cancelar</button>
            <button className="gym-button gym-destructive" disabled={busy} aria-busy={busy} onClick={state.quitar.fase === "error" ? retryRemove : state.confirmarQuitar}>Quitar imagen</button></div>
        </> : <>
          <p className="gym-card gym-card-accent">{selected.imagen_url ? "La nueva imagen sustituirá la actual" : "La nueva imagen aparecerá"} en el catálogo de todas las sedes.</p>
          <label className="gym-field">Seleccionar nueva imagen<input type="file" accept="image/*" aria-describedby="gym-image-help" aria-invalid={!!state.errorArchivo} disabled={busy}
            onChange={event => state.seleccionarArchivo(event.target.files?.[0] ?? null)} /></label>
          <div id="gym-image-help"><p className="gym-muted">Formatos de imagen como JPG, PNG y WebP. Máximo 5 MB.</p>
            {state.errorArchivo && <p role="alert" className="gym-error">{state.errorArchivo}</p>}</div>
          {state.fase === "error-subida" && <p role="alert" className="gym-error">No se pudo subir la imagen. Intenta de nuevo.</p>}
          {state.fase === "error-asignacion" && <p role="alert" className="gym-error">La imagen se subió, pero no se pudo asignar. Puedes reintentar la asignación.</p>}
          <div className="gym-actions">
            {muscleGroupBySlug[selected.group.slug] && <Link className="gym-button" target="_blank" href={`/dashboard/ejercicios/${encodeURIComponent(selected.group.slug)}${selected.slug ? `?ejercicio=${encodeURIComponent(selected.slug)}` : ""}`}>Ver en el catálogo</Link>}
            {selected.imagen_url && <button className="gym-button" disabled={busy || state.fase === "error-asignacion"} onClick={remove}>Quitar imagen</button>}
            <button className="gym-button" disabled={busy} onClick={close}>Cancelar</button>
            <button className="gym-button gym-primary" disabled={!state.archivo || busy} aria-busy={busy} onClick={state.fase === "error-asignacion" ? state.reintentarAsignacion : state.enviar}>
              {state.enviando ? state.fase === "subiendo" ? "Subiendo…" : "Asignando…" : state.fase === "error-asignacion" ? "Reintentar asignación" : "Guardar imagen"}</button>
          </div>
        </>}
      </div>
    </Dialog>}
  </main>;
}
