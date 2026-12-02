import { http } from "@/src/lib/api/httpClient";

// «Mi perfil»: el backend identifica la cuenta por la cookie de sesión, así
// que ninguna llamada envía ids. Los mensajes de error llegan en español.
export const cuentaApi = {
  obtener: () => http.get("/api/perfil/cuenta", { cache: "no-store" }),
  actualizarNombres: ({ nombres, apellidos }) => http.patch("/api/perfil/cuenta", { nombres, apellidos }),
  solicitarCorreo: ({ correo, contrasenaActual }) => http.post("/api/perfil/correo", { correo, contrasenaActual }),
  confirmarCorreo: ({ correo, codigo }) => http.post("/api/perfil/correo/confirmar", { correo, codigo }),
  cambiarContrasena: ({ contrasenaActual, contrasenaNueva }) =>
    http.put("/api/perfil/contrasena", { contrasenaActual, contrasenaNueva }),
};
