"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useAuth } from "@/src/features/auth/context/AuthContext";
import RoutineExercisePicker from "../components/RoutineExercisePicker";
import { RoutineExerciseEditor } from "../components/RoutineExercise";
import { useRoutineForm } from "../hooks/useRoutineForm";
import { dayInitials, itemsForDay, routineStats, routineUrl, weekdays } from "../routineModel";
import "./routines.css";

export default function RoutineFormPage({ gym = "jj-poblado", rutinaId = null, copia, entrenamiento }) {
  const { loading } = useAuth();
  const form = useRoutineForm(gym, rutinaId, copia, entrenamiento, !loading);
  const [replacing, setReplacing] = useState(null);
  const catalog = useRef(null);
  const title = rutinaId ? "Editar rutina" : copia ? "Duplicar rutina" : entrenamiento ? "Guardar sesión como rutina" : "Crear rutina";
  const back = routineUrl(gym, rutinaId || copia ? `/${rutinaId || copia}` : "");
  const { info, changeInfo, seleccionados, diaActivo } = form;
  const nombreDia = weekdays[diaActivo - 1];
  const comunes = seleccionados.filter((item) => item.dia == null);
  const propios = seleccionados.filter((item) => item.dia === diaActivo);
  const delDia = itemsForDay(seleccionados, diaActivo);
  const entrena = info.dias.includes(diaActivo);
  const stats = routineStats(entrena ? delDia : propios);
  const groups = routineStats(seleccionados).groups;

  function editor(item, index, list) {
    return <RoutineExerciseEditor key={item.key} item={item} index={index} count={list.length}
      configure={form.configurarEjercicio} move={(_index, delta) => form.moverEjercicio(item.key, delta)} remove={(key) => {
        if (replacing?.key === key) setReplacing(null);
        form.quitarEjercicio(key);
      }} replace={startReplacement} />;
  }

  function marcarDescanso() {
    if (propios.length && !window.confirm(`¿Marcar el ${nombreDia.toLowerCase()} como día de descanso? Se quitarán sus ${propios.length} ejercicios.`)) return;
    if (replacing?.dia === diaActivo) setReplacing(null);
    form.marcarDia(diaActivo, false);
  }

  function startReplacement(item) {
    setReplacing(item);
    const panel = catalog.current;
    if (panel) {
      panel.open = true;
      panel.querySelector("input[type=search]")?.focus();
    }
  }

  return <main className="routine-page routine-form-page">
    <header className="routine-header routine-form-header">
      <Link href={back} aria-label="Volver a rutinas">←<span className="routine-visually-hidden">Volver a rutinas</span></Link>
      <h1>{title}</h1>
    </header>
    {(loading || form.cargandoDatos) ? <p role="status">Cargando formulario…</p>
      : form.loadError ? <p role="alert" className="routine-error">{form.loadError} <button type="button" onClick={form.retryLoad}>Reintentar</button></p>
      : <form onSubmit={form.guardarRutina} onInvalidCapture={(event) => {
        const details = event.target.closest("details");
        if (details) details.open = true;
      }}>
        <fieldset className="routine-stack" disabled={form.guardando}>
          <section className="routine-stack" aria-label="Información general">
            <label>Nombre de la rutina<input type="text" required maxLength={60} value={info.nombre} onChange={(event) => changeInfo("nombre", event.target.value)} /></label>
            <label>Descripción opcional<textarea rows={2} placeholder="Describe tu rutina…" maxLength={500} value={info.descripcion} onChange={(event) => changeInfo("descripcion", event.target.value)} /></label>
            <details className="routine-extra">
              <summary>Objetivo y notas generales</summary>
              <div className="routine-fields">
                <label>Objetivo<input type="text" maxLength={120} value={info.objetivo} onChange={(event) => changeInfo("objetivo", event.target.value)} /></label>
                <label>Notas generales<textarea maxLength={200} value={info.notas} onChange={(event) => changeInfo("notas", event.target.value)} /></label>
                {info.diaEtiqueta && <label>Etiqueta anterior<input maxLength={40} value={info.diaEtiqueta} onChange={(event) => changeInfo("diaEtiqueta", event.target.value)} /></label>}
              </div>
            </details>
          </section>
          <section aria-labelledby="routine-exercises-heading" className="routine-stack">
            <div className="routine-section-heading">
              <h2 id="routine-exercises-heading">Plan semanal</h2>
              <p>{info.dias.length} días de entrenamiento · {7 - info.dias.length} de descanso</p>
            </div>
            <div className="routine-day-tabs" role="group" aria-label="Días de la semana">
              {weekdays.map((day, index) => {
                const value = index + 1;
                const count = itemsForDay(seleccionados, value).length;
                const training = info.dias.includes(value);
                return <button key={day} type="button" aria-pressed={diaActivo === value} data-training={training}
                  aria-label={`${day}: ${training ? `${count} ejercicios` : "descanso"}`} onClick={() => {
                    form.setDiaActivo(value);
                    if (replacing && replacing.dia != null && replacing.dia !== value) setReplacing(null);
                  }}>
                  <span aria-hidden="true">{dayInitials[index]}</span>
                  <small aria-hidden="true">{training ? count : "–"}</small>
                </button>;
              })}
            </div>
            {entrenamiento && <button type="button" onClick={form.quitarCargasImportadas}>Descartar pesos importados</button>}
            {!!comunes.length && <section className="routine-card routine-panel routine-stack routine-shared" aria-labelledby="routine-shared-heading">
              <h3 id="routine-shared-heading">Todos los días de entrenamiento</h3>
              <p className="routine-muted">Esta rutina se creó antes de organizarse por días: estos ejercicios se hacen cada día de entrenamiento. Repártelos para editar cada día por separado.</p>
              <ol className="routine-stack">{comunes.map((item, index) => editor(item, index, comunes))}</ol>
              <button type="button" disabled={!info.dias.length} onClick={form.repartirPorDias}>Repartir en cada día de entrenamiento</button>
            </section>}
            <section id="routine-day-panel" className="routine-stack" aria-labelledby="routine-day-heading">
              <div className="routine-section-heading">
                <div>
                  <h3 id="routine-day-heading">{nombreDia}{entrena ? "" : " · Descanso"}</h3>
                  {entrena && <p aria-live="polite">{delDia.length} ejercicios · {stats.series} series
                    {stats.minutes != null && <span title="Estimación basada en repeticiones o duración, descansos y transiciones"> · {stats.minutes} min aprox.</span>}
                  </p>}
                </div>
                {entrena
                  ? <button type="button" onClick={marcarDescanso}>Marcar como descanso</button>
                  : <button type="button" onClick={() => form.marcarDia(diaActivo, true)}>Entrenar este día</button>}
              </div>
              {!entrena && <p className="routine-card routine-panel routine-rest">Día de descanso. Añade ejercicios para convertirlo en día de entrenamiento.</p>}
              {entrena && !propios.length && !comunes.length && <p className="routine-muted">Aún no hay ejercicios para el {nombreDia.toLowerCase()}.</p>}
              <ol className="routine-stack">{propios.map((item, index) => editor(item, index, propios))}</ol>
              {entrena && !!comunes.length && !!propios.length && <p className="routine-muted">Además, este día incluye los {comunes.length} ejercicios comunes.</p>}
            </section>
            {!!groups.length && <div className="routine-tags">{groups.map((group) => <span key={group}>{group}</span>)}</div>}
            <details ref={catalog} className="routine-catalog-anchor routine-catalog-panel">
              <summary>+ Añadir ejercicios al {nombreDia.toLowerCase()}</summary>
              <RoutineExercisePicker catalogo={form.catalogo} selected={delDia} replacing={replacing}
                onAdd={(item) => {
                  form.agregarEjercicio(item, replacing?.key);
                  if (replacing && catalog.current) catalog.current.open = false;
                  setReplacing(null);
                }}
                onRemove={form.quitarEjercicio} onCancel={() => setReplacing(null)} />
            </details>
          </section>
        </fieldset>
        <div className="routine-save">
          {form.error && <p className="routine-error" role="alert">{form.error}</p>}
          <button className="routine-primary" disabled={form.guardando} type="submit">{form.guardando ? "Guardando…" : rutinaId ? "Guardar cambios" : "Guardar rutina"}</button>
          <Link href={back}>Descartar</Link>
        </div>
      </form>}
  </main>;
}
