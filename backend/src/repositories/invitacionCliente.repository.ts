import { prisma } from "../lib/prisma.js";

export const invitacionClienteRepository = {
  async crearParaAdmin(datos: {
    creadoPor: string;
    gymSlug: string;
    codigoHash: string;
    venceEn: Date;
  }) {
    return prisma.$transaction(async (tx) => {
      const admin = await tx.usuario.findFirst({
        where: {
          idusuario: datos.creadoPor,
          tipoUsuario: "admin",
          adminSedes: { some: { gymSlug: datos.gymSlug } },
        },
        select: { idusuario: true },
      });
      if (!admin) return null;

      return tx.invitacionCliente.create({
        data: datos,
        select: { id: true, gymSlug: true, venceEn: true },
      });
    }, { isolationLevel: "Serializable" });
  },

  async buscarVigente(codigoHash: string, ahora: Date) {
    return prisma.invitacionCliente.findUnique({
      where: { codigoHash, venceEn: { gt: ahora }, revocadoEn: null, canjeadoEn: null },
      select: { gymSlug: true, venceEn: true },
    });
  },
};
