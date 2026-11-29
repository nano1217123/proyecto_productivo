import { AppError } from "../errors/AppError.js";

export function validarDisponibilidad<T extends {
  canjeadoEn: Date | null;
  revocadoEn: Date | null;
  venceEn: Date;
}>(invitacion: T | null, ahora = new Date()): asserts invitacion is T {
  if (!invitacion) throw new AppError(404, "El código de invitación no es válido.");
  if (invitacion.canjeadoEn) throw new AppError(404, "Esta invitación ya fue usada.");
  if (invitacion.revocadoEn) throw new AppError(404, "Esta invitación fue revocada.");
  if (invitacion.venceEn <= ahora) throw new AppError(404, "Esta invitación venció. Solicita una nueva.");
}
