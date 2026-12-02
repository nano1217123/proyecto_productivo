import { AppError } from "../errors/AppError.js";
import { sendEmailChangeCode } from "../lib/email.js";
import { comparePassword, hashPassword } from "../lib/hash.js";
import {
  generateOtp,
  hashOtp,
  otpExpiresAt,
  otpParaCorreo,
  verifyOtp,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "../lib/otp.js";
import { validatePassword } from "../lib/passwordPolicy.js";
import { signAccessToken } from "../lib/tokens.js";
import { CORREO_EN_USO, cuentaRepository, type CuentaRepository } from "../repositories/cuenta.repository.js";
import { usuariosAuthRepository, type UsuariosAuthRepository } from "../repositories/usuariosAuth.repository.js";
import { verificationCodesRepository, type VerificationCodesRepository } from "../repositories/verificationCodes.repository.js";
import type {
  ActualizarCuentaInput,
  CambiarContrasenaInput,
  ConfirmarCorreoInput,
  CuentaUsuario,
  SolicitarCorreoInput,
} from "../types/cuenta.types.js";

// Mismos límites que el login: 5 fallos bloquean la cuenta 15 minutos.
const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;
const CODIGO_INVALIDO = "Código inválido o expirado.";
const SESION_INVALIDA = "Sesión inválida o expirada.";
// 403 y no 401: el frontend trata un 401 como sesión caducada.
const CONTRASENA_INCORRECTA = "La contraseña actual no es correcta.";
export const SIN_CONTRASENA_LOCAL =
  "Tu cuenta entra con Google y no tiene contraseña. Crea una desde «¿Olvidaste tu contraseña?» en el inicio de sesión.";

type Credenciales = NonNullable<Awaited<ReturnType<CuentaRepository["findCredenciales"]>>>;

/**
 * Servicio de «Mi perfil». Todas las operaciones reciben el id de la sesión
 * (requireAuth) y solo leen o modifican esa cuenta.
 */
export function createCuentaService(
  cuentas: CuentaRepository = cuentaRepository,
  usuarios: UsuariosAuthRepository = usuariosAuthRepository,
  codes: VerificationCodesRepository = verificationCodesRepository,
  enviarCodigo: typeof sendEmailChangeCode = sendEmailChangeCode,
) {
  async function credenciales(idUsuario: string): Promise<Credenciales> {
    const user = await cuentas.findCredenciales(idUsuario);
    if (!user) throw new AppError(401, "No se encontró el usuario de la sesión.");
    return user;
  }

  // Reautenticación con la contraseña actual. Los fallos suman al mismo
  // contador que el login, así una sesión robada no sirve para adivinarla.
  async function verificarContrasena(user: Credenciales, contrasena: string): Promise<string> {
    if (!user.passwordHash) throw new AppError(409, SIN_CONTRASENA_LOCAL);
    if (user.bloqueadoHasta && user.bloqueadoHasta.getTime() > Date.now()) {
      throw new AppError(429, "Cuenta bloqueada temporalmente por demasiados intentos. Intenta más tarde.");
    }
    if (!(await comparePassword(contrasena, user.passwordHash))) {
      await usuarios.registerFailedLogin(user.idusuario, MAX_FALLOS, BLOQUEO_MS);
      throw new AppError(403, CONTRASENA_INCORRECTA);
    }
    await usuarios.resetFailedLogins(user.idusuario);
    return user.passwordHash;
  }

  return {
    async obtener(idUsuario: string): Promise<CuentaUsuario> {
      const cuenta = await cuentas.findCuenta(idUsuario);
      if (!cuenta) throw new AppError(401, "No se encontró el usuario de la sesión.");
      return cuenta;
    },

    async actualizarNombres(idUsuario: string, input: ActualizarCuentaInput): Promise<CuentaUsuario> {
      await credenciales(idUsuario);
      return cuentas.actualizarNombres(idUsuario, input.nombres, input.apellidos);
    },

    // Paso 1: verifica la contraseña y envía un código al correo nuevo.
    // El correo de la cuenta no cambia hasta confirmar ese código.
    async solicitarCambioCorreo(idUsuario: string, input: SolicitarCorreoInput): Promise<{ message: string; correo: string }> {
      const user = await credenciales(idUsuario);
      if (input.correo === user.correo) throw new AppError(400, "Ese ya es el correo de tu cuenta.");
      await verificarContrasena(user, input.contrasenaActual);
      if (await cuentas.correoEnUso(input.correo)) throw new AppError(409, CORREO_EN_USO);

      const ultimo = await codes.findLatest(idUsuario);
      if (ultimo && (Date.now() - ultimo.creadoEn.getTime()) / 1000 < OTP_RESEND_COOLDOWN_SECONDS) {
        throw new AppError(429, "Espera un minuto antes de pedir otro código.");
      }

      const code = generateOtp();
      await codes.replaceForUser(idUsuario, await hashOtp(otpParaCorreo(code, input.correo)), otpExpiresAt());
      if (!(await enviarCodigo(input.correo, user.nombres, code))) {
        throw new AppError(503, "No pudimos enviar el código al correo nuevo. Intenta de nuevo más tarde.");
      }
      return { message: "Te enviamos un código al correo nuevo. Ingrésalo para confirmar el cambio.", correo: input.correo };
    },

    // Paso 2: con el código correcto aplica el correo. Conserva la sesión
    // actual (sesionId) y revoca las demás; devuelve un access token de la
    // misma sesión con el correo nuevo.
    async confirmarCambioCorreo(idUsuario: string, sesionId: string, input: ConfirmarCorreoInput): Promise<{ cuenta: CuentaUsuario; accessToken: string }> {
      await credenciales(idUsuario);
      const activo = await codes.findActive(idUsuario);
      if (!activo || activo.expiresAt.getTime() < Date.now()) throw new AppError(400, CODIGO_INVALIDO);
      if (activo.intentos >= OTP_MAX_ATTEMPTS) {
        await codes.markUsed(activo.id);
        throw new AppError(429, "Demasiados intentos. Solicita un nuevo código.");
      }
      if (!(await verifyOtp(otpParaCorreo(input.codigo, input.correo), activo.codeHash))) {
        await codes.incrementAttempts(activo.id);
        throw new AppError(400, CODIGO_INVALIDO);
      }

      const resultado = await cuentas.aplicarCorreo(idUsuario, sesionId, activo.id, input.correo);
      if (resultado.estado === "sesion") throw new AppError(401, SESION_INVALIDA);
      if (resultado.estado === "codigo") throw new AppError(400, CODIGO_INVALIDO);
      const { cuenta } = resultado;
      return { cuenta, accessToken: signAccessToken({ sub: idUsuario, email: cuenta.correo, sid: sesionId }) };
    },

    // Conserva la sesión actual y revoca las demás; invalida los cambios de
    // correo pendientes (en la misma transacción que guarda el hash).
    async cambiarContrasena(idUsuario: string, sesionId: string, input: CambiarContrasenaInput): Promise<void> {
      const user = await credenciales(idUsuario);
      const check = validatePassword(input.contrasenaNueva, user.correo, user.nombres);
      if (!check.valid) throw new AppError(400, check.message ?? "La contraseña no cumple los requisitos.");
      const hashActual = await verificarContrasena(user, input.contrasenaActual);
      if (await comparePassword(input.contrasenaNueva, hashActual)) {
        throw new AppError(400, "La contraseña nueva debe ser distinta de la actual.");
      }

      const resultado = await cuentas.cambiarContrasena(idUsuario, sesionId, hashActual, await hashPassword(input.contrasenaNueva));
      if (resultado === "sesion") throw new AppError(401, SESION_INVALIDA);
      if (resultado === "cambio_concurrente") {
        throw new AppError(409, "Tu contraseña cambió mientras tanto. Vuelve a intentarlo con la actual.");
      }
    },
  };
}

export const cuentaService = createCuentaService();
