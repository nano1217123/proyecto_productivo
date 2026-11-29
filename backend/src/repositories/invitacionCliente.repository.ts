import { prisma } from "../lib/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";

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
};
