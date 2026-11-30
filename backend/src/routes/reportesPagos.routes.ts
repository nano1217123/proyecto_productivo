// Registro de pagos y vigencias por sede (solo super_admin, solo lectura).
// - GET /api/reportes/pagos/registro?gym=&estado=&desde=&hasta=&pagina=
// - GET /api/reportes/pagos/vigencias
// - GET /api/reportes/pagos/registro.csv | .pdf (mismos filtros, auditadas)
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { AppError } from "../errors/AppError.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/requireRole.middleware.js";
import { auditarArchivoGenerado, auditarReporte } from "../middleware/auditoriaReportes.middleware.js";
import { asyncHandler } from "../middleware/error.middleware.js";
import { esSedeValida } from "../lib/sedes.js";
import { exportarRegistroPagos, listarRegistroPagos, listarVigenciasSedes } from "../service/registroPagos.service.js";

const router = Router();
const fecha = z.iso.date().refine((valor) => !valor.startsWith("0000-"));
const filtros = z.strictObject({
  gym: z.string().refine(esSedeValida).optional(),
  estado: z.enum(["PENDIENTE", "APROBADO", "RECHAZADO", "ANULADO", "ERROR"]).optional(),
  desde: fecha.optional(),
  hasta: fecha.optional(),
  pagina: z.coerce.number().int().min(1).max(10_000).optional(),
}).refine(({ desde, hasta }) => !desde || !hasta || desde <= hasta);

function leerFiltros(query: unknown) {
  const r = filtros.safeParse(query);
  if (!r.success) throw new AppError(400, "Revisa los filtros: sede, estado, fechas en orden y página.");
  const { gym, estado, desde, hasta, pagina } = r.data;
  return { filtros: { gymSlug: gym, estado, desde, hasta }, pagina: pagina ?? 1 };
}

const cuota = rateLimit({ windowMs: 60_000, limit: 10, keyGenerator: (req) => req.userId!,
  standardHeaders: true, legacyHeaders: false, message: { message: "Demasiadas descargas." } });

router.use(requireAuth);

router.get("/registro", requireRole("super_admin"), asyncHandler(async (req, res) => {
  const { filtros: f, pagina } = leerFiltros(req.query);
  res.set("Cache-Control", "private, no-store").json(await listarRegistroPagos(req.userRole, f, pagina));
}));

router.get("/vigencias", requireRole("super_admin"), asyncHandler(async (req, res) => {
  res.set("Cache-Control", "private, no-store").json(await listarVigenciasSedes(req.userRole));
}));

for (const formato of ["csv", "pdf"] as const) {
  router.get(`/registro.${formato}`, auditarReporte("pagos", formato), cuota, requireRole("super_admin"),
    asyncHandler(async (req, res) => {
      const { filtros: f } = leerFiltros(req.query);
      const archivo = await exportarRegistroPagos(req.userRole, formato, f);
      if (!await auditarArchivoGenerado(res, f.gymSlug ? { tipo: "sede", sede: f.gymSlug } : { tipo: "consolidado" })) return;
      res.set("Cache-Control", "private, no-store").set("X-Content-Type-Options", "nosniff")
        .attachment(`pagos-${f.gymSlug ?? "todas-las-sedes"}.${formato}`)
        .type(formato === "csv" ? "text/csv; charset=utf-8" : "application/pdf").send(archivo);
    }));
}

export default router;
