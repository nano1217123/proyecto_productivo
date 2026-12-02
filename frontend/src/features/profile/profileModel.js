// Lógica de los formularios de «Mi perfil», sin React, para poder probarla.
// El servidor vuelve a validar todo: estas comprobaciones solo evitan viajes
// inútiles y dan mensajes inmediatos.

export const AYUDA_CONTRASENA = "De 8 a 30 caracteres, con al menos una mayúscula y un número.";

const limpiar = (texto) => texto.replace(/\s+/g, " ").trim();

export function nombresCambiados(cuenta, form) {
  return Boolean(cuenta) && (limpiar(form.nombres) !== cuenta.nombres || limpiar(form.apellidos) !== cuenta.apellidos);
}

export function validarNombres({ nombres, apellidos }) {
  const [n, a] = [limpiar(nombres), limpiar(apellidos)];
  if (n.length < 2 || n.length > 60) return "El nombre debe tener entre 2 y 60 caracteres.";
  if (a.length < 2 || a.length > 60) return "Los apellidos deben tener entre 2 y 60 caracteres.";
  return "";
}

export function validarCorreoNuevo(correoNuevo, correoActual) {
  const correo = correoNuevo.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(correo)) return "Escribe un correo válido.";
  if (correo === correoActual) return "Ese ya es el correo de tu cuenta.";
  return "";
}

// Mismas reglas básicas que el backend (lib/passwordPolicy.ts).
export function validarContrasenaNueva({ actual, nueva, confirmacion }) {
  if (nueva.length < 8 || nueva.length > 30) return "La contraseña debe tener entre 8 y 30 caracteres.";
  if (!/[A-Z]/.test(nueva) || !/\d/.test(nueva)) return "La contraseña debe incluir al menos una mayúscula y un número.";
  if (nueva === actual) return "La contraseña nueva debe ser distinta de la actual.";
  if (nueva !== confirmacion) return "Las contraseñas no coinciden.";
  return "";
}

// Mensaje para el usuario a partir del error del cliente HTTP.
export function mensajeError(error, respaldo) {
  if (error?.status === 0) return "No se pudo contactar al servidor. Verifica tu conexión.";
  if (error?.status === 429) return error.message || "Demasiados intentos. Intenta más tarde.";
  return error?.message && !/^Error \d+ en /.test(error.message) ? error.message : respaldo;
}

export function iniciales(nombres = "", apellidos = "") {
  return [nombres, apellidos].map((parte) => parte.trim().slice(0, 1)).join("").toUpperCase() || "?";
}
