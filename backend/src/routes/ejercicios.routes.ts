import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/requireRole.middleware.js";
import { 
  actualizarImagenEjercicio, 
  getEjerciciosPorGrupo,
  getCatalogoCompleto, // 👈 Importamos la nueva función
  quitarImagenEjercicio,
} from "../controller/ejercicios.controller.js";

const router = Router();

// 👇 RUTA NUEVA: Catálogo completo (con soporte para ?modo=casa)
router.get("/", getCatalogoCompleto);

// Ruta pública para que el cliente vea los ejercicios con sus imágenes
router.get("/grupo/:grupo", getEjerciciosPorGrupo);

// Asignar la imagen de un ejercicio: admin y super_admin. El catálogo es
// global (ejercicios.imagen_url no pertenece a ninguna sede): el cambio se ve
// en todas las sedes, y el panel lo advierte antes de guardar.
router.patch(
  "/:id/imagen",
  requireAuth,
  requireRole("admin", "super_admin"),
  actualizarImagenEjercicio
);

// Quitar la imagen asignada: mismos permisos que asignarla (admin y
// super_admin). Conserva el archivo remoto y el historial de entrenamientos.
router.delete(
  "/:id/imagen",
  requireAuth,
  requireRole("admin", "super_admin"),
  quitarImagenEjercicio
);

export default router;