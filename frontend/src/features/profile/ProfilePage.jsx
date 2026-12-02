"use client";

import "./profile.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import AuthInput from "@/src/components/ui/AuthInput";
import { useAuth } from "@/src/features/auth/context/AuthContext";
import { mensajeOAuth } from "@/src/features/auth/oauthMensajes";
import { cuentaApi } from "./cuentaApi";
import {
  AYUDA_CONTRASENA, iniciales, mensajeError, nombresCambiados,
  validarContrasenaNueva, validarCorreoNuevo, validarNombres,
} from "./profileModel";

const ROLES = {
  usuario_particular: "Plan individual",
  cliente: "Cliente de gimnasio",
  admin: "Administración de gimnasio",
  super_admin: "Superadministrador",
};

function Aviso({ estado }) {
  if (!estado?.texto) return null;
  return estado.tipo === "error"
    ? <p role="alert" className="perfil-aviso perfil-aviso-error">{estado.texto}</p>
    : <p role="status" className="perfil-aviso perfil-aviso-ok">{estado.texto}</p>;
}

function Boton({ ocupado, textoOcupado, children, ...props }) {
  return <button className="perfil-boton" type="submit" disabled={ocupado || props.disabled} aria-busy={ocupado || undefined} {...props}>
    {ocupado ? textoOcupado : children}
  </button>;
}

function DatosPersonales({ cuenta, alGuardar }) {
  const [form, setForm] = useState({ nombres: cuenta.nombres, apellidos: cuenta.apellidos });
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const cambiado = nombresCambiados(cuenta, form);

  async function guardar(event) {
    event.preventDefault();
    const error = validarNombres(form);
    if (error) return setAviso({ tipo: "error", texto: error });
    setGuardando(true);
    setAviso(null);
    try {
      const { cuenta: nueva } = await cuentaApi.actualizarNombres(form);
      setForm({ nombres: nueva.nombres, apellidos: nueva.apellidos });
      await alGuardar(nueva);
      setAviso({ tipo: "ok", texto: "Datos guardados." });
    } catch (err) {
      setAviso({ tipo: "error", texto: mensajeError(err, "No se pudieron guardar tus datos. Intenta de nuevo.") });
    } finally {
      setGuardando(false);
    }
  }

  return <section className="perfil-card" aria-labelledby="perfil-datos">
    <h2 id="perfil-datos">Datos personales</h2>
    <form onSubmit={guardar} className="perfil-form" noValidate>
      <div className="perfil-dos">
        <AuthInput label="Nombres" id="perfil-nombres" autoComplete="given-name" maxLength={60} value={form.nombres}
          onChange={(e) => setForm((f) => ({ ...f, nombres: e.target.value }))} />
        <AuthInput label="Apellidos" id="perfil-apellidos" autoComplete="family-name" maxLength={60} value={form.apellidos}
          onChange={(e) => setForm((f) => ({ ...f, apellidos: e.target.value }))} />
      </div>
      <Aviso estado={aviso} />
      <div className="perfil-acciones">
        <Boton ocupado={guardando} textoOcupado="Guardando…" disabled={!cambiado}>Guardar cambios</Boton>
      </div>
    </form>
  </section>;
}

function SinContrasena({ accion }) {
  return <p className="perfil-nota">
    Tu cuenta entra con Google y no tiene contraseña local. Para {accion}, primero crea una contraseña desde{" "}
    <Link href="/forgot-password">«¿Olvidaste tu contraseña?»</Link>: te enviaremos un enlace a tu correo.
  </p>;
}

function Correo({ cuenta, alCambiar }) {
  const [paso, setPaso] = useState("ver");
  const [form, setForm] = useState({ correo: "", contrasenaActual: "", codigo: "" });
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);

  function reiniciar(nuevoAviso = null) {
    setPaso("ver");
    setForm({ correo: "", contrasenaActual: "", codigo: "" });
    setAviso(nuevoAviso);
  }

  async function solicitar(event) {
    event?.preventDefault();
    const error = validarCorreoNuevo(form.correo, cuenta.correo) || (!form.contrasenaActual && "Escribe tu contraseña actual.");
    if (error) return setAviso({ tipo: "error", texto: error });
    setOcupado(true);
    setAviso(null);
    try {
      const { message, correo } = await cuentaApi.solicitarCorreo({ correo: form.correo, contrasenaActual: form.contrasenaActual });
      setForm((f) => ({ ...f, correo, codigo: "" }));
      setPaso("confirmar");
      setAviso({ tipo: "ok", texto: message });
    } catch (err) {
      setAviso({ tipo: "error", texto: mensajeError(err, "No se pudo enviar el código. Intenta de nuevo.") });
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar(event) {
    event.preventDefault();
    if (!/^\d{6}$/.test(form.codigo.trim())) return setAviso({ tipo: "error", texto: "El código tiene 6 dígitos." });
    setOcupado(true);
    setAviso(null);
    try {
      const { cuenta: nueva, message } = await cuentaApi.confirmarCorreo({ correo: form.correo, codigo: form.codigo.trim() });
      await alCambiar(nueva);
      reiniciar({ tipo: "ok", texto: message });
    } catch (err) {
      setAviso({ tipo: "error", texto: mensajeError(err, "No se pudo confirmar el código. Intenta de nuevo.") });
    } finally {
      setOcupado(false);
    }
  }

  return <section className="perfil-card" aria-labelledby="perfil-correo">
    <h2 id="perfil-correo">Correo electrónico</h2>
    <p className="perfil-dato"><span>Correo actual</span><strong>{cuenta.correo}</strong></p>
    {!cuenta.tieneContrasena ? <SinContrasena accion="cambiar el correo" /> : paso === "ver" ? <>
      <Aviso estado={aviso} />
      <div className="perfil-acciones">
        <button type="button" className="perfil-boton perfil-boton-sec" onClick={() => { setAviso(null); setPaso("solicitar"); }}>Cambiar correo</button>
      </div>
    </> : paso === "solicitar" ? <form key="solicitar" onSubmit={solicitar} className="perfil-form" noValidate>
      <AuthInput label="Correo nuevo" id="perfil-correo-nuevo" type="email" autoComplete="email" icon="mail" maxLength={254}
        value={form.correo} onChange={(e) => setForm((f) => ({ ...f, correo: e.target.value }))} />
      <AuthInput label="Contraseña actual" id="perfil-correo-contrasena" type="password" autoComplete="current-password" icon="lock"
        ayuda="La pedimos para confirmar que eres tú." value={form.contrasenaActual}
        onChange={(e) => setForm((f) => ({ ...f, contrasenaActual: e.target.value }))} />
      {cuenta.proveedor === "google" && <p className="perfil-nota">
        Podrás seguir entrando con Google: tu cuenta queda vinculada a tu Google, no al correo.
      </p>}
      <Aviso estado={aviso} />
      <div className="perfil-acciones">
        <Boton ocupado={ocupado} textoOcupado="Enviando código…">Enviar código</Boton>
        <button type="button" className="perfil-boton perfil-boton-sec" onClick={() => reiniciar()} disabled={ocupado}>Cancelar</button>
      </div>
    </form> : <form key="confirmar" onSubmit={confirmar} className="perfil-form" noValidate>
      <p className="perfil-nota">Escribe el código de 6 dígitos que enviamos a <strong>{form.correo}</strong>. Tu correo no cambia hasta que lo confirmes.</p>
      <AuthInput label="Código de verificación" id="perfil-codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
        value={form.codigo} onChange={(e) => setForm((f) => ({ ...f, codigo: e.target.value.replace(/\D/g, "") }))} />
      <Aviso estado={aviso} />
      <div className="perfil-acciones">
        <Boton ocupado={ocupado} textoOcupado="Confirmando…">Confirmar correo</Boton>
        <button type="button" className="perfil-boton perfil-boton-sec" onClick={() => solicitar()} disabled={ocupado}>Reenviar código</button>
        <button type="button" className="perfil-boton perfil-boton-sec" onClick={() => reiniciar()} disabled={ocupado}>Cancelar</button>
      </div>
    </form>}
  </section>;
}

function Contrasena({ cuenta, alCambiar }) {
  const vacio = { actual: "", nueva: "", confirmacion: "" };
  const [form, setForm] = useState(vacio);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const campo = (nombre) => (e) => setForm((f) => ({ ...f, [nombre]: e.target.value }));

  async function cambiar(event) {
    event.preventDefault();
    const error = (!form.actual && "Escribe tu contraseña actual.") || validarContrasenaNueva(form);
    if (error) return setAviso({ tipo: "error", texto: error });
    setOcupado(true);
    setAviso(null);
    try {
      const { message } = await cuentaApi.cambiarContrasena({ contrasenaActual: form.actual, contrasenaNueva: form.nueva });
      setForm(vacio);
      await alCambiar();
      setAviso({ tipo: "ok", texto: message });
    } catch (err) {
      setAviso({ tipo: "error", texto: mensajeError(err, "No se pudo cambiar la contraseña. Intenta de nuevo.") });
    } finally {
      setOcupado(false);
    }
  }

  return <section className="perfil-card" aria-labelledby="perfil-contrasena">
    <h2 id="perfil-contrasena">Cambiar contraseña</h2>
    {!cuenta.tieneContrasena ? <SinContrasena accion="usar una contraseña" /> :
      <form onSubmit={cambiar} className="perfil-form" noValidate>
        <AuthInput label="Contraseña actual" id="perfil-contrasena-actual" type="password" autoComplete="current-password" icon="lock"
          value={form.actual} onChange={campo("actual")} />
        <AuthInput label="Contraseña nueva" id="perfil-contrasena-nueva" type="password" autoComplete="new-password" icon="lock"
          minLength={8} maxLength={30} ayuda={AYUDA_CONTRASENA} value={form.nueva} onChange={campo("nueva")} />
        <AuthInput label="Confirmar contraseña nueva" id="perfil-contrasena-confirmacion" type="password" autoComplete="new-password" icon="lock"
          maxLength={30} value={form.confirmacion} onChange={campo("confirmacion")} />
        <Aviso estado={aviso} />
        <div className="perfil-acciones">
          <Boton ocupado={ocupado} textoOcupado="Cambiando…">Cambiar contraseña</Boton>
        </div>
        <p className="perfil-nota">Al cambiarla se cierran tus sesiones en otros dispositivos.</p>
      </form>}
  </section>;
}

// Vincular Google exige la sesión iniciada: el backend lo comprueba al salir
// y al volver de Google, y regresa aquí con ?oauth=<resultado>.
function Google({ cuenta, resultado }) {
  const vinculada = cuenta.proveedor === "google";
  const [saliendo, setSaliendo] = useState(false);
  const [aviso, setAviso] = useState(null);

  // Una petición autenticada antes de salir renueva el access token si venció
  // (el backend exige una sesión activa para empezar a vincular).
  async function vincular() {
    setSaliendo(true);
    setAviso(null);
    try {
      await cuentaApi.obtener();
      window.location.assign("/api/auth/oauth/google?destino=vincular");
    } catch (err) {
      setSaliendo(false);
      setAviso({ tipo: "error", texto: mensajeError(err, "No se pudo iniciar la vinculación. Intenta de nuevo.") });
    }
  }

  return <section className="perfil-card" aria-labelledby="perfil-google">
    <h2 id="perfil-google">Acceso con Google</h2>
    {resultado && <Aviso estado={resultado === "ok"
      ? { tipo: "ok", texto: "Google quedó vinculado a tu cuenta." }
      : { tipo: "error", texto: mensajeOAuth(resultado) }} />}
    {vinculada ? <p className="perfil-nota">
      Tu cuenta está vinculada a Google. Puedes entrar con «Continuar con Google» aunque cambies tu correo en J&amp;J GYM.
    </p> : <>
      <p className="perfil-nota">Vincula tu cuenta de Google para entrar sin contraseña. Solo se puede vincular una cuenta de Google.</p>
      <div className="perfil-acciones">
        <button type="button" className="perfil-boton perfil-boton-sec" onClick={vincular} disabled={saliendo} aria-busy={saliendo || undefined}>
          {saliendo ? "Abriendo Google…" : "Vincular Google"}
        </button>
      </div>
      <Aviso estado={aviso} />
    </>}
  </section>;
}

export default function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [cuenta, setCuenta] = useState(null);
  const [estado, setEstado] = useState("cargando");
  const [resultadoGoogle, setResultadoGoogle] = useState(null);

  async function cargar() {
    setEstado("cargando");
    try {
      const { cuenta: datos } = await cuentaApi.obtener();
      setCuenta(datos);
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }

  useEffect(() => {
    // Vuelta del flujo «Vincular Google»: muestra el resultado una sola vez.
    const url = new URL(window.location.href);
    const oauth = url.searchParams.get("oauth");
    if (oauth) {
      setResultadoGoogle(oauth);
      url.searchParams.delete("oauth");
      window.history.replaceState(window.history.state, "", url);
    }
    void cargar();
  }, []);

  // Tras un cambio, el menú y los saludos leen el perfil del contexto.
  async function actualizar(nueva) {
    if (nueva) setCuenta(nueva);
    await refreshProfile();
  }

  const rol = profile?.tipo_usuario;
  const nombre = cuenta ? `${cuenta.nombres} ${cuenta.apellidos}` : "";

  return <main className="perfil-page">
    <header className="perfil-header">
      <h1>Mi perfil</h1>
      <p>Consulta y actualiza los datos de tu cuenta.</p>
    </header>

    {estado === "cargando" && <p role="status" className="perfil-card">Cargando tus datos…</p>}
    {estado === "error" && <div role="alert" className="perfil-card perfil-error">
      <p>No se pudieron cargar tus datos.</p>
      <button type="button" className="perfil-boton perfil-boton-sec" onClick={cargar}>Reintentar</button>
    </div>}

    {estado === "listo" && cuenta && <>
      <section className="perfil-card perfil-resumen" aria-label="Resumen de la cuenta">
        <span className="perfil-avatar" aria-hidden="true">{iniciales(cuenta.nombres, cuenta.apellidos)}</span>
        <div>
          <strong>{nombre}</strong>
          <span>{cuenta.correo}</span>
          <span className="perfil-etiquetas">
            {ROLES[rol] && <span className="perfil-pill">{ROLES[rol]}</span>}
            <span className="perfil-pill">{cuenta.proveedor === "google" ? "Acceso con Google" : "Acceso con correo"}</span>
          </span>
        </div>
        {rol === "super_admin" && <div className="perfil-atajos">
          <Link href="/dashboard/resenas?vista=propias" className="perfil-boton perfil-boton-sec">Mis reseñas</Link>
          <Link href="/dashboard/reportes?categoria=personales" className="perfil-boton perfil-boton-sec">Mis reportes</Link>
        </div>}
      </section>
      <DatosPersonales cuenta={cuenta} alGuardar={actualizar} />
      <Correo cuenta={cuenta} alCambiar={actualizar} />
      <Contrasena cuenta={cuenta} alCambiar={() => actualizar()} />
      <Google cuenta={cuenta} resultado={resultadoGoogle} />
    </>}
  </main>;
}
