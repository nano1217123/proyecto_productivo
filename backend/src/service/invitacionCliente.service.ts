import { createHash, randomBytes } from "node:crypto";
import { AppError } from "../errors/AppError.js";
import { esSedeValida, SEDES } from "../lib/sedes.js";
import type { invitacionClienteRepository } from "../repositories/invitacionCliente.repository.js";

const DURACION_MS = 24 * 60 * 60 * 1000;

function hashCodigo(codigo: string): string {
  return createHash("sha256").update(codigo).digest("hex");
}

export function createInvitacionClienteService(repository: typeof invitacionClienteRepository) {
  return {
    async crear(adminId: string, gymSlug: string) {
      if (!esSedeValida(gymSlug)) throw new AppError(404, "Sede no encontrada.");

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

    async consultar(codigo: string) {
      if (!/^[A-Za-z0-9_-]{32}$/.test(codigo)) return null;

      const invitacion = await repository.buscarVigente(hashCodigo(codigo), new Date());
      if (!invitacion) return null;

      const sede = SEDES.find(({ slug }) => slug === invitacion.gymSlug);
      return sede ? { sede, venceEn: invitacion.venceEn } : null;
    },
  };
}
