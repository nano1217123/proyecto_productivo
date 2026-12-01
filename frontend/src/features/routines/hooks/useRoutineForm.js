import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { exercisesApi } from "@/src/features/exercises/api/exercisesApi";
import { historyApi } from "@/src/features/training/api/historyApi";
import { routinesApi } from "../api/routinesApi";
import { DEFAULT_REPS, DEFAULT_SERIES, emptyTrainingDay, exerciseType, fieldsFor, isPerDay, itemsForDay, routineUrl,
  suggestedDay, todayWeekday, weekdays } from "../routineModel";

const empty = { nombre: "", diaEtiqueta: "", descripcion: "", objetivo: "", notas: "", dias: [] };
const payload = (info, items) => ({
  ...info,
  ejercicioIds: items.map((item) => item.ejercicio_id),
  planes: items.map((item) => ({ ...item.plan, dia: item.dia ?? null })),
});

function fromTraining(session, catalog) {
  if (!session?.sesion) throw new Error("No se encontró la sesión finalizada.");
  return session.sesion.ejercicios.map((item) => {
    const sets = item.series.filter((set) => set.completada);
    const first = sets[0];
    const reps = sets.map((set) => set.repeticiones).filter((value) => value != null);
    const min = reps.length ? Math.min(...reps) : null;
    const max = reps.length ? Math.max(...reps) : null;
    const plan = { tipo: item.tipo, series: item.tipo === "cardio" ? 1 : sets.length,
      descanso: item.descanso, notas: item.notas, repeticiones: min, repeticionesMax: max === min ? null : max,
      duracionSeg: item.tipo === "movilidad" && min != null ? null : first?.duracion_seg,
      pesoKg: first?.peso_kg, asistenciaKg: first?.asistencia_kg, distanciaKm: first?.distancia_km };
    return { ...catalog.find((exercise) => exercise.id === item.ejercicio_id), ejercicio_id: item.ejercicio_id, plan };
  });
}

function normalizeItem(item, key) {
  const tipo = exerciseType(item);
  const timed = item.plan?.duracionSeg != null;
  const plan = { tipo, notas: item.plan?.notas ?? null };
  for (const field of fieldsFor(tipo, timed)) plan[field] = item.plan?.[field] ?? (field === "series" ? 1 : null);
  return { ...item, key, plan, timed };
}

// Ejercicio recién agregado: 3 series de 10 repeticiones cuando el tipo las
// admite. Solo se aplica al agregar; nunca a configuraciones guardadas.
function newItem(ejercicio, key, dia) {
  const item = normalizeItem({ ...ejercicio, ejercicio_id: ejercicio.id, dia }, key);
  if ("series" in item.plan) item.plan.series = DEFAULT_SERIES;
  if ("repeticiones" in item.plan) item.plan.repeticiones = DEFAULT_REPS;
  return item;
}

export function useRoutineForm(gym, rutinaId, copia, entrenamiento, enabled) {
  const router = useRouter();
  const [catalogo, setCatalogo] = useState([]);
  const [cargandoDatos, setCargandoDatos] = useState(true);
  const [info, setInfo] = useState(empty);
  const [seleccionados, setSeleccionados] = useState([]);
  const [diaActivo, setDiaActivo] = useState(() => todayWeekday());
  const [guardando, setGuardando] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const sequence = useRef(0);
  const pending = useRef(false);
  const requestId = useRef(null);
  const inicial = useRef(JSON.stringify(payload(empty, [])));
  const cambiosPendientes = !cargandoDatos && !loadError && JSON.stringify(payload(info, seleccionados)) !== inicial.current;

  useEffect(() => {
    if (!cambiosPendientes) return;
    const destinoActual = window.location.href;
    const estadoActual = window.history.state;
    const mensaje = "Tienes cambios sin guardar. ¿Quieres descartarlos?";

    function confirmarHistorial(event) {
      if (pending.current || window.location.href === destinoActual || window.confirm(mensaje)) return;

      // Next también escucha popstate. Al cancelar, conserva el formulario
      // montado y repone su entrada de historial antes de que cambie la ruta.
      event.stopImmediatePropagation();
      window.history.pushState(estadoActual, "", destinoActual);
    }

    function confirmarSalida(event) {
      if (pending.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    function confirmarEnlace(event) {
      const enlace = event.target.closest?.("a[href]");
      const cerrarSesion = event.target.closest?.("[data-salida-rutina]");
      if (!cerrarSesion && (!enlace || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || enlace.target === "_blank" || enlace.href === location.href)) return;
      if (!window.confirm(mensaje)) event.preventDefault();
    }
    window.addEventListener("popstate", confirmarHistorial, true);
    window.addEventListener("beforeunload", confirmarSalida);
    document.addEventListener("click", confirmarEnlace, true);
    return () => {
      window.removeEventListener("popstate", confirmarHistorial, true);
      window.removeEventListener("beforeunload", confirmarSalida);
      document.removeEventListener("click", confirmarEnlace, true);
    };
  }, [cambiosPendientes]);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const source = rutinaId || copia;
    setLoadError("");
    setCargandoDatos(true);
    Promise.all([
      exercisesApi.getExerciseCatalog(),
      source ? routinesApi.getRoutineDetail(source) : null,
      entrenamiento && !source ? historyApi.detail(entrenamiento) : null,
    ]).then(([groups, routine, history]) => {
      if (!current) return;
      let details = empty;
      let items = [];
      if (routine) {
        details = { nombre: copia ? `${routine.nombre.slice(0, 52)} (copia)` : routine.nombre,
          diaEtiqueta: routine.dia_etiqueta || "", descripcion: routine.descripcion || "",
          objetivo: routine.objetivo || "", notas: routine.notas || "", dias: routine.dias };
        items = routine.ejercicios;
      } else if (history) {
        const session = history;
        // La sesión guardada como rutina queda asignada al día actual.
        const today = todayWeekday();
        items = fromTraining(session, groups.flatMap((group) => group.ejercicios)).map((item) => ({ ...item, dia: today }));
        details = { ...empty, nombre: (session.nombre || "Entrenamiento").slice(0, 60), notas: session.notas || "", dias: [today] };
      }
      const configured = items.map((item) => normalizeItem(item, ++sequence.current));
      setDiaActivo(routine ? suggestedDay({ dias: details.dias, ejercicios: configured }) : todayWeekday());
      inicial.current = JSON.stringify(payload(details, configured));
      setInfo(details);
      setSeleccionados(configured);
      setCatalogo(groups);
    }).catch((err) => { if (current) setLoadError(err.message); })
      .finally(() => { if (current) setCargandoDatos(false); });
    return () => { current = false; };
  }, [enabled, rutinaId, copia, entrenamiento, retry]);

  function changeInfo(field, value) {
    setInfo((previous) => ({ ...previous, [field]: value }));
  }

  // Agrega el ejercicio al día activo; un día de descanso pasa a ser de
  // entrenamiento. Al sustituir se conserva el día del ejercicio reemplazado.
  function agregarEjercicio(ejercicio, replacing) {
    if (replacing != null) {
      setSeleccionados((prev) => prev.map((item) => item.key === replacing
        ? newItem(ejercicio, ++sequence.current, item.dia ?? null) : item));
      return;
    }
    const delDia = itemsForDay(seleccionados, diaActivo);
    if (delDia.length >= 30 || delDia.some((item) => item.ejercicio_id === ejercicio.id)) return;
    const next = newItem(ejercicio, ++sequence.current, diaActivo);
    setSeleccionados((prev) => [...prev, next]);
    setInfo((previous) => previous.dias.includes(diaActivo) ? previous
      : { ...previous, dias: [...previous.dias, diaActivo].sort((a, b) => a - b) });
  }

  // Marca un día como de entrenamiento o de descanso. Al pasar a descanso se
  // quitan los ejercicios propios de ese día (con confirmación en la vista).
  function marcarDia(dia, entrenamiento) {
    setInfo((previous) => ({ ...previous, dias: entrenamiento
      ? [...new Set([...previous.dias, dia])].sort((a, b) => a - b)
      : previous.dias.filter((value) => value !== dia) }));
    if (!entrenamiento) setSeleccionados((prev) => prev.filter((item) => item.dia !== dia));
  }

  // Copia los ejercicios sin día (rutinas anteriores) a cada día de
  // entrenamiento, para editarlos por separado.
  function repartirPorDias() {
    if (!info.dias.length) return;
    setSeleccionados((prev) => {
      const comunes = prev.filter((item) => item.dia == null);
      const propios = prev.filter((item) => item.dia != null);
      return [...propios, ...info.dias.flatMap((dia) => comunes
        .filter((item) => !propios.some((own) => own.dia === dia && own.ejercicio_id === item.ejercicio_id))
        .map((item) => ({ ...item, dia, key: ++sequence.current, plan: { ...item.plan } })))];
    });
  }

  function configurarEjercicio(key, field, value) {
    setSeleccionados((previous) => previous.map((item) => {
      if (item.key !== key) return item;
      if (field === "tipo" || field === "timed") {
        const tipo = field === "tipo" ? value : item.plan.tipo;
        const timed = field === "timed" ? value : false;
        const next = normalizeItem({ ...item, plan: { ...item.plan, tipo, duracionSeg: timed ? item.plan.duracionSeg : null } }, key);
        if (timed) {
          delete next.plan.repeticiones;
          delete next.plan.repeticionesMax;
          next.plan.duracionSeg = item.plan.duracionSeg ?? null;
        }
        return { ...next, timed };
      }
      const parsed = value === "" ? null : field === "notas" ? value : Number(value);
      return { ...item, plan: { ...item.plan, [field]: parsed } };
    }));
  }

  function quitarCargasImportadas() {
    setSeleccionados((previous) => previous.map((item) => ({ ...item, plan: { ...item.plan, pesoKg: null } })));
  }

  function quitarEjercicio(key) {
    setSeleccionados((prev) => prev.filter((item) => item.key !== key));
  }

  // Mueve el ejercicio entre los del mismo día, sin mezclar días.
  function moverEjercicio(key, delta) {
    setSeleccionados((prev) => {
      const index = prev.findIndex((item) => item.key === key);
      if (index < 0) return prev;
      const grupo = prev.map((item, i) => [item, i]).filter(([item]) => (item.dia ?? null) === (prev[index].dia ?? null));
      const posicion = grupo.findIndex(([, i]) => i === index);
      const destino = grupo[posicion + delta]?.[1];
      if (destino == null) return prev;
      const next = [...prev];
      [next[index], next[destino]] = [next[destino], next[index]];
      return next;
    });
  }

  async function guardarRutina(event) {
    event.preventDefault();
    if (pending.current) return;
    setError("");
    if (!seleccionados.length) {
      setError("Agrega al menos un ejercicio a la rutina.");
      return;
    }
    const vacio = emptyTrainingDay(info.dias, seleccionados);
    if (vacio != null) {
      setDiaActivo(vacio);
      setError(`Agrega ejercicios al ${weekdays[vacio - 1].toLowerCase()} o márcalo como día de descanso.`);
      return;
    }
    const input = payload(info, seleccionados);
    pending.current = true;
    setGuardando(true);
    try {
      let id = rutinaId;
      if (id) await routinesApi.updateRoutine({ rutinaId: id, ...input });
      else {
        requestId.current ??= crypto.randomUUID();
        ({ id } = await routinesApi.createRoutine({ ...input, solicitudId: requestId.current }));
      }
      inicial.current = JSON.stringify(input);
      router.replace(routineUrl(gym, `/${id}`));
    } catch (err) {
      if (err.status === 400) requestId.current = null;
      setError(err.message);
      setGuardando(false);
      pending.current = false;
    }
  }

  return { catalogo, cargandoDatos, info, changeInfo, seleccionados, guardando, error, loadError,
    retryLoad: () => setRetry((value) => value + 1), agregarEjercicio, quitarEjercicio, moverEjercicio,
    configurarEjercicio, quitarCargasImportadas, guardarRutina, diaActivo, setDiaActivo, marcarDia, repartirPorDias,
    porDia: isPerDay(seleccionados) };
}
