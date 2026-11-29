import assert from "node:assert/strict";
import { mock, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

globalThis.React = React;
const acceso = await import("./reportAccess.js");
const { accesoReportes } = acceso.default ?? acceso;
const acciones = await import("./ReportActions.jsx");
const { BotonesDescarga, EstadoDescarga, FechasReporte } = acciones.default ?? acciones;

let perfil;
let cargandoSesion = false;
mock.module(new URL("../auth/context/AuthContext.jsx", import.meta.url).href, {
  namedExports: { useAuth: () => ({ profile: perfil, loading: cargandoSesion }) },
});
mock.module(new URL("../sedes/hooks/useSedes.js", import.meta.url).href, {
  namedExports: { useSedes: () => ({
    sedes: [{ slug: "propia" }, { slug: "otra" }, { slug: "ajena" }],
    nombreSede: slug => slug,
  }) },
});
const centro = await import("./CentroReportes.jsx");
const CentroReportes = centro.default.default ?? centro.default;

test("limita los reportes y las sedes del Centro según el perfil", () => {
  const catalogo = [{ slug: "propia" }, { slug: "ajena" }];
  for (const tipo_usuario of ["cliente", "usuario_particular"]) {
    assert.deepEqual(accesoReportes({ tipo_usuario, sedes_administradas: ["ajena"] }, catalogo),
      { personales: true, resenas: false, consolidado: false, pagoSedes: false, sedes: [] });
  }
  assert.deepEqual(accesoReportes({ tipo_usuario: "admin", sedes_administradas: ["propia"] }, catalogo),
    { personales: true, resenas: true, consolidado: false, pagoSedes: false, sedes: ["propia"] });
  assert.deepEqual(accesoReportes({ tipo_usuario: "super_admin" }, catalogo),
    { personales: true, resenas: true, consolidado: true, pagoSedes: true, sedes: ["propia", "ajena"] });
  assert.equal(accesoReportes(null, catalogo).personales, false);
});

test("expone acciones con nombre, foco visible y carga sin botones activos", () => {
  const render = props => renderToStaticMarkup(React.createElement(BotonesDescarga, props));
  const listo = render({});
  for (const formato of ["CSV", "PDF"]) assert.match(listo, new RegExp("Descargar " + formato));
  assert.match(listo, /focus-visible:outline/);
  assert.match(listo, /motion-safe:transition/);
  assert.match(listo, /enabled:cursor-pointer/);
  assert.doesNotMatch(listo, / disabled=""/);
  const cargando = render({ cargando: true });
  assert.equal((cargando.match(/ disabled=""/g) ?? []).length, 2);
  assert.match(cargando, /Preparando PDF/);
});

test("conserva el acceso personal y el enlace a Progreso para clientes y particulares", () => {
  for (const tipo_usuario of ["cliente", "usuario_particular"]) {
    perfil = { tipo_usuario };
    const vista = renderToStaticMarkup(React.createElement(CentroReportes, { gym: "ajena" }));
    assert.match(vista, /Tipo de reporte personal/);
    assert.match(vista, /Ejercicios realizados/);
    assert.match(vista, /href="\/dashboard\/entrenamientos\/progreso#vista-previa-progreso"/);
    assert.match(vista, /Categoría de reporte/);
    assert.doesNotMatch(vista, /aria-label="Reseñas"|aria-label="Membresías"|Sede del reporte/);
    assert.equal((vista.match(/type="radio"/g) ?? []).length, 3);
    assert.match(vista, /type="radio"[^>]*checked=""[^>]*value="progreso"/);
  }
});

test("el acceso desde Reseñas abre el reporte con una sede permitida y respeta el rol", () => {
  perfil = { tipo_usuario: "admin", sedes_administradas: ["propia", "otra"] };
  const render = gym => renderToStaticMarkup(React.createElement(CentroReportes, { gym }));
  assert.match(render(), /aria-label="Mis reportes" aria-pressed="true"/);
  const desdeResenas = render("otra");
  assert.match(desdeResenas, /aria-label="Reseñas" aria-pressed="true"/);
  assert.match(desdeResenas, /value="otra" selected/);
  assert.doesNotMatch(desdeResenas, /value="ajena"|Consolidado/);
  assert.match(render("ajena"), /value="propia" selected/);
  perfil = { tipo_usuario: "super_admin" };
  assert.match(render("ajena"), /value="ajena" selected/);
  assert.match(render("ajena"), /Consolidado/);
});

test("distingue comprobación de sesión, ausencia de permiso y estados de descarga", () => {
  perfil = null;
  cargandoSesion = true;
  assert.match(renderToStaticMarkup(React.createElement(CentroReportes)), /role="status">Cargando permisos/);
  cargandoSesion = false;
  const anonimo = renderToStaticMarkup(React.createElement(CentroReportes));
  assert.match(anonimo, /Necesitas una sesión habilitada/);
  assert.doesNotMatch(anonimo, /Descargar CSV/);
  const estado = resultado => renderToStaticMarkup(React.createElement(EstadoDescarga, { resultado }));
  assert.match(estado({ estado: "cargando" }), /role="status"[^>]*>Preparando el archivo/);
  assert.match(estado({ estado: "error", mensaje: "Error de red" }), /role="alert"[^>]*>Error de red/);
  assert.match(estado({ estado: "exito", mensaje: "Descarga iniciada" }), /role="status"[^>]*>Descarga iniciada/);
});

test("las fechas son opcionales, tienen etiquetas y acotan el rango en ambos sentidos", () => {
  const vista = renderToStaticMarkup(React.createElement(FechasReporte, {
    desde: "2026-01-01", hasta: "2026-01-31", setDesde() {}, setHasta() {},
  }));
  assert.match(vista, /<input(?=[^>]*name="desde")(?=[^>]*max="2026-01-31")/);
  assert.match(vista, /<input(?=[^>]*name="hasta")(?=[^>]*min="2026-01-01")/);
  assert.match(vista, /Fechas opcionales/);
  assert.doesNotMatch(vista, / required/);
});

const bloque = await import("./PagoWompiSede.jsx");
const PagoWompiSede = bloque.default.default ?? bloque.default;
const pestana = await import("../reviews/components/ReviewsReportTab.jsx");
const ReviewsReportTab = pestana.default.default ?? pestana.default;
const opcion = (gym_slug, suscripcion, extra = {}) => ({
  plan: "suscripcion_sede", periodo: "mensual", gym_slug, precio_usd_centavos: 15000, tasa_usd_cop: "4000",
  monto_en_centavos: 60000000, moneda: "COP", disponible: true, motivo_no_disponible: null, ambiente: "test", suscripcion, ...extra,
});
const opcionesSede = [
  opcion("laureles", { gym_slug: "laureles", estado: "activa", vigente_hasta: "2026-12-15T17:00:00.000Z" }),
  opcion("poblado", { gym_slug: "poblado", estado: "sin_suscripcion", vigente_hasta: null }),
  opcion("belen", { gym_slug: "belen", estado: "sin_suscripcion", vigente_hasta: null },
    { disponible: false, monto_en_centavos: null, motivo_no_disponible: "La tasa de cambio no es válida." }),
];
const renderBloque = props => renderToStaticMarkup(React.createElement(PagoWompiSede, { opcionesIniciales: opcionesSede, ...props }));
const botonPagar = /<button type="button"[^>]*>Pagar con Wompi<\/button>/;

test("la simulación ya no aparece: ni categoría ni botón en el Centro", () => {
  perfil = { tipo_usuario: "super_admin" };
  for (const gym of [undefined, "ajena"]) {
    const vista = renderToStaticMarkup(React.createElement(CentroReportes, { gym }));
    assert.match(vista, /aria-label="Membresías"/);
    assert.doesNotMatch(vista, /Simulación|Simular pago/);
  }
});

test("?categoria=membresias abre Membresías con el pago de la sede solo para super_admin", () => {
  perfil = { tipo_usuario: "super_admin" };
  const vista = renderToStaticMarkup(React.createElement(CentroReportes, { gym: "otra", categoria: "membresias" }));
  assert.match(vista, /aria-label="Membresías" aria-pressed="true"/);
  assert.match(vista, /value="otra" selected/);
  assert.match(vista, /<h3[^>]*>Pago de la sede<\/h3>/);
  perfil = { tipo_usuario: "admin", sedes_administradas: ["propia"] };
  const admin = renderToStaticMarkup(React.createElement(CentroReportes, { categoria: "membresias" }));
  assert.match(admin, /aria-label="Membresías" aria-pressed="true"/);
  assert.doesNotMatch(admin, /Pago de la sede|Pagar con Wompi/);
  perfil = { tipo_usuario: "cliente" };
  assert.match(renderToStaticMarkup(React.createElement(CentroReportes, { categoria: "membresias" })), /Tipo de reporte personal/);
});

test("el bloque muestra la sede, su vigencia, 150 USD/mes y el importe COP del backend", () => {
  const vista = renderBloque({ sede: { id: "laureles", nombre: "Power Laureles" }, consolidado: false });
  assert.match(vista, /<dt>Sede<\/dt><dd>Power Laureles<\/dd>/);
  assert.match(vista, /<dt>Estado<\/dt><dd><span[^>]*>Activa<\/span>/);
  assert.match(vista, /<dt>Vencimiento actual<\/dt><dd>Vence el 15 de diciembre de 2026/);
  assert.match(vista, /<dt>Plan<\/dt><dd>150 USD\/mes<\/dd>/);
  assert.match(vista, /<dt>Importe a pagar<\/dt><dd>\$\s600\.000 COP<small[^>]*>Tasa de prueba: 1 USD = 4\.000 COP/);
  assert.match(vista, botonPagar);
  assert.doesNotMatch(vista, /<button[^>]* disabled=""/);
  assert.doesNotMatch(vista, /Simular/);
  assert.match(renderBloque({ sede: { id: "poblado", nombre: "El Poblado" }, consolidado: false }), /Sin pagos aprobados/);
});

test("Consolidado, una sede sin importe o una sede desconocida deshabilitan Pagar con Wompi", () => {
  const consolidado = renderBloque({ sede: { id: "laureles" }, consolidado: true });
  assert.match(consolidado, /Elige «Gimnasio específico» y una sede para pagar su suscripción/);
  assert.match(consolidado, /<button[^>]* disabled=""[^>]*>Pagar con Wompi/);
  assert.doesNotMatch(consolidado, /600\.000|Power Laureles/);
  const sinTasa = renderBloque({ sede: { id: "belen", nombre: "Belén" }, consolidado: false });
  assert.match(sinTasa, /No disponible[\s\S]*La tasa de cambio no es válida[\s\S]* disabled=""/);
  assert.match(renderBloque({ sede: { id: "otra" }, consolidado: false }), /no admite pagos de suscripción[\s\S]* disabled=""/);
  assert.match(renderToStaticMarkup(React.createElement(PagoWompiSede, { sede: { id: "laureles" }, consolidado: false })),
    /Cargando el importe[\s\S]* disabled=""[^>]*>Pagar con Wompi/);
});

test("en Membresías el pago queda debajo de las descargas, dentro del mismo panel", () => {
  const vista = renderToStaticMarkup(React.createElement(ReviewsReportTab, {
    sede: { id: "laureles", nombre: "Power Laureles" }, esSuperAdmin: true, membresias: true, setAlcance() {},
  }, React.createElement(PagoWompiSede, { opcionesIniciales: opcionesSede, sede: { id: "laureles", nombre: "Power Laureles" }, consolidado: false })));
  const pdf = vista.indexOf("Descargar PDF");
  assert.ok(pdf > 0 && vista.indexOf("Pagar con Wompi") > pdf);
  assert.equal((vista.match(/<\/section>/g) ?? []).length, 2);
  assert.ok(vista.endsWith("</section></section>"));
});

const { estadoUltimoPago, mensajeConsulta, iniciarConsulta, consultaRespondida, consultaFallida, UltimoPago } =
  bloque.default?.mensajeConsulta ? bloque.default : bloque;
const ultimoPendiente = { referencia: "jjgym-ref-1", estado: "PENDIENTE", creado_en: "2026-11-29T19:41:03.000Z", transaccion_registrada: false };

test("Membresías muestra el último pago de la sede y permite consultarlo sin pagar de nuevo", () => {
  const conUltimo = [opcion("laureles", opcionesSede[0].suscripcion, { ultimo_pago: ultimoPendiente })];
  const vista = renderToStaticMarkup(React.createElement(PagoWompiSede, { opcionesIniciales: conUltimo, sede: { id: "laureles", nombre: "Power Laureles" }, consolidado: false }));
  assert.match(vista, /Último pago de la sede/);
  assert.match(vista, />Sin confirmar</);
  assert.match(vista, /jjgym-ref-1/);
  assert.match(vista, /<button type="button"[^>]*>Consultar último pago<\/button>/);
  assert.doesNotMatch(vista, /<button[^>]* disabled=""[^>]*>Consultar último pago/);
  assert.match(vista, /Consúltalo antes de iniciar otro pago/);
  assert.ok(vista.indexOf("Último pago de la sede") > vista.indexOf("Importe a pagar"));
  const consolidado = renderToStaticMarkup(React.createElement(PagoWompiSede, { opcionesIniciales: conUltimo, sede: { id: "laureles" }, consolidado: true }));
  assert.doesNotMatch(consolidado, /Último pago de la sede/);
  const sinUltimo = renderBloque({ sede: { id: "laureles", nombre: "Power Laureles" }, consolidado: false });
  assert.doesNotMatch(sinUltimo, /Último pago de la sede|Consultar último pago/);
});

test("estado y mensajes del último pago según la consulta a Wompi", () => {
  assert.equal(estadoUltimoPago(ultimoPendiente).etiqueta, "Sin confirmar");
  assert.equal(estadoUltimoPago({ ...ultimoPendiente, transaccion_registrada: true }).etiqueta, "En proceso en Wompi");
  assert.deepEqual(["APROBADO", "RECHAZADO", "ERROR", "ANULADO"].map((estado) => estadoUltimoPago({ ...ultimoPendiente, estado }).etiqueta),
    ["Aprobado", "Rechazado", "Con error", "Anulado"]);
  const pago = (extra) => ({ estado: "PENDIENTE", transaccion_registrada: false, suscripcion: { vigente_hasta: "2027-01-29T18:49:30.939Z" }, ...extra });
  const m = (r) => mensajeConsulta(r, "Power Laureles");
  assert.match(m({ pago: pago({ estado: "APROBADO" }), conciliacion: "aplicado" }).texto, /^Pago aprobado: Power Laureles está vigente hasta el 29 de enero de 2027 a las 1:49\sp\.\sm\.$/);
  assert.equal(m({ pago: pago({ estado: "APROBADO" }), conciliacion: "aplicado" }).tono, "exito");
  assert.match(m({ pago: pago({ estado: "RECHAZADO", transaccion_registrada: true }), conciliacion: "aplicado" }).texto, /rechazado\. La vigencia no cambió/);
  // Consulta correcta, pero Wompi aún no devuelve transacción (cerrado o retrasado: no se distingue).
  for (const puede_reintentar of [true, false]) {
    assert.equal(m({ pago: pago(), conciliacion: "sin_cambios", puede_reintentar }).texto,
      "Wompi aún no registra una transacción para este intento. Si completaste el pago, consulta de nuevo antes de pagar otra vez.");
  }
  assert.match(m({ pago: pago({ transaccion_registrada: true }), conciliacion: "sin_cambios", puede_reintentar: false }).texto, /todavía no confirma/);
  assert.match(m({ pago: pago(), conciliacion: "en_espera" }).texto, /hace unos segundos/);
});

test("una consulta fallida muestra el error aparte y conserva el estado anterior; la transacción posterior lo actualiza", () => {
  const ref = ultimoPendiente.referencia;
  const pago = (extra) => ({ referencia: ref, estado: "PENDIENTE", transaccion_registrada: false, suscripcion: { vigente_hasta: "2027-01-29T18:49:30.939Z" }, ...extra });
  const render = (consulta, ultimo = ultimoPendiente) =>
    renderToStaticMarkup(React.createElement(UltimoPago, { ultimo, consulta, bloqueado: false, onConsultar() {} }));

  // 1. Consulta correcta sin transacción todavía.
  let consulta = iniciarConsulta(null, ref);
  assert.deepEqual([consulta.cargando, consulta.aviso, consulta.error], [true, null, null]);
  consulta = consultaRespondida(ref, { pago: pago(), conciliacion: "sin_cambios", puede_reintentar: true }, "Power Laureles");
  const sinTransaccion = render(consulta);
  assert.match(sinTransaccion, /role="status"[^>]*>Wompi aún no registra una transacción para este intento\. Si completaste el pago, consulta de nuevo antes de pagar otra vez\.</);
  assert.doesNotMatch(sinTransaccion, /role="alert"/);

  // 2. La siguiente consulta falla: error aparte, se conserva el aviso anterior.
  const previa = consulta;
  consulta = iniciarConsulta(consulta, ref);
  assert.equal(consulta.aviso, previa.aviso, "mientras consulta se mantiene el último aviso");
  assert.match(render(consulta), /Consultando\.\.\.<\/button>[\s\S]*Wompi aún no registra/);
  consulta = consultaFallida(consulta, ref, new Error("No se pudo consultar el pago con Wompi. Inténtalo más tarde."));
  assert.deepEqual([consulta.cargando, consulta.aviso], [false, previa.aviso]);
  const conError = render(consulta);
  assert.match(conError, /role="status"[^>]*>Wompi aún no registra una transacción/);
  assert.match(conError, /role="alert"[^>]*>No se pudo consultar el pago con Wompi\. Inténtalo más tarde\.</);
  assert.match(conError, />Sin confirmar</, "el estado guardado del último pago no cambia");
  assert.equal(consultaFallida(null, ref, {}).error, "No se pudo consultar el pago con Wompi. Intenta de nuevo.");

  // 3. Una consulta posterior encuentra la transacción aprobada: aviso nuevo y sin error.
  consulta = iniciarConsulta(consulta, ref);
  assert.equal(consulta.error, null, "al reintentar se limpia el error");
  consulta = consultaRespondida(ref, { pago: pago({ estado: "APROBADO", transaccion_registrada: true, suscripcion: { vigente_hasta: "2027-02-28T18:49:30.939Z" } }), conciliacion: "aplicado" }, "Power Laureles");
  const aprobado = render(consulta, { ...ultimoPendiente, estado: "APROBADO", transaccion_registrada: true });
  assert.match(aprobado, /role="status"[^>]*>Pago aprobado: Power Laureles está vigente hasta el 28 de febrero de 2027/);
  assert.doesNotMatch(aprobado, /role="alert"|Wompi aún no registra/);
  assert.match(aprobado, />Aprobado</);

  // Otro intento: no hereda el aviso del anterior.
  assert.equal(iniciarConsulta(consulta, "jjgym-otro").aviso, null);
});

test("antes de abrir Wompi se avisa «Pago de prueba · Sin cobro real», también si la sede no es la designada", () => {
  const vista = renderBloque({ sede: { id: "laureles", nombre: "Power Laureles" }, consolidado: false });
  assert.match(vista, /<p class="reports-test-payment m-0" id="([^"]+)-prueba"><strong>Pago de prueba · Sin cobro real<\/strong>/);
  const id = vista.match(/id="([^"]+-prueba)"/)[1];
  assert.ok(vista.indexOf("Pago de prueba · Sin cobro real") < vista.indexOf(">Pagar con Wompi<"), "el aviso va antes del botón");
  assert.match(vista, new RegExp(`<button(?=[^>]*aria-describedby="${id}")[^>]*>Pagar con Wompi`));
  assert.doesNotMatch(renderBloque({ sede: { id: "laureles" }, consolidado: true }), /Pago de prueba/);
  const noDesignada = [opcion("poblado", opcionesSede[1].suscripcion,
    { disponible: false, motivo_no_disponible: "Los pagos de prueba solo están habilitados para la sede de demostración (Fit Lab Belén)." })];
  const ajena = renderToStaticMarkup(React.createElement(PagoWompiSede, { opcionesIniciales: noDesignada, sede: { id: "poblado", nombre: "El Poblado" }, consolidado: false }));
  assert.match(ajena, /role="alert">Los pagos de prueba solo están habilitados para la sede de demostración \(Fit Lab Belén\)\./);
  assert.match(ajena, /<button[^>]* disabled=""[^>]*>Pagar con Wompi/);
  const produccion = [opcion("laureles", opcionesSede[0].suscripcion, { ambiente: "prod" })];
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(PagoWompiSede, { opcionesIniciales: produccion, sede: { id: "laureles" }, consolidado: false })), /Pago de prueba/);
});
