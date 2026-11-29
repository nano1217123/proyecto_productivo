import { prisma } from "../lib/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../errors/AppError.js";
import { esSedeValida } from "../lib/sedes.js";
import { vincularClienteEnTransaccion } from "./gestion.repository.js";

const metadata = {
  id: true, gymSlug: true, creadoEn: true, venceEn: true,
  revocadoEn: true, canjeadoEn: true,
} as const;

async function administraSede(tx: Prisma.TransactionClient, idusuario: string, gymSlug: string) {
  return tx.usuario.findFirst({
    where: { idusuario, tipoUsuario: "admin", adminSedes: { some: { gymSlug } } },
    select: { idusuario: true },
  });
}

export const invitacionClienteRepository = {
  async crearParaAdmin(datos: {
    creadoPor: string;
    gymSlug: string;
    codigoHash: string;
    venceEn: Date;
  }) {
    return prisma.$transaction(async (tx) => {
      if (!(await administraSede(tx, datos.creadoPor, datos.gymSlug))) return null;

      return tx.invitacionCliente.create({
        data: datos,
        select: { id: true, gymSlug: true, venceEn: true },
      });
    }, { isolationLevel: "Serializable" });
  },

  async listarParaAdmin(adminId: string, gymSlug: string) {
    return prisma.$transaction(async (tx) => {
      if (!(await administraSede(tx, adminId, gymSlug))) return null;
      return tx.invitacionCliente.findMany({
        where: { gymSlug },
        orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
        select: metadata,
      });
    }, { isolationLevel: "RepeatableRead" });
  },

  async revocarParaAdmin(adminId: string, gymSlug: string, id: string, ahora: Date):
    Promise<"sin_permiso" | "no_encontrada" | "no_disponible" | "revocada"> {
    return prisma.$transaction(async (tx) => {
      if (!(await administraSede(tx, adminId, gymSlug))) return "sin_permiso";

      const { count } = await tx.invitacionCliente.updateMany({
        where: { id, gymSlug, revocadoEn: null, canjeadoEn: null, venceEn: { gt: ahora } },
        data: { revocadoEn: ahora },
      });
      if (count) return "revocada";

      const invitacion = await tx.invitacionCliente.findUnique({
        where: { id, gymSlug },
        select: { revocadoEn: true },
      });
      if (!invitacion) return "no_encontrada";
      return invitacion.revocadoEn ? "revocada" : "no_disponible";
    }, { isolationLevel: "ReadCommitted" });
  },

  async buscarVigente(codigoHash: string, ahora: Date) {
    return prisma.invitacionCliente.findUnique({
      where: { codigoHash, venceEn: { gt: ahora }, revocadoEn: null, canjeadoEn: null },
      select: { gymSlug: true, venceEn: true },
    });
  },

  async canjear(usuarioId: string, codigoHash: string) {
    for (let intento = 0; intento < 3; intento++) {
      try {
        return await prisma.$transaction(async (tx) => {
          const cuenta = await tx.usuario.findUnique({
            where: { idusuario: usuarioId },
            select: { emailVerified: true, tipoUsuario: true, miembroSede: { select: { gymSlug: true } } },
          });
          if (!cuenta) throw new AppError(401, "La sesión ya no corresponde a una cuenta activa.");
          if (!cuenta.emailVerified) throw new AppError(403, "Verifica tu correo antes de canjear la invitación.");
          const { tipoUsuario } = cuenta;
          if (tipoUsuario !== "usuario_particular" && tipoUsuario !== "cliente") {
            throw new AppError(403, "Esta cuenta no puede canjear invitaciones de cliente.");
          }

          const invitacion = await tx.invitacionCliente.findUnique({
            where: { codigoHash },
            select: { ...metadata, canjeadoPor: true },
          });
          if (!invitacion || !esSedeValida(invitacion.gymSlug)) {
            throw new AppError(404, "La invitación no está disponible.");
          }
          const { id, gymSlug } = invitacion;
          if (invitacion.canjeadoEn && invitacion.canjeadoPor === usuarioId) {
            return { estado: "ya_canjeada", gymSlug } as const;
          }
          const ahora = new Date();
          if (invitacion.canjeadoEn || invitacion.revocadoEn || invitacion.venceEn <= ahora) {
            throw new AppError(404, "La invitación no está disponible.");
          }

          if (cuenta.miembroSede?.gymSlug === gymSlug) {
            throw new AppError(409, "Ya perteneces a esta sede.");
          }
          if (cuenta.miembroSede) throw new AppError(409, "Ya perteneces a otra sede.");

          const { count } = await tx.invitacionCliente.updateMany({
            where: { id, revocadoEn: null, canjeadoEn: null, venceEn: { gt: ahora } },
            data: { canjeadoEn: ahora, canjeadoPor: usuarioId },
          });
          if (!count) throw new AppError(404, "La invitación no está disponible.");

          await vincularClienteEnTransaccion(tx, {
            usuarioId, gymSlug, rolAnterior: tipoUsuario, actorId: usuarioId, motivo: "canje_invitacion",
          });
          return { estado: "canjeada", gymSlug } as const;
        }, { isolationLevel: "Serializable" });
      } catch (error) {
        if (error instanceof AppError) throw error;
        const codigo = (error as { code?: string } | null)?.code;
        if (codigo !== "P2034" && codigo !== "P2002") {
          // Los errores de Prisma pueden incluir los argumentos de la consulta.
          throw new AppError(500, "No se pudo procesar el canje.");
        }
      }
    }
    throw new AppError(409, "La invitación o tu cuenta cambiaron. Intenta nuevamente.");
  },
};
