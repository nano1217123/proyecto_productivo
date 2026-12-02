import { randomUUID } from "node:crypto";

type Prisma = {
  refreshToken: {
    create(args: { data: { usuarioId: string; tokenHash: string; expiresAt: Date }; select: { id: true } }): Promise<{ id: string }>;
  };
};
type Firmar = (payload: { sub: string; email: string; sid: string }) => string;

// requireAuth exige que el access token pertenezca a una sesión activa
// (refresh_tokens). Esta ayuda abre una sesión real por usuario y devuelve el
// access token firmado con su sid; lo reutiliza en las siguientes llamadas.
export function crearSesiones(prisma: Prisma, signAccessToken: Firmar) {
  const tokens = new Map<string, Promise<string>>();
  return function acceso(sub: string, email: string): Promise<string> {
    const clave = `${sub}|${email}`;
    if (!tokens.has(clave)) {
      tokens.set(clave, prisma.refreshToken.create({
        data: { usuarioId: sub, tokenHash: randomUUID() + randomUUID(), expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
        select: { id: true },
      }).then(({ id }) => signAccessToken({ sub, email, sid: id })));
    }
    return tokens.get(clave)!;
  };
}
