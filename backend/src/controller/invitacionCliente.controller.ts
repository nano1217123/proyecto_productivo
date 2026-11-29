import { env } from "../config/env.js";
import { AppError } from "../errors/AppError.js";
import { asyncHandler } from "../middleware/error.middleware.js";
import { invitacionClienteRepository } from "../repositories/invitacionCliente.repository.js";
import { createInvitacionClienteService } from "../service/invitacionCliente.service.js";

const service = createInvitacionClienteService(invitacionClienteRepository);

export const invitacionClienteController = {
  crear: asyncHandler(async (req, res) => {
    const enlace = new URL("/invitaciones", env.frontendUrl);
    const invitacion = await service.crear(req.userId!, req.params.slug);
    enlace.hash = new URLSearchParams({ codigo: invitacion.codigo }).toString();
    res.status(201).json({ invitacion: { ...invitacion, enlace: enlace.href } });
  }),

  listar: asyncHandler(async (req, res) => {
    const invitaciones = await service.listar(req.userId!, req.params.slug);
    res.json({ invitaciones });
  }),

  revocar: asyncHandler(async (req, res) => {
    await service.revocar(req.userId!, req.params.slug, req.params.id);
    res.status(204).end();
  }),

  consultar: asyncHandler(async (req, res) => {
    const invitacion = await service.consultar(req.body?.codigo);
    if (!invitacion) throw new AppError(404, "La invitación no está disponible.");
    res.json({ invitacion });
  }),

  canjear: asyncHandler(async (req, res) => {
    if (!req.is("application/json")) throw new AppError(415, "Envía el código en formato JSON.");
    const canje = await service.canjear(req.userId!, req.body?.codigo);
    res.json({ canje });
  }),
};
