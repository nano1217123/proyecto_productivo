import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/src/features/landing/elements";
import styles from "./authSplit.module.css";

const icons = {
  back: "M19 12H5m7-7-7 7 7 7",
  arrow: "M5 12h14m-7-7 7 7-7 7",
  chevron: "m9 18 6-6-6-6",
  mail: "M4 5h16v14H4z M4 7l8 6 8-6",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 1 1 8 0v4m-4 8v-3",
  eye: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff: "m3 3 18 18M10 6.2a11 11 0 0 1 2-.2c6.4 0 10 6 10 6a15 15 0 0 1-2.5 2.9M6.2 7.8A16 16 0 0 0 2 12s3.6 6 10 6a10 10 0 0 0 4.1-.9",
  ticket: "M3 6h18v4a2 2 0 1 0 0 4v4H3v-4a2 2 0 1 0 0-4z M15 6v2m0 3v2m0 3v2",
};

const registrationHighlights = [
  ["training", "Entrena"],
  ["list", "Organiza"],
  ["chart", "Progresa"],
];

export function AuthIcon({ name }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
  );
}

export function AuthGoogleButton({ onClick }) {
  return (
    <>
      <div className={styles.divider}>o continúa con</div>
      <button type="button" className={styles.google} onClick={onClick}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.43h11.01a9.41 9.41 0 0 1-4.08 6.18v5.14h6.62c3.87-3.57 6.06-8.83 6.06-14.83z" />
          <path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.55-4.71l-6.62-5.14c-1.83 1.22-4.16 1.95-6.93 1.95-5.32 0-9.82-3.59-11.43-8.42H5.74v5.29A20 20 0 0 0 24 44z" />
          <path fill="#FBBC05" d="M12.57 27.68a12.02 12.02 0 0 1 0-7.36v-5.29H5.74a20.02 20.02 0 0 0 0 17.94l6.83-5.29z" />
          <path fill="#EA4335" d="M24 11.9c3 0 5.68 1.03 7.8 3.05l5.85-5.85C34.12 5.81 29.51 4 24 4A20 20 0 0 0 5.74 15.03l6.83 5.29C14.18 15.49 18.68 11.9 24 11.9z" />
        </svg>
        Continuar con Google
      </button>
    </>
  );
}

export default function AuthSplitLayout({ registration = false, children }) {
  return (
    <main className={styles.layout}>
      <div className={styles.formPanel}>
        <div className={styles.shell}>
          <Link href="/" className={styles.back}><AuthIcon name="back" /> Volver al inicio</Link>
          <div className={styles.content}>
            <header className={styles.header}>
              <p className={styles.eyebrow}>{registration ? "Comienza tu cambio" : "Bienvenido de nuevo"}</p>
              <h1>{registration ? "Crea tu cuenta" : "Iniciar sesión"}</h1>
              <p>{registration ? "Da el primer paso hacia tu mejor versión." : "Continúa construyendo tu mejor versión."}</p>
            </header>
            {children}
          </div>
        </div>
      </div>
      <aside className={styles.brand}>
        <div className={styles.brandContent}>
          <p className={`${styles.eyebrow} ${styles.brandCopy}`}>{registration ? "El cambio empieza contigo" : "Tu entrenamiento. Tu evolución."}</p>
          <Image
            className={styles.logo}
            src="/auth/jj-gym.png"
            alt="J&J Gym"
            width={1254}
            height={1254}
            sizes="(max-width: 767px) 144px, (max-width: 1023px) 36vw, 39vw"
            loading="eager"
          />
          <div className={styles.brandCopy}>
            <h2>{registration ? <>Construye tu <strong>mejor versión</strong>.</> : <>Entrena. Supérate. <strong>Evoluciona</strong>.</>}</h2>
            <p>{registration ? "Tu disciplina, tus objetivos, tu progreso." : "Cada entrenamiento te acerca a tu mejor versión."}</p>
            <div className={styles.accent} aria-hidden="true" />
            {registration && (
              <ul className={styles.highlights}>
                {registrationHighlights.map(([icon, label]) => (
                  <li key={icon}><Icon name={icon} />{label}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </aside>
    </main>
  );
}
