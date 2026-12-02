import { AppError } from "../errors/AppError.js";
import { generateRefreshToken, hashRefreshToken, refreshExpiresAt, signAccessToken } from "../lib/tokens.js";
import {
  oauthRepository,
  type CuentaOAuth,
  type OAuthRepository,
} from "../repositories/oauth.repository.js";
import {
  refreshTokensRepository,
  type RefreshTokensRepository,
} from "../repositories/refreshTokens.repository.js";
import type { OAuthProfile } from "../types/oauth.types.js";

export interface OAuthLoginResult {
  accessToken: string;
  refreshToken: string;
  user: {
    idusuario: string;
    nombres: string;
    apellidos: string;
    tipoUsuario: string;
  };
}

// Motivos de rechazo que el callback traduce a ?oauth=<motivo>.
//   vincular:  el correo ya es de una cuenta sin este Google; su titular debe
//              iniciar sesión y vincularlo desde «Mi perfil».
//   conflicto: la identidad o el correo chocan con otra cuenta de Google.
export type MotivoOAuth = "vincular" | "conflicto";

export class OAuthRechazo extends AppError {
  constructor(readonly motivo: MotivoOAuth, message: string) {
    super(409, message);
    this.name = "OAuthRechazo";
  }
}

const MENSAJE_VINCULAR =
  "Ya existe una cuenta con ese correo. Inicia sesión con tu contraseña y vincula Google desde «Mi perfil».";
const MENSAJE_CONFLICTO = "Esta cuenta de Google no se puede usar con esa cuenta de J&J GYM.";

function validarPerfil(profile: OAuthProfile): void {
  if (profile.emailVerified !== true || typeof profile.providerId !== "string" || !profile.providerId.trim()) {
    throw new AppError(403, "El proveedor no confirmó la identidad y el correo de la cuenta.");
  }
}

export function createOAuthService(
  repo: OAuthRepository = oauthRepository,
  sessions: RefreshTokensRepository = refreshTokensRepository
) {
  // Sesión con el correo configurado en J&J GYM (no el del proveedor).
  async function abrirSesion(cuenta: Pick<CuentaOAuth, "idusuario" | "correo" | "nombres" | "apellidos" | "tipoUsuario">): Promise<OAuthLoginResult> {
    const refreshToken = generateRefreshToken();
    const sid = await sessions.create(cuenta.idusuario, hashRefreshToken(refreshToken), refreshExpiresAt());
    return {
      accessToken: signAccessToken({ sub: cuenta.idusuario, email: cuenta.correo, sid }),
      refreshToken,
      user: { idusuario: cuenta.idusuario, nombres: cuenta.nombres, apellidos: cuenta.apellidos, tipoUsuario: cuenta.tipoUsuario },
    };
  }

  return {
    // Inicio de sesión con un perfil OAuth verificado:
    //   1. Si la identidad (proveedor + sub) ya está vinculada, abre ESA cuenta
    //      aunque su correo en J&J GYM sea otro. Más de una cuenta → conflicto.
    //   2. Si no hay vínculo y el correo no existe, crea la cuenta.
    //   3. Si el correo es de una cuenta vinculada a otro sub → conflicto.
    //   4. Si el correo es de una cuenta sin vínculo → no se vincula sola: su
    //      titular debe iniciar sesión y vincular Google desde «Mi perfil».
    async loginWithProfile(profile: OAuthProfile): Promise<OAuthLoginResult> {
      validarPerfil(profile);

      const vinculadas = await repo.findByIdentidad(profile.provider, profile.providerId);
      if (vinculadas.length > 1) {
        console.error("[oauth.login] identidad_duplicada");
        throw new OAuthRechazo("conflicto", MENSAJE_CONFLICTO);
      }
      if (vinculadas[0]) return abrirSesion(vinculadas[0]);

      const existente = await repo.findByEmail(profile.email);
      if (!existente) {
        const idusuario = await repo.createFromOAuth(profile);
        if (!idusuario) throw new OAuthRechazo("conflicto", MENSAJE_CONFLICTO);
        return abrirSesion({ idusuario, correo: profile.email, nombres: profile.nombres, apellidos: profile.apellidos, tipoUsuario: "usuario_particular" });
      }
      if (existente.providerId) throw new OAuthRechazo("conflicto", MENSAJE_CONFLICTO);
      throw new OAuthRechazo("vincular", MENSAJE_VINCULAR);
    },

    // Vincula el proveedor a la cuenta de una sesión ya autenticada. El correo
    // del proveedor puede ser distinto: la identidad es el sub.
    async vincular(usuarioId: string, profile: OAuthProfile): Promise<"vinculada" | "ya_vinculada"> {
      validarPerfil(profile);
      const resultado = await repo.vincular(usuarioId, profile.provider, profile.providerId);
      if (resultado === "conflicto") throw new OAuthRechazo("conflicto", MENSAJE_CONFLICTO);
      return resultado;
    },
  };
}

export type OAuthService = ReturnType<typeof createOAuthService>;
export const oauthService = createOAuthService();
