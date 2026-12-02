import "@/src/features/landing/landing.css";
import "./legal.css";
import { Brand } from "@/src/features/landing/elements";
import { LandingFooter } from "@/src/features/landing/commercial";
import { ACTUALIZADO, ENLACES_LEGALES, camposPendientes, completarTexto, formatearFecha } from "./content.mjs";

function Parrafo({ texto }) {
  return <p>{completarTexto(texto)}</p>;
}

function Seccion({ seccion }) {
  const { id, titulo, parrafos = [], lista, cierre } = seccion;
  return <section id={id} aria-labelledby={`${id}-titulo`} className="lg-section">
    <h2 id={`${id}-titulo`}>{titulo}</h2>
    {parrafos.map((texto) => <Parrafo key={texto} texto={texto} />)}
    {lista && <ul>{lista.map((item) => <li key={item}>{completarTexto(item)}</li>)}</ul>}
    {cierre && <Parrafo texto={cierre} />}
  </section>;
}

// Página pública de un documento legal (Términos o Política de privacidad).
export default function LegalDocument({ documento }) {
  const pendientes = camposPendientes();
  return <div className="ll lg">
    <a className="ll-skip" href="#contenido">Saltar al contenido</a>
    <header className="ll-header">
      <div className="ll-wrap ll-header-row">
        <Brand />
        <div className="ll-header-actions">
          <a className="ll-login" href="/login">Ingresar</a>
          <a className="ll-button ll-primary" href="/register">Crear cuenta</a>
        </div>
      </div>
    </header>

    <main id="contenido" tabIndex={-1} className="ll-wrap lg-main">
      <nav className="lg-tabs" aria-label="Documentos legales">
        {ENLACES_LEGALES.map(([href, label]) => (
          <a key={href} href={href} aria-current={href === `/${documento.slug}` ? "page" : undefined}>{label}</a>
        ))}
      </nav>

      <header className="lg-intro">
        <p className="ll-kicker">Legal</p>
        <h1>{documento.titulo}</h1>
        <p className="lg-date">Última actualización: <time dateTime={ACTUALIZADO}>{formatearFecha()}</time></p>
        <p>{documento.resumen}</p>
        {pendientes.length > 0 && (
          <p className="lg-pending" role="note">Faltan datos del responsable por completar: {pendientes.join(", ")}.</p>
        )}
      </header>

      <div className="lg-layout">
        <nav className="lg-toc" aria-label="Contenido del documento">
          <p>Contenido</p>
          <ol>{documento.secciones.map(({ id, titulo }) => <li key={id}><a href={`#${id}`}>{titulo.replace(/^\d+\.\s*/, "")}</a></li>)}</ol>
        </nav>
        <article className="lg-body">
          {documento.secciones.map((seccion) => <Seccion key={seccion.id} seccion={seccion} />)}
        </article>
      </div>
    </main>

    <LandingFooter />
  </div>;
}
