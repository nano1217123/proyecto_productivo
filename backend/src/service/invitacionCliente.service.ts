import { createHash, randomBytes } from "node:crypto";
import { AppError } from "../errors/AppError.js";
import { esSedeValida, SEDES } from "../lib/sedes.js";
import type { invitacionClienteRepository } from "../repositories/invitacionCliente.repository.js";

const DURACION_MS = 24 * 60 * 60 * 1000;

function hashCodigo(codigo: string): string {
  return createHash("sha256").update(codigo).digest("hex");
}

function esCodigoValido(codigo: unknown): codigo is string {
  return typeof codigo === "string" && codigo.length === 32 && /^[A-Za-z0-9_-]+$/.test(codigo);
}

function validarSede(gymSlug: string) {
  if (!esSedeValida(gymSlug)) throw new AppError(404, "Sede no encontrada.");
}

export function createInvitacionClienteService(repository: typeof invitacionClienteRepository) {
  return {
    async crear(adminId: string, gymSlug: string) {
      validarSede(gymSlug);

      const codigo = randomBytes(24).toString("base64url");
      const invitacion = await repository.crearParaAdmin({
        creadoPor: adminId,
        gymSlug,
        codigoHash: hashCodigo(codigo),
        venceEn: new Date(Date.now() + DURACION_MS),
      });
      if (!invitacion) throw new AppError(403, "No administras esta sede.");
      return { ...invitacion, codigo };
    },

    async listar(adminId: string, gymSlug: string) {
      validarSede(gymSlug);
      const invitaciones = await repository.listarParaAdmin(adminId, gymSlug);
      if (!invitaciones) throw new AppError(403, "No administras esta sede.");

      const ahora = new Date();
      return invitaciones.map(({ id, gymSlug, creadoEn, venceEn, canjeadoEn, revocadoEn }) => {
        let estado = "disponible";
        if (canjeadoEn) estado = "usada";
        else if (revocadoEn) estado = "revocada";
        else if (venceEn <= ahora) estado = "vencida";
        return { id, gymSlug, creadoEn, venceEn, canjeadoEn, revocadoEn, estado };
      });
    },

    async revocar(adminId: string, gymSlug: string, id: string) {
      validarSede(gymSlug);
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
        throw new AppError(400, "El identificador de la invitación no es válido.");
      }
      const resultado = await repository.revocarParaAdmin(adminId, gymSlug, id, new Date());
      if (resultado === "sin_permiso") throw new AppError(403, "No administras esta sede.");
      if (resultado === "no_encontrada") throw new AppError(404, "Invitación no encontrada.");
      if (resultado === "no_disponible") throw new AppError(409, "La invitación ya no está disponible.");
    },

    async consultar(codigo: unknown) {
      if (!esCodigoValido(codigo)) return null;

      const invitacion = await repository.buscarVigente(hashCodigo(codigo), new Date());
      if (!invitacion) return null;

      const sede = SEDES.find(({ slug }) => slug === invitacion.gymSlug);
      return sede ? { sede, venceEn: invitacion.venceEn } : null;
    },

    async canjear(usuarioId: string, codigo: unknown) {
      if (!esCodigoValido(codigo)) throw new AppError(404, "La invitación no está disponible.");
      return repository.canjear(usuarioId, hashCodigo(codigo));
    },
  };
}
