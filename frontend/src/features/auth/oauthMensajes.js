// Mensajes para el resultado que el backend deja en ?oauth=<motivo> al
// volver de Google (inicio de sesión, invitaciones y «Mi perfil»).
export const MENSAJES_OAUTH = {
  cancelled: "Cancelaste el acceso con Google. Puedes intentarlo de nuevo.",
  invalid: "El acceso con Google expiró o no es válido. Inténtalo de nuevo.",
  error: "No se pudo completar el acceso con Google. Inténtalo de nuevo.",
  vincular: "Ya existe una cuenta con ese correo. Inicia sesión con tu contraseña y vincula Google desde «Mi perfil».",
  conflicto: "Esa cuenta de Google ya está vinculada a otra cuenta de J&J GYM o choca con la tuya. No se hizo ningún cambio.",
  sesion: "Inicia sesión para vincular tu cuenta de Google.",
};

export function mensajeOAuth(motivo) {
  return MENSAJES_OAUTH[motivo] ?? MENSAJES_OAUTH.error;
}
