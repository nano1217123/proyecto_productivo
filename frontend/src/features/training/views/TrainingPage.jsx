"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/src/features/auth/context/AuthContext";
import { exercisesApi } from "@/src/features/exercises/api/exercisesApi";
import { routinesApi } from "@/src/features/routines/api/routinesApi";
import { dayInitials, isPerDay, itemsForDay, suggestedDay, todayWeekday, weekdays } from "@/src/features/routines/routineModel";
import { historyApi } from "../api/historyApi";
import { useHistoryRequest } from "../hooks/useHistoryRequest";
import { trainingApi } from "../api/trainingApi";
import ActiveTraining from "../components/ActiveTraining";
import { useActiveTraining } from "../hooks/useActiveTraining";
import { duration, formatTime, measureLabel, repeatContent, sessionStats } from "../hooks/trainingSessionModel";
import "./training.css";

function TrainingSummary({ session, catalog, onRepeat, onBack, historyUrl }) {
  const { sesion: content } = session;
  const stats = sessionStats(content);
  const names = new Map(catalog.flatMap((group) => group.ejercicios.map((item) => [item.id, item.nombre])));
  const historical = useHistoryRequest(session.id, (signal) => historyApi.detail(session.id, signal));
  const records = historical.data?.mejoras ?? [];

  return <section className="training-card">
    <p className="training-eyebrow" role="status">Entrenamiento guardado</p>
    <h1>{content.nombre}</h1>
    <p>{new Date(session.finalizadoEn).toLocaleString("es-CO")}</p>
    <div className="training-metrics">
      <div><strong>{formatTime(duration(session))}</strong><small>Duración</small></div>
      <div><strong>{stats.exercises}</strong><small>Ejercicios</small></div>
      <div><strong>{stats.done}</strong><small>Series completadas</small></div>
      {stats.volume > 0 && <div><strong>{stats.volume.toLocaleString("es-CO")}</strong><small>Volumen (kg × reps)</small></div>}
    </div>
    {content.notas && <p>{content.notas}</p>}
    {!!records.length && <div><h2>Récords personales</h2><ul>
      {records.map((item) => <li key={`${item.ejercicio_id}:${item.tipo}`}>{names.get(item.ejercicio_id) || `Ejercicio ${item.ejercicio_id}`}: {item.peso} kg</li>)}
    </ul></div>}
    <h2>Detalles de la sesión</h2>
    {content.ejercicios.map((item, index) => <div key={index} className="training-summary-exercise">
      <strong>{names.get(item.ejercicio_id) || `Ejercicio ${item.ejercicio_id}`}</strong>
      {item.notas && <p>{item.notas}</p>}
      <ol>{item.series.map((set, i) => <li key={i}>{measureLabel(set)}</li>)}</ol>
    </div>)}
    <div className="training-actions">
      <button type="button" className="training-primary" onClick={onBack}>Volver al panel</button>
      <button type="button" onClick={() => onRepeat(repeatContent(session))}>Repetir</button>
      <Link href={`/dashboard/rutinas/nueva?${historyUrl.split("?")[1]}&entrenamiento=${session.id}`}>Guardar como rutina</Link>
      <Link href={historyUrl}>Ver historial</Link>
    </div>
  </section>;
}

function planLabel(plan = {}) {
  const series = plan.series ?? 1;
  if (plan.repeticiones != null) return `${series} × ${plan.repeticiones}${plan.repeticionesMax != null ? `–${plan.repeticionesMax}` : ""} reps`;
  if (plan.duracionSeg != null) return `${series} × ${plan.duracionSeg} s`;
  return `${series} series`;
}

// Selección de rutina y día para iniciar un entrenamiento de rutina.
function RoutineStart({ routines, routineError, loadRoutines, routineId, onRoutine, day, onDay, starting, onStart, createUrl }) {
  const routine = routines?.find((item) => item.id === routineId);
  const perDay = routine ? isPerDay(routine.ejercicios) : false;
  const items = !routine ? [] : perDay ? itemsForDay(routine.ejercicios, day) : routine.ejercicios;
  const today = todayWeekday();
  return <div className="training-routine-start">
    {routineError && <p role="alert">{routineError} <button type="button" onClick={loadRoutines}>Recargar rutinas</button></p>}
    {routines === null && !routineError && <p role="status">Cargando rutinas…</p>}
    {routines?.length === 0 && <p>No tienes rutinas activas. <Link href={createUrl}>Crear una rutina</Link></p>}
    {!!routines?.length && <>
      <label>Rutina<select value={routineId} onChange={(event) => onRoutine(event.target.value)}>
        <option value="">Elige una rutina</option>
        {routines.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
      </select></label>
      {routine && perDay && <fieldset className="training-days">
        <legend>Día de la rutina</legend>
        <div>{weekdays.map((name, index) => {
          const value = index + 1;
          const count = routine.dias.includes(value) ? itemsForDay(routine.ejercicios, value).length : 0;
          return <button key={name} type="button" aria-pressed={day === value} disabled={!count}
            aria-label={`${name}${value === today ? " (hoy)" : ""}: ${count ? `${count} ejercicios` : "descanso"}`} onClick={() => onDay(value)}>
            <span aria-hidden="true">{dayInitials[index]}</span><small aria-hidden="true">{count || "–"}</small>
          </button>;
        })}</div>
      </fieldset>}
      {routine && !!items.length && <div>
        <p className="training-muted">{perDay ? `${weekdays[day - 1]}${day === today ? " (hoy)" : ""} · ` : ""}{items.length} ejercicios. Podrás ajustar los valores durante la sesión sin cambiar la rutina.</p>
        <ul className="training-routine-preview">{items.map((item) => <li key={item.orden}>
          <span>{item.nombre}</span><small>{planLabel(item.plan)}</small>
        </li>)}</ul>
      </div>}
      {routine && perDay && !items.length && <p className="training-muted">Este día es de descanso. Elige otro día.</p>}
      <button type="button" className="training-primary" disabled={starting || !routine || !items.length} onClick={() => onStart()}>
        {starting ? "Cargando rutina…" : perDay && items.length ? `Iniciar ${weekdays[day - 1].toLowerCase()}` : "Iniciar rutina"}
      </button>
    </>}
  </div>;
}

function TrainingDashboard({ gym, userId }) {
  const params = useSearchParams();
  const active = useActiveTraining(userId);
  const [catalog, setCatalog] = useState([]);
  const [catalogError, setCatalogError] = useState("");
  const [history, setHistory] = useState(null);
  const [routines, setRoutines] = useState(null);
  const [historyError, setHistoryError] = useState("");
  const [routineError, setRoutineError] = useState("");
  const [starting, setStarting] = useState(false);
  const startRequest = useRef(null);
  const startingRef = useRef(false);
  const autoStart = useRef(null);
  const [continueDraft, setContinueDraft] = useState(() => params.get("continuar") === "1" || params.get("libre") === "1");
  const [routineId, setRoutineId] = useState(params.get("rutina") || "");
  const [routineDay, setRoutineDay] = useState(null);
  const [startMode, setStartMode] = useState(null);
  const repeatId = params.get("repetir");
  const query = `gym=${encodeURIComponent(gym)}`;
  const historyUrl = `/dashboard/entrenamientos/historial?${query}`;

  const loadCatalog = useCallback(() => exercisesApi.getExerciseCatalog().then((groups) => {
    setCatalog(groups);
    setCatalogError("");
  }).catch((error) => setCatalogError(error.message)), []);
  const loadHistory = useCallback(() => trainingApi.getTrainingHistory().then((sessions) => {
    setHistory(sessions);
    setHistoryError("");
  }).catch((error) => setHistoryError(error.message)), []);
  const loadRoutines = useCallback(() => routinesApi.getRoutines().then((items) => {
    setRoutines(items);
    setRoutineError("");
  }).catch((error) => setRoutineError(error.message)), []);

  useEffect(() => { void loadCatalog(); void loadHistory(); void loadRoutines(); }, [loadCatalog, loadHistory, loadRoutines]);
  useEffect(() => { if (active.summary) void loadHistory(); }, [active.summary, loadHistory]);

  function start(content) {
    active.start(content);
    setContinueDraft(true);
  }

  const selectedRoutine = routines?.find((item) => item.id === routineId);
  const selectedDay = selectedRoutine && isPerDay(selectedRoutine.ejercicios)
    ? routineDay ?? suggestedDay(selectedRoutine) : null;

  function chooseRoutine(id) {
    setRoutineId(id);
    const routine = routines?.find((item) => item.id === id);
    setRoutineDay(routine && isPerDay(routine.ejercicios) ? suggestedDay(routine) : null);
  }

  // «day» solo aplica a las rutinas organizadas por día; sin él, el backend
  // usa el día actual.
  async function startRoutine(day = selectedDay) {
    if (!routineId || startingRef.current || active.draft) return;
    startingRef.current = true;
    setRoutineError("");
    setStarting(true);
    const key = `${routineId}:${day ?? ""}`;
    if (startRequest.current?.key !== key) {
      startRequest.current = { key, id: crypto.randomUUID() };
    }
    try {
      const { sesion } = await routinesApi.startRoutine(routineId, startRequest.current.id, day ?? undefined);
      if (sesion.estado !== "en_curso") {
        startRequest.current = null;
        throw new Error("La sesión ya se cerró. Pulsa iniciar para crear otra.");
      }
      await active.recoverServer();
      startRequest.current = null;
      setContinueDraft(true);
    } catch (error) {
      if (error.status === 409) await active.recoverServer();
      setRoutineError(error.message);
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }

  useEffect(() => {
    if (params.get("libre") === "1" && !params.get("rutina") && active.ready && !active.error && !autoStart.current) {
      autoStart.current = "libre";
      const currentUrl = new URL(window.location.href);
      currentUrl.searchParams.delete("libre");
      window.history.replaceState(null, "", currentUrl);
      if (!active.draft) start({ nombre: "Entrenamiento libre", notas: "", ejercicios: [] });
      return;
    }
    const requested = params.get("rutina");
    if (!requested || !active.ready || autoStart.current === requested) return;
    if (routineId !== requested) {
      setRoutineId(requested);
      return;
    }
    // Espera a las rutinas para saber si la rutina está organizada por día.
    if (routines === null && !routineError) return;
    autoStart.current = requested;
    if (active.draft) return;
    const routine = routines?.find((item) => item.id === requested);
    if (!routine || !isPerDay(routine.ejercicios)) {
      void startRoutine(null);
      return;
    }
    const requestedDay = Number(params.get("dia"));
    const today = todayWeekday();
    const day = requestedDay >= 1 && requestedDay <= 7 ? requestedDay : today;
    if (routine.dias.includes(day) && itemsForDay(routine.ejercicios, day).length) {
      setRoutineDay(day);
      void startRoutine(day);
      return;
    }
    // Hoy es día de descanso: se muestra la rutina para elegir otro día.
    setRoutineDay(suggestedDay(routine, today));
    setStartMode("routine");
  }, [params, active.ready, active.error, active.draft, routineId, routines, routineError, startRoutine, start]);

  const bogotaDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota" }).format(new Date());
  const weekStart = new Date(`${bogotaDate}T00:00:00Z`);
  weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
  const weekly = history?.filter((item) => item.fecha >= weekStart.toISOString().slice(0, 10) && item.fecha <= bogotaDate) || [];
  const times = weekly.map(duration).filter((value) => value !== null);
  const weeklyDuration = times.reduce((total, value) => total + value, 0);
  const repeat = repeatId ? history?.find((item) => item.id === repeatId) : history?.[0];
  const records = new Map();
  for (const session of history || []) {
    for (const set of session.series_entrenamiento) {
      const type = set.tipo ?? "fuerza";
      if (!["fuerza", "carga_adicional"].includes(type) || set.peso_kg == null) continue;
      const key = `${set.ejercicio_id}:${type}`;
      const current = records.get(key);
      const record = !current || set.peso_kg > current.weight
        ? { name: set.ejercicios.nombre, weight: set.peso_kg, type, comparisons: current?.comparisons ?? 0 }
        : current;
      record.comparisons += 1;
      records.set(key, record);
    }
  }
  const personalRecords = [...records.values()].filter((item) => item.comparisons > 1).slice(0, 4);
  const syncError = active.error && <div className="training-card training-error" role="alert">
    <p>{active.error}</p>
    <div className="training-actions">
      <button type="button" onClick={active.sync}>Reintentar sincronización</button>
      {active.status === "Conflicto de sincronización" && <button type="button" onClick={() => {
        if (window.confirm("¿Descartar los cambios locales y cargar la sesión del servidor?")) void active.recoverServer();
      }}>Cargar sesión del servidor</button>}
    </div>
  </div>;

  const showingWorkout = active.ready && !active.summary && active.draft && continueDraft;

  return <main className="training-page">
    <div className="training-shell">
      {!showingWorkout && <nav className="training-top" aria-label="Entrenamientos">
        <Link href={`/dashboard/entrenamientos?${query}`} onClick={() => setContinueDraft(false)}>Entrenamientos</Link>
        <Link href={historyUrl}>Historial de entrenamientos</Link>
      </nav>}
      {active.draft && !showingWorkout && <p className="training-sync" role="status">{active.status}</p>}
      {active.storageError && <p className="training-error" role="alert">El navegador impide guardar una copia local. Mantén esta pantalla abierta hasta sincronizar.</p>}
      {syncError}
      {!active.ready && !active.error && <p role="status">Buscando entrenamientos pendientes…</p>}
      {active.summary && <TrainingSummary session={active.summary} catalog={catalog}
        onRepeat={start} onBack={() => { active.dismissSummary(); setContinueDraft(false); }} historyUrl={historyUrl} />}
      {active.ready && !active.summary && (active.draft && continueDraft ? (
        <ActiveTraining key={active.draft.id} draft={active.draft} edit={active.edit} close={active.close}
          status={active.status} onBack={() => setContinueDraft(false)}
          catalog={catalog} catalogError={catalogError} retryCatalog={loadCatalog} history={history || []} />
      ) : (
        <>
          <header className="training-hero">
            <h1>Registro de entrenamiento</h1>
            <p>Registra tus series mientras entrenas.</p>
            {active.draft
              ? <div>
                <p role="status">Tienes un entrenamiento en curso. Continúalo para finalizarlo o cancelarlo.</p>
                <button type="button" className="training-primary" onClick={() => setContinueDraft(true)}>Continuar {active.draft.contenido.nombre || "entrenamiento"}</button>
              </div>
              : <button type="button" className="training-primary" disabled={starting} aria-expanded={startMode !== null}
                aria-controls="training-start" onClick={() => setStartMode(startMode ? null : "options")}>+ Iniciar entrenamiento</button>}
          </header>
          {!active.draft && startMode && <section id="training-start" className="training-card training-start" aria-labelledby="training-start-title">
            <h2 id="training-start-title">¿Cómo quieres entrenar?</h2>
            <div className="training-start-options">
              <button type="button" className="training-start-option" disabled={starting}
                onClick={() => start({ nombre: "Entrenamiento libre", notas: "", ejercicios: [] })}>
                <strong>Entrenamiento libre</strong><small>Elige los ejercicios manualmente.</small>
              </button>
              <button type="button" className="training-start-option" aria-pressed={startMode === "routine"}
                onClick={() => setStartMode("routine")}>
                <strong>Entrenamiento de rutina</strong><small>Carga los ejercicios, series y repeticiones de una de tus rutinas.</small>
              </button>
            </div>
            {startMode === "routine" && <RoutineStart routines={routines} routineError={routineError} loadRoutines={loadRoutines}
              routineId={routineId} onRoutine={chooseRoutine} day={selectedDay} onDay={setRoutineDay} starting={starting}
              onStart={() => startRoutine()} createUrl={`/dashboard/rutinas/nueva?${query}`} />}
          </section>}
          <section className="training-card">
            <h2>Esta semana</h2>
            {historyError && <p role="alert">{historyError} <button type="button" onClick={loadHistory}>Reintentar historial</button></p>}
            {history === null && !historyError && <p role="status">Cargando actividad…</p>}
            {history?.length === 0 && <p className="training-muted">Tu historial comienza con la primera sesión. Inicia un entrenamiento y registra tus series.</p>}
            {!!history?.length && <div className="training-metrics">
              <div><strong>{weekly.length}</strong><small>Entrenamientos</small></div>
              <div><strong>{times.length ? formatTime(weeklyDuration) : "—"}</strong><small>Tiempo registrado</small></div>
              <div><strong>{times.length ? formatTime(Math.floor(weeklyDuration / times.length)) : "—"}</strong><small>Duración promedio</small></div>
              <div><strong>{history[0].fecha}</strong><small>Último entrenamiento</small></div>
            </div>}
            {!!personalRecords.length && <details><summary>Récords personales</summary><ul>
              {personalRecords.map((item, index) => <li key={index}>
                {item.name} · {item.weight} kg{item.type === "carga_adicional" && " adicionales"}
              </li>)}
            </ul></details>}
          </section>
          {!active.draft && repeat && <section className="training-card">
            <h2>Repetir una sesión</h2>
            <button type="button" disabled={starting} onClick={() => start(repeatContent(repeat))}>
              Repetir {repeat.nombre || `sesión del ${repeat.fecha}`}
            </button>
          </section>}
        </>
      ))}
    </div>
  </main>;
}

function TrainingPageContent({ gym }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="training-page" role="status">Cargando sesión…</p>;
  if (!user?.idusuario) return <p className="training-page">Inicia sesión para entrenar.</p>;
  return <TrainingDashboard key={user.idusuario} gym={gym} userId={user.idusuario} />;
}

export default function TrainingPage({ gym = "jj-poblado" }) {
  return <Suspense fallback={<p className="training-page" role="status">Cargando entrenamiento…</p>}>
    <TrainingPageContent gym={gym} />
  </Suspense>;
}
