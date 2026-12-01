"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/features/auth/context/AuthContext";
import { routinesApi } from "../api/routinesApi";
import { RoutineActions, RoutineFacts } from "../components/RoutineCard";
import { RoutineExerciseDetail } from "../components/RoutineExercise";
import { useRoutineActions } from "../hooks/useRoutineActions";
import { dayInitials, isPerDay, itemsForDay, routineStats, routineUrl, suggestedDay, weekdays } from "../routineModel";
import "./routines.css";

function RoutineDays({ rutina, day, setDay }) {
  const items = itemsForDay(rutina.ejercicios, day);
  const training = rutina.dias.includes(day) && items.length > 0;
  const stats = routineStats(items);
  return <section className="routine-detail-day" aria-labelledby="routine-day-title">
    <h2>Plan semanal</h2>
    <div className="routine-day-tabs" role="group" aria-label="Días de la semana">
      {weekdays.map((name, index) => {
        const value = index + 1;
        const count = rutina.dias.includes(value) ? itemsForDay(rutina.ejercicios, value).length : 0;
        return <button key={name} type="button" aria-pressed={day === value} data-training={count > 0}
          aria-label={`${name}: ${count ? `${count} ejercicios` : "descanso"}`} onClick={() => setDay(value)}>
          <span aria-hidden="true">{dayInitials[index]}</span><small aria-hidden="true">{count || "–"}</small>
        </button>;
      })}
    </div>
    <h3 id="routine-day-title">{weekdays[day - 1]}{training ? "" : " · Descanso"}</h3>
    {training ? <>
      <p className="routine-muted">{items.length} ejercicios · {stats.series} series{stats.minutes != null && ` · ${stats.minutes} min aprox.`}</p>
      <ol className="routine-stack">{items.map((item, index) => <RoutineExerciseDetail key={item.orden} item={item} position={index + 1} />)}</ol>
    </> : <p className="routine-card routine-panel routine-rest">Día de descanso.</p>}
  </section>;
}

export default function RoutineDetailPage({ gym = "jj-poblado", rutinaId }) {
  const { loading } = useAuth();
  const router = useRouter();
  const [rutina, setRutina] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [day, setDay] = useState(null);
  const actions = useRoutineActions((action) => {
    if (action === "delete") router.replace(routineUrl(gym));
    else setRutina((previous) => ({ ...previous, archivada: action === "archive" }));
  });

  useEffect(() => {
    if (loading) return;
    let current = true;
    setError("");
    routinesApi.getRoutineDetail(rutinaId).then((item) => {
      if (!current) return;
      setRutina(item);
      setDay((previous) => previous ?? suggestedDay(item));
    })
      .catch((err) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [loading, rutinaId, retry]);

  return <main className="routine-page routine-stack">
    <Link href={routineUrl(gym)}>Volver a rutinas</Link>
    {error ? <p role="alert" className="routine-error">{error} <button type="button" onClick={() => setRetry(retry + 1)}>Reintentar</button></p>
      : !rutina ? <p role="status">Cargando rutina…</p> : <>
        <header className="routine-header">
          <div>
            {rutina.archivada && <p>Rutina archivada</p>}
            <h1>{rutina.nombre}</h1>
            {rutina.descripcion && <p>{rutina.descripcion}</p>}
          </div>
          <RoutineActions rutina={rutina} gym={gym} onChange={actions.change} busy={actions.busy}
            day={isPerDay(rutina.ejercicios) && rutina.dias.includes(day) ? day : null} />
        </header>
        {actions.notice && <p role="status">{actions.notice}</p>}
        {actions.actionError && <p role="alert" className="routine-error">{actions.actionError}</p>}
        <section className="routine-card routine-panel">
          <RoutineFacts rutina={rutina} />
          {rutina.objetivo && <p><strong>Objetivo</strong> · {rutina.objetivo}</p>}
        </section>
        {isPerDay(rutina.ejercicios) ? <RoutineDays rutina={rutina} day={day} setDay={setDay} /> : <section className="routine-stack">
          <h2>Ejercicios</h2>
          {!!rutina.dias.length && <p className="routine-muted">Se hacen todos los días de entrenamiento. Edita la rutina para organizarlos por día.</p>}
          <ol className="routine-stack">{rutina.ejercicios.map((item) => <RoutineExerciseDetail key={item.orden} item={item} position={item.orden} />)}</ol>
        </section>}
        {rutina.notas && <section className="routine-card routine-panel"><h2>Notas generales</h2><p>{rutina.notas}</p></section>}
      </>}
  </main>;
}
