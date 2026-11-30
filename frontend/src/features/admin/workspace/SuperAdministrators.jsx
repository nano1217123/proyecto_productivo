"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HomeIcon } from "@/src/features/dashboard/components/HomePanel";
import { adminApi } from "../api/adminApi";
import BuscarCuenta, { VistaCuenta } from "../components/BuscarCuenta";
import { Feedback, PageHeading, useAction } from "./AdminUI";

const url = "/dashboard?seccion=crear-admin";
const steps = ["Cuenta", "Sedes", "Confirmar"];
const validRoles = ["usuario_particular", "cliente", "admin"];

export default function SuperAdministrators({ catalog, assigning }) {
  if (assigning) return <Assignment catalog={catalog} />;
  return <main>
    <PageHeading title="Administradores" description="Gestiona los accesos administrativos por sede."
      actions={<Link className="gym-button gym-primary" href={url + "&accion=asignar"}>Asignar administrador</Link>} />
    <section className="gym-card gym-stack-sm">
      <span className="super-icon"><HomeIcon name="shield" /></span>
      <h2>Consulta por correo</h2>
      <p className="gym-muted">Busca una cuenta registrada para consultar su rol, revisar sus sedes y actualizar sus permisos.</p>
      {catalog.sedes.length > 0 && <div className="gym-inline"><span className="gym-pill">{catalog.sedes.length} sedes registradas</span></div>}
    </section>
  </main>;
}

function Assignment({ catalog }) {
  const [step, setStep] = useState(0);
  const [account, setAccount] = useState(null);
  const [selection, setSelection] = useState([]);
  const [result, setResult] = useState(null);
  const title = useRef(null);
  const action = useAction();
  const previous = account?.sedes_administradas ?? [];
  const added = selection.filter(site => !previous.includes(site));
  const removed = previous.filter(site => !selection.includes(site));
  const retained = previous.filter(site => selection.includes(site));
  const blocked = account && (!account.email_verified ? "La cuenta debe verificar su correo." :
    !validRoles.includes(account.tipo_usuario) ? "Esta cuenta no puede recibir el rol de administrador." : "");
  const unchanged = account?.tipo_usuario === "admin" && !added.length && !removed.length;

  useEffect(() => { title.current?.focus(); }, [step, result]);

  function found(value) {
    setAccount(value);
    setSelection(value?.sedes_administradas ?? []);
    action.clear();
  }

  function toggle(site) {
    setSelection(current => current.includes(site) ? current.filter(value => value !== site) : [...current, site]);
  }

  function confirm() {
    if (!account || blocked || !selection.length || unchanged) return;
    void action.run(async () => {
      const response = await adminApi.asignarAdmin({ usuarioId: account.idusuario, correo: account.correo, gymSlugs: selection });
      setResult(response);
    }, "No se pudo completar la asignación. Verifica la cuenta e intenta de nuevo.");
  }

  return <main>
    <PageHeading eyebrow="Administradores" title="Asignar administrador" description="Revisa la cuenta, las sedes y los cambios de acceso antes de confirmar." />
    <div className="gym-stack super-workflow">
      {!result && <ol className="super-steps" aria-label="Progreso de la asignación">{steps.map((label, index) =>
        <li key={label} aria-current={index === step ? "step" : undefined}>
          <span aria-hidden="true">{index < step ? "✓" : index + 1}</span>{label}
          {index < step && <small className="gym-visually-hidden"> completado</small>}
        </li>)}</ol>}
      <section className="gym-card gym-stack">
        {result ? <>
          <h2 tabIndex={-1} ref={title}>Asignación completada</h2>
          <p role="status" className="gym-success">{result.message}</p>
          <VistaCuenta workspace final cuenta={{ ...account, tipo_usuario: "admin", sede: null, sedes_administradas: result.sedes }} nombreSede={catalog.nombreSede} />
          <div className="gym-actions"><Link className="gym-button gym-primary" href={url}>Finalizar</Link></div>
        </> : <>
          {step === 0 && <>
            <h2 tabIndex={-1} ref={title}>Buscar una cuenta existente</h2>
            <BuscarCuenta safeErrors workspace onResultado={found} />
            {account && <VistaCuenta workspace cuenta={account} nombreSede={catalog.nombreSede} />}
            {blocked && <p role="status" className="gym-error">{blocked}</p>}
          </>}
          {step === 1 && <>
            <h2 tabIndex={-1} ref={title}>Seleccionar sedes</h2>
            <p className="gym-muted">Las asignaciones actuales están seleccionadas. Desmarca una sede para retirar su acceso.</p>
            {catalog.cargando ? <Feedback loading /> : catalog.error ?
              <Feedback error="No se pudo cargar el catálogo de sedes." retry={catalog.reintentar} /> :
              !catalog.sedes.length ? <Feedback title="No hay sedes disponibles." /> :
              <fieldset className="super-options">
                <legend className="gym-visually-hidden">Sedes que podrá administrar</legend>
                {catalog.sedes.map(site => <label className="gym-card super-option" key={site.slug}>
                  <input type="checkbox" checked={selection.includes(site.slug)} onChange={() => toggle(site.slug)} />
                  <HomeIcon name="house" />
                  <span><strong>{site.nombre}</strong>{site.ubicacion && <small>{site.ubicacion}</small>}
                    {previous.includes(site.slug) && <small>Asignación actual</small>}</span>
                </label>)}
              </fieldset>}
            <p role="status">{selection.length} {selection.length === 1 ? "sede seleccionada" : "sedes seleccionadas"}</p>
            {unchanged && <p className="gym-muted">Selecciona los cambios de acceso para continuar.</p>}
          </>}
          {step === 2 && <>
            <h2 tabIndex={-1} ref={title}>Resumen de la asignación</h2>
            <VistaCuenta workspace cuenta={account} nombreSede={catalog.nombreSede} />
            <p><strong>Rol resultante</strong> · Administrador de sede</p>
            <ul className="gym-list">{[[retained, "Se mantiene", "retained"], [added, "Se añadirá", "added"], [removed, "Se retirará", "removed"]]
              .flatMap(([sites, label, tone]) => sites.map(site => <li key={site} className="gym-list-row">
                <strong>{catalog.nombreSede(site)}</strong><span className="gym-pill" data-change={tone}>{label}</span>
              </li>))}</ul>
            <div className="gym-card gym-card-accent gym-stack-sm">
              {added.length > 0 && <p>Esta operación concederá permisos administrativos sobre las sedes que se añadirán.</p>}
              {removed.length > 0 && <p>Se revocará el acceso administrativo a las sedes marcadas para retiro.</p>}
              {account.sede && <p>Al cambiar de rol, también se retirará la vinculación como cliente de {catalog.nombreSede(account.sede)}.</p>}
            </div>
          </>}
          {action.error && <p role="alert" className="gym-error">{action.error}</p>}
          <div className="gym-actions super-flow-actions">
            {step === 0 ? <Link className="gym-button" href={url}>Cancelar</Link> :
              <button type="button" className="gym-button" disabled={action.busy} onClick={() => { action.clear(); setStep(step - 1); }}>Volver</button>}
            {step < 2 ? <button type="button" className="gym-button gym-primary" onClick={() => setStep(step + 1)}
              disabled={!account || !!blocked || (step === 1 && (catalog.cargando || !!catalog.error || !selection.length || unchanged))}>Continuar</button> :
              <button type="button" className="gym-button gym-primary" onClick={confirm} disabled={action.busy} aria-busy={action.busy}>
                {action.busy ? "Confirmando…" : "Confirmar asignación"}</button>}
          </div>
        </>}
      </section>
    </div>
  </main>;
}
