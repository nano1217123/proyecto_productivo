import { AppError } from "../errors/AppError.js";
import { prisma } from "../lib/prisma.js";
import type { CuentaUsuario } from "../types/cuenta.types.js";
import { usuarioTransaction } from "./usuarioTransaction.js";

// Código de Prisma para violación de restricción única (correo repetido).
const UNIQUE_VIOLATION = "P2002";
export const CORREO_EN_USO = "Ese correo ya está registrado.";

const CUENTA_SELECT = {
  nombres: true,
  apellidos: true,
  correo: true,
  provider: true,
  passwordHash: true,
} as const;

// El hash solo se usa para saber si hay contraseña local; nunca sale de aquí.
function aCuenta(fila: { nombres: string; apellidos: string; correo: string; provider: string; passwordHash: string | null }): CuentaUsuario {
  return {
    nombres: fila.nombres,
    apellidos: fila.apellidos,
    correo: fila.correo,
    proveedor: fila.provider,
    tieneContrasena: fila.passwordHash !== null,
  };
}

function esCorreoRepetido(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === UNIQUE_VIOLATION;
}

type Tx = Parameters<Parameters<typeof usuarioTransaction>[1]>[0];

export type AplicarCorreo = { estado: "ok"; cuenta: CuentaUsuario } | { estado: "sesion" } | { estado: "codigo" };
export type CambiarContrasena = "ok" | "sesion" | "cambio_concurrente";

async function sesionActiva(tx: Tx, usuarioId: string, sesionId: string): Promise<boolean> {
  return (await tx.refreshToken.count({
    where: { id: sesionId, usuarioId, revoked: false, expiresAt: { gt: new Date() } },
  })) === 1;
}

// Revoca todas las sesiones del usuario salvo la indicada.
async function revocarOtras(tx: Tx, usuarioId: string, sesionId: string): Promise<void> {
  await tx.refreshToken.updateMany({
    where: { usuarioId, revoked: false, NOT: { id: sesionId } },
    data: { revoked: true },
  });
}

// Datos de la cuenta que su titular consulta y edita en «Mi perfil».
// Todas las operaciones reciben el id de la sesión; ninguna acepta otro.
export function createCuentaRepository(db: typeof prisma = prisma) {
  return {
    async findCuenta(idUsuario: string): Promise<CuentaUsuario | null> {
      const fila = await db.usuario.findUnique({ where: { idusuario: idUsuario }, select: CUENTA_SELECT });
      return fila ? aCuenta(fila) : null;
    },

    // Datos para verificar la contraseña actual (uso interno del servicio).
    async findCredenciales(idUsuario: string) {
      return db.usuario.findUnique({
        where: { idusuario: idUsuario },
        select: { idusuario: true, nombres: true, correo: true, passwordHash: true, bloqueadoHasta: true },
      });
    },

    async correoEnUso(correo: string): Promise<boolean> {
      return (await db.usuario.findUnique({ where: { correo }, select: { idusuario: true } })) !== null;
    },

    async actualizarNombres(idUsuario: string, nombres: string, apellidos: string): Promise<CuentaUsuario> {
      return aCuenta(await db.usuario.update({
        where: { idusuario: idUsuario },
        data: { nombres, apellidos },
        select: CUENTA_SELECT,
      }));
    },

    // Consume el código y aplica el correo nuevo en una sola transacción, con
    // la fila del usuario bloqueada (se serializa con el cambio de contraseña).
    // Solo procede si la sesión que lo pide sigue activa; la conserva y revoca
    // las demás. El vínculo con Google (provider/providerId) no cambia: el
    // acceso con Google se identifica por el sub, no por el correo.
    async aplicarCorreo(idUsuario: string, sesionId: string, codigoId: string, correo: string): Promise<AplicarCorreo> {
      try {
        return await usuarioTransaction(idUsuario, async (tx): Promise<AplicarCorreo> => {
          if (!(await sesionActiva(tx, idUsuario, sesionId))) return { estado: "sesion" };
          const { count } = await tx.verificationCode.updateMany({
            where: { id: codigoId, usuarioId: idUsuario, used: false, expiresAt: { gt: new Date() } },
            data: { used: true },
          });
          if (count === 0) return { estado: "codigo" };
          const fila = await tx.usuario.update({
            where: { idusuario: idUsuario },
            data: { correo, emailVerified: true },
            select: CUENTA_SELECT,
          });
          await revocarOtras(tx, idUsuario, sesionId);
          return { estado: "ok", cuenta: aCuenta(fila) };
        }, db);
      } catch (error: unknown) {
        // Carrera: otra cuenta tomó el correo después de pedir el código.
        if (esCorreoRepetido(error)) throw new AppError(409, CORREO_EN_USO);
        throw error;
      }
    },

    // Guarda el hash nuevo solo si el actual sigue siendo el verificado y la
    // sesión sigue activa. En la misma transacción invalida los cambios de
    // correo pendientes y revoca las demás sesiones.
    async cambiarContrasena(idUsuario: string, sesionId: string, hashVerificado: string, passwordHash: string): Promise<CambiarContrasena> {
      return usuarioTransaction(idUsuario, async (tx): Promise<CambiarContrasena> => {
        if (!(await sesionActiva(tx, idUsuario, sesionId))) return "sesion";
        const { count } = await tx.usuario.updateMany({
          where: { idusuario: idUsuario, passwordHash: hashVerificado },
          data: { passwordHash, intentosFallidos: 0, bloqueadoHasta: null },
        });
        if (count === 0) return "cambio_concurrente";
        await tx.verificationCode.updateMany({ where: { usuarioId: idUsuario, used: false }, data: { used: true } });
        await revocarOtras(tx, idUsuario, sesionId);
        return "ok";
      }, db);
    },
  };
}

export type CuentaRepository = ReturnType<typeof createCuentaRepository>;
export const cuentaRepository = createCuentaRepository();
