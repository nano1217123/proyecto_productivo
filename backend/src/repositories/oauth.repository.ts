import { prisma } from "../lib/prisma.js";
import { generateId } from "../lib/uuid.js";
import type { OAuthProfile } from "../types/oauth.types.js";
import { usuarioTransaction } from "./usuarioTransaction.js";

const UNIQUE_VIOLATION = "P2002";

const CUENTA_OAUTH = {
  idusuario: true,
  correo: true,
  nombres: true,
  apellidos: true,
  tipoUsuario: true,
  emailVerified: true,
  passwordHash: true,
  provider: true,
  providerId: true,
} as const;

export type CuentaOAuth = {
  idusuario: string;
  correo: string;
  nombres: string;
  apellidos: string;
  tipoUsuario: string;
  emailVerified: boolean;
  passwordHash: string | null;
  provider: string;
  providerId: string | null;
};

// Resultado de vincular una identidad externa a una cuenta con sesión.
export type ResultadoVinculo = "vinculada" | "ya_vinculada" | "conflicto";

function esUnica(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === UNIQUE_VIOLATION;
}

export function createOAuthRepository(db: typeof prisma = prisma) {
  return {
    // Cuentas vinculadas a esta identidad (proveedor + sub). Devuelve hasta
    // dos para detectar duplicados anteriores al índice único.
    async findByIdentidad(provider: string, providerId: string): Promise<CuentaOAuth[]> {
      return db.usuario.findMany({ where: { provider, providerId }, select: CUENTA_OAUTH, take: 2 });
    },

    // Busca un usuario por correo.
    async findByEmail(email: string): Promise<CuentaOAuth | null> {
      return db.usuario.findUnique({ where: { correo: email }, select: CUENTA_OAUTH });
    },

    // Crea un usuario nuevo desde el perfil de OAuth (sin contraseña).
    // Devuelve null si el correo o la identidad ya existen (carrera).
    async createFromOAuth(profile: OAuthProfile): Promise<string | null> {
      try {
        const user = await db.usuario.create({
          data: {
            idusuario: generateId(),
            nombres: profile.nombres,
            apellidos: profile.apellidos,
            correo: profile.email,
            passwordHash: null,
            tipoUsuario: "usuario_particular", // registro web vía OAuth
            emailVerified: true, // el proveedor ya verificó el correo
            provider: profile.provider,
            providerId: profile.providerId,
          },
          select: { idusuario: true },
        });
        return user.idusuario;
      } catch (error: unknown) {
        if (esUnica(error)) return null;
        throw error;
      }
    },

    // Vincula la identidad a la cuenta de la sesión. Nunca la mueve desde
    // otra cuenta ni reemplaza otra identidad del mismo proveedor.
    async vincular(usuarioId: string, provider: string, providerId: string): Promise<ResultadoVinculo> {
      try {
        return await usuarioTransaction(usuarioId, async (tx) => {
          const cuenta = await tx.usuario.findUnique({ where: { idusuario: usuarioId }, select: { provider: true, providerId: true } });
          if (!cuenta) return "conflicto";
          if (cuenta.provider === provider && cuenta.providerId === providerId) return "ya_vinculada";
          // La cuenta guarda una sola identidad externa: no se reemplaza.
          if (cuenta.providerId) return "conflicto";
          const ajena = await tx.usuario.findFirst({
            where: { provider, providerId, NOT: { idusuario: usuarioId } },
            select: { idusuario: true },
          });
          if (ajena) return "conflicto";
          await tx.usuario.update({ where: { idusuario: usuarioId }, data: { provider, providerId } });
          return "vinculada";
        }, db);
      } catch (error: unknown) {
        if (esUnica(error)) return "conflicto";
        throw error;
      }
    },
  };
}

export type OAuthRepository = ReturnType<typeof createOAuthRepository>;
export const oauthRepository = createOAuthRepository();
