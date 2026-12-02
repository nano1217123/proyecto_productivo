"use client";

import Link from "next/link";
import AuthInput from "@/src/components/ui/AuthInput";
import AuthSplitLayout, { AuthGoogleButton, AuthIcon } from "../components/AuthSplitLayout";
import styles from "../components/authSplit.module.css";
import { useSedes } from "@/src/features/sedes/hooks/useSedes";
import { RecaptchaScript } from "../components/RecaptchaScript";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuthForm } from "../hooks/useAuthForm";
import { useAuth } from "../context/AuthContext";
import { dashboardReturnTo } from "../returnTo.js";

function LoginForm() {
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const { login, loginWithGoogle } = useAuth();
  const searchParams = useSearchParams();
  const gym = searchParams.get("gym");
  const { sede } = useSedes();
  const nombreSede = gym ? sede(gym)?.nombre : null;
  const destination = dashboardReturnTo(searchParams.get("returnTo")) || (gym
    ? `/dashboard?gym=${encodeURIComponent(gym)}`
    : "/dashboard");

  const { email, setEmail, password, setPassword, error, setError, submitting, handleLogin } = useAuthForm(destination, gym);

  // Maneja los errores que el backend agrega a la URL (?oauth=error)
  useEffect(() => {
    const oauthError = searchParams.get("oauth");
    if (oauthError) {
      try {
        const sedePendiente = sessionStorage.getItem("jjgym:oauth:sede");
        sessionStorage.removeItem("jjgym:oauth:sede");
        if (sedePendiente && !searchParams.has("gym")) {
          const url = new URL(window.location.href);
          url.searchParams.set("gym", sedePendiente);
          window.history.replaceState(null, "", url);
        }
      } catch { /* sin almacenamiento */ }
    }
    if (oauthError === "cancelled") {
      setError("Cancelaste el inicio de sesión con Google.");
    } else if (oauthError === "invalid") {
      setError("El enlace de Google no es válido.");
    } else if (oauthError === "error") {
      setError("No se pudo completar el inicio de sesión con Google.");
    }
  }, [searchParams, setError]);

  const recuperacion = new URLSearchParams();
  if (email) recuperacion.set("email", email);
  if (gym) recuperacion.set("gym", gym);

  async function handleSubmit(event) {
    event.preventDefault();
    await handleLogin(login);
  }

  return (
    <>
      <RecaptchaScript />
      {nombreSede && <p className={styles.note}>Acceso desde {nombreSede}</p>}
      {error && <div role="alert" className={styles.error}>{error}</div>}

      <form onSubmit={handleSubmit} className={styles.form}>
        <AuthInput label="Correo electrónico" id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="tu@email.com" required autoComplete="email" icon="mail" />
        <AuthInput
          label="Contraseña"
          id="password"
          type={mostrarPassword ? "text" : "password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••••••"
          required
          autoComplete="current-password"
          icon="lock"
          control={
            <button type="button" onClick={() => setMostrarPassword((v) => !v)} className={styles.toggle} aria-label={mostrarPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
              <AuthIcon name={mostrarPassword ? "eyeOff" : "eye"} />
            </button>
          }
        >
          <Link href={`/forgot-password${recuperacion.size ? "?" + recuperacion : ""}`} className={styles.recovery}>¿Olvidaste tu contraseña?</Link>
        </AuthInput>

        <button className={styles.primary} type="submit" aria-busy={submitting} disabled={submitting}>
          {submitting ? "Ingresando..." : <>Iniciar sesión <AuthIcon name="arrow" /></>}
        </button>
      </form>

      <AuthGoogleButton onClick={() => loginWithGoogle(gym)} />
      <p className={styles.legal}>
        Si continúas con Google, aceptas los <Link href="/terminos" target="_blank">Términos y condiciones</Link> y la <Link href="/privacidad" target="_blank">Política de privacidad</Link>.
      </p>
      <p className={styles.footer}>¿No tienes cuenta? <Link href={gym ? `/register?gym=${encodeURIComponent(gym)}` : "/register"}>Regístrate</Link></p>
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthSplitLayout>
      <Suspense fallback={<p role="status" className={styles.note}>Cargando...</p>}>
        <LoginForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
