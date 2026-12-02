import { useEffect, useRef, useState } from "react";
import { normalize } from "../hooks/trainingSessionModel";

// Selector de ejercicios. La lista tiene su propio desplazamiento y la barra de
// acciones queda fija al pie del diálogo mientras haya ejercicios
// seleccionados, sin obligar a desplazarse hasta el final.
export default function TrainingCatalogDialog({ catalog, onSelect, onClose, single, limit = 30 }) {
  const dialog = useRef(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [equipment, setEquipment] = useState("");
  const [selected, setSelected] = useState([]);
  useEffect(() => { dialog.current.showModal(); }, []);
  const all = catalog.flatMap((item) => item.ejercicios);
  const results = all.filter((item) => normalize(item.nombre).includes(normalize(query)) &&
    (!group || item.grupo_slug === group) && (!equipment || item.equipo === equipment));
  const count = selected.length;
  const full = !single && count >= limit;
  const label = single ? "Sustituir ejercicio" : `Agregar ${count} ${count === 1 ? "ejercicio" : "ejercicios"}`;

  return (
    <dialog ref={dialog} className="training-dialog training-catalog-dialog" onClose={onClose} aria-labelledby="catalog-title">
      <div className="training-dialog-heading">
        <h2 id="catalog-title">{single ? "Sustituir ejercicio" : "Seleccionar ejercicios"}</h2>
        <button type="button" onClick={() => dialog.current.close()}>Cerrar</button>
      </div>
      <div className="training-catalog-filters">
        <label>Buscar ejercicio<input autoFocus type="search" placeholder="Buscar ejercicio…" value={query}
          onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="training-filters">
          <label>Grupo muscular<select value={group} onChange={(event) => setGroup(event.target.value)}>
            <option value="">Todos</option>
            {catalog.map((item) => <option key={item.slug} value={item.slug}>{item.nombre}</option>)}
          </select></label>
          <label>Equipamiento<select value={equipment} onChange={(event) => setEquipment(event.target.value)}>
            <option value="">Todos</option>
            {[...new Set(all.map((item) => item.equipo).filter(Boolean))].sort().map((item) => <option key={item}>{item}</option>)}
          </select></label>
        </div>
      </div>
      <div className="training-catalog-results">
        {!results.length && <p>No hay ejercicios que coincidan.</p>}
        {results.map((item) => {
          const checked = selected.includes(item.id);
          return <div key={item.id} className="training-catalog-item" data-selected={checked}>
            <label><input type={single ? "radio" : "checkbox"} name="catalog-selection" checked={checked}
              disabled={!checked && full} onChange={() => setSelected((previous) => single
                ? [item.id] : previous.includes(item.id) ? previous.filter((id) => id !== item.id) : [...previous, item.id])} />
              <span><strong>{item.nombre}</strong><small>{[item.grupo_nombre, item.equipo].filter(Boolean).join(" · ")}</small></span>
            </label>
            {item.descripcion && <details><summary>Instrucciones</summary><p>{item.descripcion}</p></details>}
          </div>;
        })}
      </div>
      <p className="training-visually-hidden" role="status">
        {count ? (single ? "Ejercicio seleccionado" : `${count} ${count === 1 ? "ejercicio seleccionado" : "ejercicios seleccionados"}`) : ""}
      </p>
      {count > 0 && <div className="training-catalog-bar">
        <span>{single ? "1 seleccionado" : `${count} ${count === 1 ? "seleccionado" : "seleccionados"}`}{full && " · límite alcanzado"}</span>
        {!single && <button type="button" onClick={() => setSelected([])}>Limpiar</button>}
        <button type="button" className="training-primary" onClick={() => {
          onSelect(selected.map((id) => all.find((item) => item.id === id)));
          dialog.current.close();
        }}>{label}</button>
      </div>}
    </dialog>
  );
}
