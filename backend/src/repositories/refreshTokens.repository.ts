import { prisma } from "../lib/prisma.js";
import { usuarioTransaction } from "./usuarioTransaction.js";

export interface RefreshTokenRow {
  id: string;
  usuarioId: string;
  expiresAt: Date;
  revoked: boolean;
}

export function createRefreshTokensRepository(db: typeof prisma = prisma) {
  return {
    // Crea la sesión y devuelve su id (va en el access token como sid).
    async create(
      usuarioId: string,
      tokenHash: string,
      expiresAt: Date
    ): Promise<string> {
      const fila = await db.refreshToken.create({
        data: { usuarioId, tokenHash, expiresAt },
        select: { id: true },
      });
      return fila.id;
    },

    // true si la sesión existe, es de ese usuario, no está revocada ni vencida.
    async isActive(id: string, usuarioId: string): Promise<boolean> {
      const fila = await db.refreshToken.findUnique({
        where: { id },
        select: { usuarioId: true, revoked: true, expiresAt: true },
      });
      return !!fila && fila.usuarioId === usuarioId && !fila.revoked && fila.expiresAt.getTime() > Date.now();
    },

    async findByHash(tokenHash: string): Promise<RefreshTokenRow | null> {
      return db.refreshToken.findUnique({
        where: { tokenHash },
        select: { id: true, usuarioId: true, expiresAt: true, revoked: true },
      });
    },

    async revoke(id: string): Promise<void> {
      await db.refreshToken.update({ where: { id }, data: { revoked: true } });
    },

    // Se usa ante reutilización de un token ya revocado (posible robo).
    async revokeAllForUser(usuarioId: string): Promise<void> {
      await usuarioTransaction(usuarioId, (tx) => tx.refreshToken.updateMany({
        where: { usuarioId, revoked: false },
        data: { revoked: true },
      }), db);
    },

    // Revoca el token usado y crea el nuevo, de forma atómica. Devuelve el id
    // de la sesión nueva, o null si el token ya no estaba vigente.
    async rotate(
      oldId: string,
      usuarioId: string,
      newHash: string,
      expiresAt: Date
    ): Promise<string | null> {
      return usuarioTransaction(usuarioId, async (tx) => {
        const { count } = await tx.refreshToken.updateMany({
          where: { id: oldId, usuarioId, revoked: false, expiresAt: { gt: new Date() } },
          data: { revoked: true },
        });
        if (count === 0) return null;

        const nueva = await tx.refreshToken.create({
          data: { usuarioId, tokenHash: newHash, expiresAt },
          select: { id: true },
        });
        return nueva.id;
      }, db);
    },
  };
}

export type RefreshTokensRepository = ReturnType<
  typeof createRefreshTokensRepository
>;

export const refreshTokensRepository = createRefreshTokensRepository();