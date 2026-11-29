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
