import type { Request, RequestHandler, Response } from "express";
import { AppError } from "../errors/AppError.js";
import { setAccessCookie } from "../lib/cookies.js";
import { asyncHandler } from "../middleware/error.middleware.js";
import { cuentaService } from "../service/cuenta.service.js";
import {
  parseActualizarCuenta,
  parseCambiarContrasena,
  parseConfirmarCorreo,
  parseSolicitarCorreo,
} from "../validator/cuenta.validator.js";

// requireAuth ya validó la sesión: el id sale siempre de req.userId, nunca
// del cuerpo ni de la URL, así cada cuenta solo ve y modifica sus datos.
function usuario(req: Request): string {
  if (!req.userId) throw new AppError(401, "No autorizado. Falta la sesión.");
  return req.userId;
}

function sesion(req: Request): string {
  if (!req.sessionId) throw new AppError(401, "No autorizado. Falta la sesión.");
  return req.sessionId;
}

// Mismas defensas que PATCH /api/perfil/altura para los cambios.
function exigirEscrituraSegura(req: Request): void {
  if (req.get("Sec-Fetch-Site") === "cross-site") throw new AppError(403, "Solicitud no autorizada.");
  if (!req.is("application/json")) throw new AppError(415, "Envía los datos en formato JSON.");
}

function privado(res: Response): Response {
  return res.set("Cache-Control", "private, no-store");
}

// GET /api/perfil/cuenta
export const getCuenta: RequestHandler = asyncHandler(async (req, res) => {
  privado(res).json({ cuenta: await cuentaService.obtener(usuario(req)) });
});

// PATCH /api/perfil/cuenta: { nombres, apellidos }
export const patchCuenta: RequestHandler = asyncHandler(async (req, res) => {
  exigirEscrituraSegura(req);
  const input = parseActualizarCuenta(req.body);
  privado(res).json({ message: "Datos actualizados.", cuenta: await cuentaService.actualizarNombres(usuario(req), input) });
});

// POST /api/perfil/correo: { correo, contrasenaActual }
export const postSolicitarCorreo: RequestHandler = asyncHandler(async (req, res) => {
  exigirEscrituraSegura(req);
  const input = parseSolicitarCorreo(req.body);
  privado(res).status(202).json(await cuentaService.solicitarCambioCorreo(usuario(req), input));
});

// POST /api/perfil/correo/confirmar: { correo, codigo }
export const postConfirmarCorreo: RequestHandler = asyncHandler(async (req, res) => {
  exigirEscrituraSegura(req);
  const input = parseConfirmarCorreo(req.body);
  const { cuenta, accessToken } = await cuentaService.confirmarCambioCorreo(usuario(req), sesion(req), input);
  // Misma sesión (el refresh token no cambia); el access token lleva el correo nuevo.
  setAccessCookie(res, accessToken);
  privado(res).json({ message: "Correo actualizado. Úsalo la próxima vez que inicies sesión.", cuenta });
});

// PUT /api/perfil/contrasena: { contrasenaActual, contrasenaNueva }
export const putContrasena: RequestHandler = asyncHandler(async (req, res) => {
  exigirEscrituraSegura(req);
  const input = parseCambiarContrasena(req.body);
  await cuentaService.cambiarContrasena(usuario(req), sesion(req), input);
  privado(res).json({ message: "Contraseña actualizada. Se cerraron tus otras sesiones." });
});
