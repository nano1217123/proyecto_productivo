import { AppError } from "../errors/AppError.js";
import { validateEmail } from "../lib/emailPolicy.js";
import { validatePassword } from "../lib/passwordPolicy.js";
import { containsSuspiciousPatterns, sanitizeEmail, sanitizeName } from "../lib/sanitize.js";
import { validarNombres } from "./auth.validator.js";
import type {
  ActualizarCuentaInput,
  CambiarContrasenaInput,
  ConfirmarCorreoInput,
  SolicitarCorreoInput,
} from "../types/cuenta.types.js";

// Límite alto para que una contraseña enorme no sature bcrypt (igual que el login).
const CONTRASENA_MAX = 128;

// Exige un objeto con exactamente estos campos de texto. Cualquier campo
// extra (idusuario, tipoUsuario, correo en la edición de nombres…) se rechaza:
// esta sección solo modifica lo que se nombra aquí.
function camposTexto<K extends string>(body: unknown, campos: readonly K[], mensaje: string): Record<K, string> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new AppError(400, mensaje);
  const datos = body as Record<string, unknown>;
  if (Object.keys(datos).some((clave) => !(campos as readonly string[]).includes(clave))) {
    throw new AppError(400, "La solicitud incluye campos que no se pueden modificar.");
  }
  for (const campo of campos) {
    if (typeof datos[campo] !== "string" || !(datos[campo] as string)) throw new AppError(400, mensaje);
  }
  return datos as Record<K, string>;
}

function contrasenaActual(valor: string): string {
  if (valor.length > CONTRASENA_MAX) throw new AppError(403, "La contraseña actual no es correcta.");
  return valor;
}

function correoValido(valor: string): string {
  if (containsSuspiciousPatterns(valor)) throw new AppError(400, "La solicitud contiene caracteres no permitidos.");
  const correo = sanitizeEmail(valor);
  const check = validateEmail(correo);
  if (!check.valid) throw new AppError(400, check.message ?? "El correo no es válido.");
  return correo;
}

// PATCH /api/perfil/cuenta: { nombres, apellidos }.
export function parseActualizarCuenta(body: unknown): ActualizarCuentaInput {
  const { nombres, apellidos } = camposTexto(body, ["nombres", "apellidos"] as const,
    "Indica tus nombres y apellidos.");
  if (containsSuspiciousPatterns(nombres) || containsSuspiciousPatterns(apellidos)) {
    throw new AppError(400, "La solicitud contiene caracteres no permitidos.");
  }
  const limpios = { nombres: sanitizeName(nombres), apellidos: sanitizeName(apellidos) };
  validarNombres(limpios.nombres, limpios.apellidos);
  return limpios;
}

// POST /api/perfil/correo: { correo, contrasenaActual }.
export function parseSolicitarCorreo(body: unknown): SolicitarCorreoInput {
  const datos = camposTexto(body, ["correo", "contrasenaActual"] as const,
    "Indica el correo nuevo y tu contraseña actual.");
  return { correo: correoValido(datos.correo), contrasenaActual: contrasenaActual(datos.contrasenaActual) };
}

// POST /api/perfil/correo/confirmar: { correo, codigo }.
export function parseConfirmarCorreo(body: unknown): ConfirmarCorreoInput {
  const datos = camposTexto(body, ["correo", "codigo"] as const, "Indica el correo nuevo y el código.");
  const codigo = datos.codigo.trim();
  if (!/^\d{6}$/.test(codigo)) throw new AppError(400, "El código debe tener 6 dígitos.");
  return { correo: correoValido(datos.correo), codigo };
}

// PUT /api/perfil/contrasena: { contrasenaActual, contrasenaNueva }.
// La política completa (que no coincida con el correo ni el nombre) se
// aplica en el servicio, que conoce los datos de la cuenta.
export function parseCambiarContrasena(body: unknown): CambiarContrasenaInput {
  const datos = camposTexto(body, ["contrasenaActual", "contrasenaNueva"] as const,
    "Indica tu contraseña actual y la nueva.");
  const check = validatePassword(datos.contrasenaNueva);
  if (!check.valid) throw new AppError(400, check.message ?? "La contraseña no cumple los requisitos.");
  return { contrasenaActual: contrasenaActual(datos.contrasenaActual), contrasenaNueva: datos.contrasenaNueva };
}
