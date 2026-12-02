"use client";

import Link from "next/link";
import AuthSplitLayout, { AuthGoogleButton, AuthIcon } from "../components/AuthSplitLayout";
import styles from "../components/authSplit.module.css";
import { useSearchParams } from "next/navigation";
import { useSedes } from "@/src/features/sedes/hooks/useSedes";
import { Suspense } from "react";
import { RecaptchaScript } from "../components/RecaptchaScript";
import { useAuth } from "../context/AuthContext";
import { useRegisterForm } from "../hooks/useRegisterForm";
import AuthInput from "@/src/components/ui/AuthInput";
import { guardarInvitacionOAuth, useInvitacionPendiente } from "@/src/features/invitaciones/InvitacionContext";

function RegisterForm() {
  const { loginWithGoogle } = useAuth();
  const params = useSearchParams();
  const conInvitacion = params.get("invitacion") === "1";
  const gym = conInvitacion ? null : params.get("gym");
  const { pendiente } = useInvitacionPendiente();
  const sedeInvitada = conInvitacion ? pendiente?.invitacion.sede : null;
  const { sede } = useSedes();
  const nombreSede = gym ? sede(gym)?.nombre : null;
  const { form, error, errorConfirmacion, submitting, handleChange, handleSubmit } = useRegisterForm(gym, conInvitacion);

  return (
    <>
      <RecaptchaScript />
      {nombreSede && <p className={styles.note}>Registro desde {nombreSede}</p>}
      {error && <div role="alert" className={styles.error}>{error}</div>}

      {sedeInvitada && (
        <p className={styles.note}>
          Invitación a <strong>{sedeInvitada.nombre}</strong>, sede en {sedeInvitada.ubicacion}.
          Podrás confirmar la vinculación después de verificar tu correo.
        </p>
      )}
      {conInvitacion && !sedeInvitada ? (
        <p className={styles.note}>
          Vuelve a abrir el enlace original o <Link href="/invitaciones">introduce el código de invitación</Link> para continuar.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.names}>
            <AuthInput label="Nombres" id="nombres" value={form.nombres} onChange={(e) => handleChange("nombres", e.target.value)} />
            <AuthInput label="Apellidos" id="apellidos" value={form.apellidos} onChange={(e) => handleChange("apellidos", e.target.value)} />
          </div>
          <AuthInput label="Correo electrónico" id="email" type="email" value={form.email} onChange={(e) => handleChange("email", e.target.value)} icon="mail" />
          <AuthInput label="Contraseña" ayuda="De 8 a 30 caracteres, con al menos una mayúscula y un número." minLength={8} maxLength={30} autoComplete="new-password" id="password" type="password" value={form.password} onChange={(e) => handleChange("password", e.target.value)} icon="lock" />
          <AuthInput label="Confirmar contraseña" error={errorConfirmacion} autoComplete="new-password" id="confirmPassword" type="password" value={form.confirmPassword} onChange={(e) => handleChange("confirmPassword", e.target.value)} icon="lock" />

          <label className={styles.consent}>
            <input type="checkbox" id="aceptaTerminos" name="aceptaTerminos" required checked={form.aceptaTerminos} onChange={(e) => handleChange("aceptaTerminos", e.target.checked)} />
            <span>
              Acepto los <Link href="/terminos" target="_blank">Términos y condiciones</Link> y autorizo el tratamiento de mis datos personales, incluidos los datos de salud que decida registrar, según la <Link href="/privacidad" target="_blank">Política de privacidad</Link>.
            </span>
          </label>

          <button className={styles.primary} type="submit" aria-busy={submitting} disabled={submitting}>
            {submitting ? "Creando cuenta..." : <>Crear cuenta <AuthIcon name="arrow" /></>}
          </button>
        </form>
      )}

      {sedeInvitada && (
        <AuthGoogleButton onClick={() => {
          guardarInvitacionOAuth(pendiente.codigo);
          loginWithGoogle(null, { destino: "invitacion" });
        }} />
      )}

      {!conInvitacion && (
        <>
          <Link href="/invitaciones" className={styles.invitation}>
            <AuthIcon name="ticket" />
            <span><strong>¿Tienes una invitación?</strong><small>Únete a tu gimnasio</small></span>
            <AuthIcon name="chevron" />
          </Link>
          <AuthGoogleButton onClick={() => loginWithGoogle(gym)} />
        </>
      )}

      {!(conInvitacion && !sedeInvitada) && (
        <p className={styles.legal}>
          Si continúas con Google, aceptas los <Link href="/terminos" target="_blank">Términos y condiciones</Link> y la <Link href="/privacidad" target="_blank">Política de privacidad</Link>.
        </p>
      )}

      <p className={styles.footer}>
        {conInvitacion ? <Link href="/invitaciones">Volver a la invitación</Link> : (
          <>¿Ya tienes cuenta? <Link href={gym ? `/login?gym=${encodeURIComponent(gym)}` : "/login"}>Inicia sesión</Link></>
        )}
      </p>
    </>
  );
}

export default function RegisterPage() {
  return (
    <AuthSplitLayout registration>
      <Suspense fallback={<p role="status" className={styles.note}>Cargando...</p>}>
        <RegisterForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
