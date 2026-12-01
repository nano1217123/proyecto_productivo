import type { CookieOptions, RequestHandler } from "express";
import { AppError } from "../errors/AppError.js";
import { env } from "../config/env.js";
import { asyncHandler } from "../middleware/error.middleware.js";
import { setAuthCookies } from "../lib/cookies.js";
import {
  buildAuthorizationUrl,
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  getGoogleProfile,
} from "../lib/googleOAuth.js";
import { oauthService } from "../service/oauth.service.js";

const PKCE_COOKIE = "oauth_pkce";
const STATE_COOKIE = "oauth_state";
// Página del frontend a la que vuelve el flujo. Solo admite valores de una
// lista cerrada (nunca una URL), para no abrir redirecciones arbitrarias.
const DESTINO_COOKIE = "oauth_destino";
const DESTINOS = { invitacion: "/invitaciones" } as const;
const FLOW_TTL_MS = 10 * 60 * 1000;

const flowCookieBase: CookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  path: "/",
};

function destinoDe(valor: unknown) {
  return valor === "invitacion" ? valor : null;
}

export const googleStart: RequestHandler = (req, res) => {
  const state = generateState();
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  res.set("Cache-Control", "private, no-store");
  res.cookie(STATE_COOKIE, state, { ...flowCookieBase, maxAge: FLOW_TTL_MS });
  res.cookie(PKCE_COOKIE, codeVerifier, { ...flowCookieBase, maxAge: FLOW_TTL_MS });
  // ?destino=invitacion: el flujo nació en una invitación. El código de la
  // invitación no viaja al backend aquí; el frontend lo conserva y el canje lo
  // valida después con la sesión ya iniciada.
  const destino = destinoDe(req.query.destino);
  if (destino) res.cookie(DESTINO_COOKIE, destino, { ...flowCookieBase, maxAge: FLOW_TTL_MS });
  else res.clearCookie(DESTINO_COOKIE, flowCookieBase);

  const authUrl = buildAuthorizationUrl(state, codeChallenge);
  return res.redirect(authUrl);
};

export const googleCallback: RequestHandler = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;

  res.set("Cache-Control", "private, no-store");
  res.clearCookie(STATE_COOKIE, flowCookieBase);
  res.clearCookie(PKCE_COOKIE, flowCookieBase);
  const destino = destinoDe(req.cookies?.[DESTINO_COOKIE]);
  res.clearCookie(DESTINO_COOKIE, flowCookieBase);
  const volver = (resultado: "ok" | "cancelled" | "invalid" | "error") => res.redirect(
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
    const profile = await getGoogleProfile(code, codeVerifier);
    const result = await oauthService.loginWithProfile(profile);

    setAuthCookies(res, result.accessToken, result.refreshToken);

    return volver("ok");
  } catch (err) {
    console.error("Error en callback de Google:", err);
    return volver("error");
  }
});