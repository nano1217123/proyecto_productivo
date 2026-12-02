import type { TipoUsuario } from "./usuario.types.js";

// Añade a Request de Express los datos que dejan los middleware de
// autenticación, para poder usarlos con tipado correcto.
declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userEmail?: string;
      // Sesión (refresh_tokens.id) a la que pertenece el access token.
      sessionId?: string;
      userRole?: TipoUsuario;
    }
  }
}

export {};