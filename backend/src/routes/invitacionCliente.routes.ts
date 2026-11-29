import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { invitacionClienteController as c } from "../controller/invitacionCliente.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

export const invitacionClienteRouter = Router();

const consultaLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Demasiadas solicitudes. Espera un momento." },
});

const gestionLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.userId ?? ipKeyGenerator(req.ip ?? ""),
  message: { message: "Demasiadas solicitudes. Espera un momento." },
});

const sede = "/sedes/:slug/invitaciones";
invitacionClienteRouter.use([sede, "/invitaciones/consulta", "/invitaciones/canje"], (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// El código viaja en el cuerpo para mantenerlo fuera de las URLs del API.
invitacionClienteRouter.post("/invitaciones/consulta", consultaLimiter, c.consultar);
invitacionClienteRouter.post("/invitaciones/canje", requireAuth, gestionLimiter, c.canjear);
invitacionClienteRouter.post(sede, requireAuth, gestionLimiter, c.crear);
invitacionClienteRouter.get(sede, requireAuth, gestionLimiter, c.listar);
invitacionClienteRouter.delete(`${sede}/:id`, requireAuth, gestionLimiter, c.revocar);
