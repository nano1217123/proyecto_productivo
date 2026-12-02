import type { CookieOptions, RequestHandler } from "express";
import { AppError } from "../errors/AppError.js";
import { env } from "../config/env.js";
import { asyncHandler } from "../middleware/error.middleware.js";
import { ACCESS_COOKIE, setAuthCookies } from "../lib/cookies.js";
import {
  buildAuthorizationUrl,
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  getGoogleProfile,
} from "../lib/googleOAuth.js";
import { verifyAccessToken } from "../lib/tokens.js";
import { refreshTokensRepository } from "../repositories/refreshTokens.repository.js";
import { OAuthRechazo, oauthService } from "../service/oauth.service.js";

const PKCE_COOKIE = "oauth_pkce";
const STATE_COOKIE = "oauth_state";
// Página del frontend a la que vuelve el flujo. Solo admite valores de una
// lista cerrada (nunca una URL), para no abrir redirecciones arbitrarias.
const DESTINO_COOKIE = "oauth_destino";
// «vincular» añade Google a la cuenta de la sesión iniciada y vuelve a «Mi perfil».
const DESTINOS = { invitacion: "/invitaciones", vincular: "/dashboard/perfil" } as const;
const FLOW_TTL_MS = 10 * 60 * 1000;

const flowCookieBase: CookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  path: "/",
};

function destinoDe(valor: unknown): keyof typeof DESTINOS | null {
  return valor === "invitacion" || valor === "vincular" ? valor : null;
}

// Usuario de la sesión iniciada (mismas reglas que requireAuth), o null.
async function usuarioDeSesion(cookies: Record<string, string> | undefined): Promise<string | null> {
  const payload = verifyAccessToken(cookies?.[ACCESS_COOKIE] ?? "");
  if (!payload) return null;
  return (await refreshTokensRepository.isActive(payload.sid, payload.sub)) ? payload.sub : null;
}

export const googleStart: RequestHandler = asyncHandler(async (req, res) => {
  const destino = destinoDe(req.query.destino);
  // Vincular exige una sesión iniciada: así solo el titular añade Google.
  if (destino === "vincular" && !(await usuarioDeSesion(req.cookies))) {
    return res.redirect(`${env.frontendUrl}/login?oauth=sesion`);
  }

  const state = generateState();
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  res.set("Cache-Control", "private, no-store");
  res.cookie(STATE_COOKIE, state, { ...flowCookieBase, maxAge: FLOW_TTL_MS });
  res.cookie(PKCE_COOKIE, codeVerifier, { ...flowCookieBase, maxAge: FLOW_TTL_MS });
  // ?destino=invitacion: el flujo nació en una invitación. El código de la
  // invitación no viaja al backend aquí; el frontend lo conserva y el canje lo
  // valida después con la sesión ya iniciada.
  if (destino) res.cookie(DESTINO_COOKIE, destino, { ...flowCookieBase, maxAge: FLOW_TTL_MS });
  else res.clearCookie(DESTINO_COOKIE, flowCookieBase);

  const authUrl = buildAuthorizationUrl(state, codeChallenge);
  return res.redirect(authUrl);
});

export const googleCallback: RequestHandler = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;

  res.set("Cache-Control", "private, no-store");
  res.clearCookie(STATE_COOKIE, flowCookieBase);
  res.clearCookie(PKCE_COOKIE, flowCookieBase);
  const destino = destinoDe(req.cookies?.[DESTINO_COOKIE]);
  res.clearCookie(DESTINO_COOKIE, flowCookieBase);
  type Resultado = "ok" | "cancelled" | "invalid" | "error" | "sesion" | "vincular" | "conflicto";
  const volver = (resultado: Resultado) => res.redirect(
    `${env.frontendUrl}${destino ? DESTINOS[destino] : resultado === "ok" ? "/dashboard" : "/login"}?oauth=${resultado}`);

  if (error) {
    return volver("cancelled");
  }

  if (typeof code !== "string" || !code || typeof state !== "string" || !state) {
    return volver("invalid");
  }

  const stateGuardado = req.cookies?.[STATE_COOKIE];
  const codeVerifier = req.cookies?.[PKCE_COOKIE];

  if (!stateGuardado || stateGuardado !== state || !codeVerifier) {
    return volver("invalid");
  }

  try {
    // Vincular: la sesión se comprueba otra vez al volver de Google y se
    // conserva tal cual (no se abre una nueva).
    const usuarioId = destino === "vincular" ? await usuarioDeSesion(req.cookies) : null;
    if (destino === "vincular" && !usuarioId) return volver("sesion");

    const profile = await getGoogleProfile(code, codeVerifier);
    if (usuarioId) {
      await oauthService.vincular(usuarioId, profile);
      return volver("ok");
    }

    const result = await oauthService.loginWithProfile(profile);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return volver("ok");
  } catch (err) {
    if (err instanceof OAuthRechazo) return volver(err.motivo);
    console.error("Error en callback de Google:", err);
    return volver("error");
  }
});