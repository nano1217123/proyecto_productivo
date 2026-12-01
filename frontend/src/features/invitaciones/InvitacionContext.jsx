"use client";

import { createContext, useContext, useState } from "react";

const InvitacionContext = createContext(null);

export function InvitacionProvider({ children }) {
  // Vive en el layout raíz para sobrevivir la navegación a registro y OTP.
  const [pendiente, setPendiente] = useState(null);
  return (
    <InvitacionContext.Provider value={{ pendiente, setPendiente }}>
      {children}
    </InvitacionContext.Provider>
  );
}

export function useInvitacionPendiente() {
  return useContext(InvitacionContext);
}

// El inicio de sesión con Google sale del sitio y recarga la aplicación, así
// que el contexto en memoria se pierde. El código se conserva en
// sessionStorage (solo esta pestaña) y se consume una vez al volver; el backend
// vuelve a validarlo al consultarlo y al canjearlo.
const CLAVE_OAUTH = "jjgym:oauth:invitacion";
export const esCodigoInvitacion = (codigo) => typeof codigo === "string" && /^[A-Za-z0-9_-]{32}$/.test(codigo);

export function guardarInvitacionOAuth(codigo) {
  try {
    if (esCodigoInvitacion(codigo)) sessionStorage.setItem(CLAVE_OAUTH, codigo);
    else sessionStorage.removeItem(CLAVE_OAUTH);
  } catch { /* sin almacenamiento */ }
}

export function tomarInvitacionOAuth() {
  try {
    const codigo = sessionStorage.getItem(CLAVE_OAUTH);
    sessionStorage.removeItem(CLAVE_OAUTH);
    return esCodigoInvitacion(codigo) ? codigo : null;
  } catch {
    return null;
  }
}
