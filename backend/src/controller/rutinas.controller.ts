import { sesionesEntrenamiento } from "../repositories/sesionEntrenamiento.repository.js";
import { rutinaSesion } from "../service/rutinaSesion.js";
import { z } from "zod";
import { idSesion, leerSesion } from "../validator/sesionEntrenamiento.validator.js";
import type { RequestHandler } from "express";
import { AppError } from "../errors/AppError.js";
import { asyncHandler } from "../middleware/error.middleware.js";
import { rutinasService } from "../service/rutinas.service.js";
import type {
  CreateRutinaInput,
  UpdateRutinaInput,
} from "../types/rutinas.types.js";

// GET /api/rutinas
export const listRutinas: RequestHandler = asyncHandler(async (req, res) => {
  if (!req.userId) {
    throw new AppError(401, "No autorizado.");
  }
  const rutinas = await rutinasService.list(req.userId, req.query.estado === "archivadas");
  return res.status(200).json({ rutinas });
});

// GET /api/rutinas/:id
export const getRutina: RequestHandler = asyncHandler(async (req, res) => {
  if (!req.userId) {
    throw new AppError(401, "No autorizado.");
  }
  const rutina = await rutinasService.getById(leerSesion(idSesion, req.params.id), req.userId);
  return res.status(200).json({ rutina });
});

// POST /api/rutinas
export const createRutina: RequestHandler = asyncHandler(async (req, res) => {
  if (!req.userId) {
    throw new AppError(401, "No autorizado.");
  }
  const result = await rutinasService.create(
    req.userId,
    req.body as CreateRutinaInput
  );
  return res.status(201).json(result);
});

// PUT /api/rutinas/:id
export const updateRutina: RequestHandler = asyncHandler(async (req, res) => {
  if (!req.userId) {
    throw new AppError(401, "No autorizado.");
  }
  const input = req.body as Omit<UpdateRutinaInput, "rutinaId">;
  await rutinasService.update(req.userId, {
    ...input,
    rutinaId: leerSesion(idSesion, req.params.id),
  });
  return res.status(200).json({ message: "Rutina actualizada." });
});

// DELETE /api/rutinas/:id
export const deleteRutina: RequestHandler = asyncHandler(async (req, res) => {
  if (!req.userId) {
    throw new AppError(401, "No autorizado.");
  }
  await rutinasService.delete(leerSesion(idSesion, req.params.id), req.userId);
  return res.status(200).json({ message: "Rutina eliminada." });
});
export const changeArchive: RequestHandler = asyncHandler(async (req, res) => {
  const id = leerSesion(idSesion, req.params.id);
  const { archivada } = leerSesion(z.object({ archivada: z.boolean() }).strict(), req.body);
  await rutinasService.setArchived(id, req.userId!, archivada);
  res.json({ archivada });
});

export const startRoutine: RequestHandler = asyncHandler(async (req, res) => {
  const rutinaId = leerSesion(idSesion, req.params.id);
  const { id, dia: diaSolicitado } = leerSesion(z.object({
    id: idSesion,
    dia: z.number().int().min(1).max(7).optional(),
  }).strict(), req.body);
  const usuarioId = req.userId!;
  const sesion = await sesionesEntrenamiento.iniciar(usuarioId, id, async () => {
    const rutina = await rutinasService.getById(rutinaId, usuarioId);
    const { contenido, dia } = rutinaSesion(rutina, diaSolicitado);
    return { contenido, origen: { id: rutinaId, nombre: rutina.nombre, ...(dia == null ? {} : { dia }) } };
  });
  res.json({ sesion });
});
