export function accesoReportes(perfil, catalogo = []) {
  const rol = perfil?.tipo_usuario;
  const consolidado = rol === "super_admin";
  const resenas = consolidado || rol === "admin";
  return {
    personales: resenas || rol === "cliente" || rol === "usuario_particular",
    resenas,
    consolidado,
    // «Pago de la sede» con Wompi en Membresías: solo super_admin (el backend
    // lo limita al plan de sede y a sedes del catálogo).
    pagoSedes: consolidado,
    sedes: consolidado ? catalogo.map(sede => sede.slug)
      : resenas ? perfil.sedes_administradas ?? [] : [],
  };
}
