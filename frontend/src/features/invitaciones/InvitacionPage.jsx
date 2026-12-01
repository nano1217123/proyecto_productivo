"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/src/features/auth/context/AuthContext";
import { AuthGoogleButton } from "@/src/features/auth/components/AuthSplitLayout";
import { guardarInvitacionOAuth, tomarInvitacionOAuth, useInvitacionPendiente } from "./InvitacionContext";
import { http } from "@/src/lib/api/httpClient";
import styles from "./invitacion.module.css";

const fecha = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota",
});

const erroresGoogle = {
  cancelled: "Cancelaste el acceso con Google. Puedes intentarlo de nuevo.",
  invalid: "El acceso con Google expiró o no es válido. Inténtalo de nuevo.",
  error: "No se pudo completar el acceso con Google. Inténtalo de nuevo.",
};

function mensaje(error) {
  if (error.status === 401) return "Tu sesión terminó. Inicia sesión para continuar.";
  if (error.status === 429) return "Hiciste demasiados intentos. Espera un momento.";
  if ([403, 404, 409].includes(error.status) && error.body?.message) return error.body.message;
  return "No pudimos completar la solicitud. Inténtalo de nuevo.";
}

export default function InvitacionPage() {
  const router = useRouter();
  const { user, loading, sessionError, refreshProfile, loginWithGoogle } = useAuth();
  const { pendiente, setPendiente } = useInvitacionPendiente();
  const codigoPendiente = pendiente?.codigo;
  const [codigo, setCodigo] = useState("");
  const [invitacion, setInvitacion] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [canje, setCanje] = useState(null);
  const [loginAbierto, setLoginAbierto] = useState(false);
  const solicitud = useRef(false);
  const contextoLeido = useRef(false);
  const confirmada = Boolean(user && confirmacion === user.idusuario);

  const consultar = useCallback(async (valor, conservarError = false) => {
    if (solicitud.current) return;
    solicitud.current = true;
    setOcupado(true);
    setInvitacion(null);
    setConfirmacion(null);
    if (!conservarError) setError("");
    try {
      const resultado = await http.post("/api/invitaciones/consulta", { codigo: valor });
      setInvitacion(resultado.invitacion);
    } catch (err) {
      setError(mensaje(err));
    } finally {
      solicitud.current = false;
      setOcupado(false);
    }
  }, []);

  useEffect(() => {
    function cargarCodigo() {
      if (solicitud.current) return;
      const url = new URL(window.location.href);
      const codigoEnlace = new URLSearchParams(url.hash.slice(1)).get("codigo");
      // Vuelta de Google: recupera el código guardado antes de salir del sitio.
      const oauth = url.searchParams.get("oauth");
      const codigoGoogle = contextoLeido.current ? null : tomarInvitacionOAuth();
      if (oauth && oauth !== "ok") {
        url.searchParams.delete("oauth");
        window.history.replaceState(window.history.state, "", url);
        setError(erroresGoogle[oauth] ?? erroresGoogle.error);
      }
      const inicial = codigoEnlace ?? (contextoLeido.current ? null : codigoPendiente ?? codigoGoogle);
      contextoLeido.current = true;
      if (codigoEnlace !== null) {
        url.hash = "";
        window.history.replaceState(window.history.state, "", url);
        setCanje(null);
        if (codigoEnlace !== codigoPendiente) setPendiente(null);
      }
      if (inicial == null) return;
      setCodigo(inicial);
      void consultar(inicial.trim(), Boolean(oauth && oauth !== "ok"));
    }
    cargarCodigo();
    window.addEventListener("hashchange", cargarCodigo);
    return () => window.removeEventListener("hashchange", cargarCodigo);
  }, [consultar, codigoPendiente, ocupado, setPendiente]);

  useEffect(() => {
    if (!loginAbierto || user) return;
    function alVolver() { void refreshProfile(); }
    window.addEventListener("focus", alVolver);
    return () => window.removeEventListener("focus", alVolver);
  }, [loginAbierto, user, refreshProfile]);

  async function irAlDashboard(usuarioId, gymSlug) {
    const perfil = await refreshProfile();
    if (perfil?.idusuario === usuarioId && perfil.tipo_usuario === "cliente" && perfil.sede === gymSlug) {
      router.replace("/dashboard");
      return;
    }
    setError("El canje se completó. Vuelve a actualizar tu sesión para abrir el dashboard.");
  }

  async function aceptar() {
    if (!invitacion || !confirmada || solicitud.current) return;
    solicitud.current = true;
    setOcupado(true);
    setError("");
    try {
      const perfil = await refreshProfile();
      if (perfil?.idusuario !== confirmacion) {
        setConfirmacion(null);
        setError("Vuelve a verificar tu sesión y confirma la cuenta antes de aceptar.");
        return;
      }
      const { canje: resultado } = await http.post("/api/invitaciones/canje", { codigo: codigo.trim() });
      setCanje({ usuarioId: perfil.idusuario, gymSlug: resultado.gymSlug });
      setPendiente(null);
      setCodigo("");
      setConfirmacion(null);
      await irAlDashboard(perfil.idusuario, resultado.gymSlug);
    } catch (err) {
      setError(mensaje(err));
    } finally {
      solicitud.current = false;
      setOcupado(false);
    }
  }

  return (
    <main className={styles.pagina}>
      <section className={styles.tarjeta} aria-labelledby="titulo-invitacion">
        <h1 id="titulo-invitacion">Invitación al gimnasio</h1>
        {!canje && (
          <form onSubmit={(event) => { event.preventDefault(); void consultar(codigo.trim()); }}>
            <label htmlFor="codigo-invitacion">Código de invitación</label>
            <input
              id="codigo-invitacion" value={codigo} autoComplete="off" autoCapitalize="none"
              spellCheck={false} maxLength={128} required disabled={ocupado}
              onChange={(event) => {
                setCodigo(event.target.value);
                setInvitacion(null);
                setConfirmacion(null);
                setError("");
              }}
            />
            <button type="submit" disabled={ocupado || !codigo.trim()}>Consultar invitación</button>
          </form>
        )}
        {ocupado && <p role="status">Procesando invitación…</p>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {user && !invitacion && !ocupado && !canje && (
          <Link href="/dashboard">Ir al dashboard</Link>
        )}
        {canje ? (
          <button type="button" disabled={ocupado} onClick={() => void irAlDashboard(canje.usuarioId, canje.gymSlug)}>
            Actualizar sesión y abrir dashboard
          </button>
        ) : invitacion && (
          <div className={styles.detalle}>
            <h2>{invitacion.sede.nombre}</h2>
            <p>Sede en {invitacion.sede.ubicacion}</p>
            <p>Vence el <time dateTime={invitacion.venceEn}>{fecha.format(new Date(invitacion.venceEn))}</time></p>
            {loading ? <p role="status">Verificando sesión…</p> : sessionError ? (
              <button type="button" onClick={() => void refreshProfile()}>Volver a verificar la sesión</button>
            ) : user ? (
              <>
                <p>Cuenta para vincular <strong>{user.nombres} {user.apellidos}</strong></p>
                <label className={styles.confirmacion}>
                  <input
                    type="checkbox" checked={confirmada} disabled={ocupado}
                    onChange={(event) => setConfirmacion(event.target.checked ? user.idusuario : null)}
                  />
                  Confirmo que quiero vincular esta cuenta a esta sede.
                </label>
                <button type="button" disabled={!confirmada || ocupado} onClick={() => void aceptar()}>
                  Aceptar invitación
                </button>
              </>
            ) : (
              <>
                <a href="/login" target="_blank" rel="noopener noreferrer" onClick={() => setLoginAbierto(true)}>
                  Iniciar sesión en otra pestaña
                </a>
                <button type="button" disabled={ocupado} onClick={() => {
                  setPendiente({ codigo: codigo.trim(), invitacion });
                  router.push("/register?invitacion=1");
                }}>
                  Crear cuenta con esta invitación
                </button>
                {loginAbierto && (
                  <button type="button" onClick={() => void refreshProfile()}>Ya inicié sesión</button>
                )}
                <div className={styles.google}>
                  <AuthGoogleButton onClick={() => {
                    guardarInvitacionOAuth(codigo.trim());
                    loginWithGoogle(null, { destino: "invitacion" });
                  }} />
                  <p>Inicia sesión o crea tu cuenta con Google. Al volver, confirma la vinculación a la sede.</p>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
