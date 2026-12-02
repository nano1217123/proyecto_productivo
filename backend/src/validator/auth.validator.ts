import type { RequestHandler } from "express";
import { AppError } from "../errors/AppError.js";
import { sanitizeString, sanitizeEmail, sanitizeName, containsSuspiciousPatterns } from "../lib/sanitize.js";
import { validatePassword } from "../lib/passwordPolicy.js";
import { validateEmail } from "../lib/emailPolicy.js";
import type {
  RegisterInput,
  VerifyEmailInput,
  ResendCodeInput,
  LoginInput
} from "../types/auth.types.js";
import type {
  ForgotPasswordInput,
  ResetPasswordInput,
  // ... los que ya estaban
} from "../types/auth.types.js";
const LIMITES = {
  nombreMax: 60,
  emailMax: 254,
  passwordMin: 8,
  passwordMax: 30,
} as const;

// Comprueba nombres y apellidos ya sanitizados (registro y «Mi perfil»).
export function validarNombres(nombres: string, apellidos: string): void {
  if (!nombres || !apellidos) {
    throw new AppError(
      400,
      "Nombres y apellidos no pueden estar vacíos ni contener solo caracteres no permitidos."
    );
  }
  if (nombres.length < 2 || nombres.length > LIMITES.nombreMax) {
    throw new AppError(400, "El nombre debe tener entre 2 y 60 caracteres.");
  }
  if (apellidos.length < 2 || apellidos.length > LIMITES.nombreMax) {
    throw new AppError(400, "Los apellidos deben tener entre 2 y 60 caracteres.");
  }
}

// ============================================================
// REGISTRO PÚBLICO
// Valida y limpia el body para POST /api/auth/register.
// ============================================================

const MENSAJE_REGISTRO_REQUERIDOS =
  "Faltan campos requeridos: nombres, apellidos, email, password.";

/**
 * Valida y limpia el cuerpo del registro público.
 * Devuelve RegisterInput ya normalizado o lanza AppError(400).
 *
 * Orden de validaciones:
 *   1. Estructura del body.
 *   2. Campos presentes y tipo string.
 *   3. Sanitización (XSS, control chars, espacios).
 *   4. Detección de patrones sospechosos (SQL injection, etc.).
 *   5. Longitud de nombres.
 *   6. Validación de email (formato, dominios desechables).
 *   7. Validación de contraseña (longitud, complejidad, lista negra).
 */
export function parseRegisterBody(body: unknown): RegisterInput {
  // 1. Estructura.
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, MENSAJE_REGISTRO_REQUERIDOS);
  }

  const { nombres, apellidos, email, password } = body as Record<string, unknown>;

  // 2. Campos presentes.
  if (!nombres || !apellidos || !email || !password) {
    throw new AppError(400, MENSAJE_REGISTRO_REQUERIDOS);
  }

  // 3. Tipos.
  if (
    typeof nombres !== "string" ||
    typeof apellidos !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string"
  ) {
    throw new AppError(
      400,
      "Los campos nombres, apellidos, email y password deben ser cadenas de texto."
    );
  }

  // 4. Detección temprana de patrones sospechosos.
  //    (No sustituye la sanitización, la complementa.)
  const allStrings = [nombres, apellidos, email];
  for (const value of allStrings) {
    if (containsSuspiciousPatterns(value)) {
      throw new AppError(
        400,
        "La solicitud contiene caracteres no permitidos."
      );
    }
  }

  // 5. Sanitización.
  const nombresLimpio = sanitizeName(nombres);
  const apellidosLimpio = sanitizeName(apellidos);
  const emailLimpio = sanitizeEmail(email);
  // La contraseña NO se sanitiza (puede tener símbolos legítimos).

  // 6-7. Nombres no vacíos y con longitud válida.
  validarNombres(nombresLimpio, apellidosLimpio);

  // 8. Validación de email.
  const emailCheck = validateEmail(emailLimpio);
  if (!emailCheck.valid) {
    throw new AppError(400, emailCheck.message ?? "El correo no es válido.");
  }

  // 9. Validación de contraseña.
  const passwordCheck = validatePassword(
    password,
    emailLimpio,
    nombresLimpio
  );
  if (!passwordCheck.valid) {
    throw new AppError(
      400,
      passwordCheck.message ?? "La contraseña no cumple los requisitos."
    );
  }

  return {
    nombres: nombresLimpio,
    apellidos: apellidosLimpio,
    email: emailLimpio,
    password,
  };
}

// Middleware de Express: reemplaza req.body por los datos ya validados.
export const validateRegister: RequestHandler = (req, res, next) => {
  const registration = parseRegisterBody(req.body);
  res.locals.recaptchaToken = req.body.recaptchaToken;
  req.body = registration;
  next();
};

// ============================================================
// VERIFICACIÓN DE CORREO (OTP) Y REENVÍO
// ============================================================

// Valida el body de POST /api/auth/verify-email: { email, code }.
export function parseVerifyEmailBody(body: unknown): VerifyEmailInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, "Faltan campos requeridos: email, code.");
  }

  const { email, code } = body as Record<string, unknown>;

  if (typeof email !== "string" || typeof code !== "string") {
    throw new AppError(400, "Faltan campos requeridos: email, code.");
  }

  const emailLimpio = sanitizeEmail(email);
  const emailCheck = validateEmail(emailLimpio);
  if (!emailCheck.valid) {
    throw new AppError(400, emailCheck.message ?? "El correo no es válido.");
  }

  // El código son exactamente 6 dígitos.
  const codeLimpio = code.trim();
  if (!/^\d{6}$/.test(codeLimpio)) {
    throw new AppError(400, "El código debe tener 6 dígitos.");
  }

  return { email: emailLimpio, code: codeLimpio };
}

// Valida el body de POST /api/auth/resend-code: { email }.
export function parseResendCodeBody(body: unknown): ResendCodeInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, "Falta el campo requerido: email.");
  }

  const { email } = body as Record<string, unknown>;

  if (typeof email !== "string") {
    throw new AppError(400, "Falta el campo requerido: email.");
  }

  const emailLimpio = sanitizeEmail(email);
  const emailCheck = validateEmail(emailLimpio);
  if (!emailCheck.valid) {
    throw new AppError(400, emailCheck.message ?? "El correo no es válido.");
  }

  return { email: emailLimpio };
}

export const validateVerifyEmail: RequestHandler = (req, _res, next) => {
  req.body = parseVerifyEmailBody(req.body);
  next();
};

export const validateResendCode: RequestHandler = (req, _res, next) => {
  req.body = parseResendCodeBody(req.body);
  next();
};

// ============================================================
// LOGIN
// No se aplica la política de contraseñas: solo se comprueba que
// lleguen datos razonables (el hash decide si son correctos).
// ============================================================

export function parseLoginBody(body: unknown): LoginInput {
  const mensaje = "Faltan campos requeridos: email, password.";

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, mensaje);
  }

  const { email, password } = body as Record<string, unknown>;

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email ||
    !password
  ) {
    throw new AppError(400, mensaje);
  }

  // Límite alto para evitar que contraseñas enormes saturen bcrypt.
  if (password.length > 128) {
    throw new AppError(400, "Credenciales inválidas.");
  }

  const emailLimpio = sanitizeEmail(email);
  if (emailLimpio.length < 6 || emailLimpio.length > 254) {
    throw new AppError(400, "Credenciales inválidas.");
  }

  return { email: emailLimpio, password };
}

export const validateLogin: RequestHandler = (req, res, next) => {
  const credentials = parseLoginBody(req.body);
  res.locals.recaptchaToken = req.body.recaptchaToken;
  req.body = credentials;
  next();
};

// ============================================================
// RECUPERACIÓN DE CONTRASEÑA
// ============================================================

/**
 * Valida y limpia el body de POST /api/auth/forgot-password.
 */
export function parseForgotPasswordBody(body: unknown): ForgotPasswordInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, "Falta el correo.");
  }

  const { email } = body as Record<string, unknown>;

  if (!email || typeof email !== "string") {
    throw new AppError(400, "El correo es obligatorio.");
  }

  if (containsSuspiciousPatterns(email)) {
    throw new AppError(400, "La solicitud contiene caracteres no permitidos.");
  }

  const emailLimpio = sanitizeEmail(email);
  const check = validateEmail(emailLimpio);
  if (!check.valid) {
    throw new AppError(400, check.message ?? "El correo no es válido.");
  }

  return { email: emailLimpio };
}

export const validateForgotPassword: RequestHandler = (req, _res, next) => {
  req.body = parseForgotPasswordBody(req.body);
  next();
};

/**
 * Valida y limpia el body de POST /api/auth/reset-password.
 * El token debe ser un string hex de 64 caracteres (32 bytes).
 */
export function parseResetPasswordBody(body: unknown): ResetPasswordInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, "Faltan campos requeridos: token, password.");
  }

  const { token, password } = body as Record<string, unknown>;

  if (!token || !password) {
    throw new AppError(400, "Faltan campos requeridos: token, password.");
  }

  if (typeof token !== "string" || typeof password !== "string") {
    throw new AppError(
      400,
      "Los campos token y password deben ser cadenas de texto."
    );
  }

  if (!/^[a-f0-9]{64}$/i.test(token)) {
    throw new AppError(400, "Token inválido.");
  }

  // Reutilizamos la política de contraseñas.
  const passwordCheck = validatePassword(password);
  if (!passwordCheck.valid) {
    throw new AppError(
      400,
      passwordCheck.message ?? "La contraseña no cumple los requisitos."
    );
  }

  return { token, password };
}

export const validateResetPassword: RequestHandler = (req, _res, next) => {
  req.body = parseResetPasswordBody(req.body);
  next();
};