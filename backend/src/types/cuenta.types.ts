// Datos de la cuenta que ve y edita su titular en «Mi perfil».
// Nunca incluye la contraseña ni su hash: solo si existe una local.
export interface CuentaUsuario {
  nombres: string;
  apellidos: string;
  correo: string;
  // "email" o el proveedor externo vinculado (por ejemplo "google").
  proveedor: string;
  tieneContrasena: boolean;
}

export interface ActualizarCuentaInput {
  nombres: string;
  apellidos: string;
}

export interface SolicitarCorreoInput {
  correo: string;
  contrasenaActual: string;
}

export interface ConfirmarCorreoInput {
  correo: string;
  codigo: string;
}

export interface CambiarContrasenaInput {
  contrasenaActual: string;
  contrasenaNueva: string;
}
