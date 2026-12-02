import type { RequestHandler } from "express";
import { AppError } from "../errors/AppError.js";
import { asyncHandler } from "./error.middleware.js";
import { ACCESS_COOKIE } from "../lib/cookies.js";
import { verifyAccessToken } from "../lib/tokens.js";
import { refreshTokensRepository } from "../repositories/refreshTokens.repository.js";

// Exige un access token JWT válido cuya sesión siga activa.
// El token se lee SOLO de la cookie httpOnly (no de Authorization header)
// para evitar XSS.
// La firma por sí sola no basta: se comprueba en la base que la sesión (sid)
// no esté revocada ni vencida, así cerrar sesión, cambiar el correo o la
// contraseña corta el acceso de las otras sesiones de inmediato y no al
// vencer el token. Un token sin sid (emitido antes de este cambio) se rechaza
// con 401 y el cliente lo renueva con su refresh token.
// Deja el usuario en req.userId, req.userEmail y req.sessionId.
export const requireAuth: RequestHandler = asyncHandler(
  async (req, _res, next) => {
    const token = req.cookies?.[ACCESS_COOKIE];

    if (!token) {
      throw new AppError(401, "No autorizado. Falta la sesión.");
    }

    const payload = verifyAccessToken(token);

    if (!payload || !(await refreshTokensRepository.isActive(payload.sid, payload.sub))) {
      throw new AppError(401, "Sesión inválida o expirada.");
    }

    req.userId = payload.sub;
    req.userEmail = payload.email;
    req.sessionId = payload.sid;
    next();
  }
);
