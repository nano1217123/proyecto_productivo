import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name} en .env`);
  }
  return value;
}

function parseTrustProxy(raw: string): boolean | number | string {
  if (raw === "false") return false;
  const asNumber = Number(raw);
  return Number.isNaN(asNumber) ? raw : asNumber;
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const clientOrigin = process.env.CLIENT_ORIGIN;
const defaultFrontendUrl = nodeEnv === "production" ? clientOrigin : "http://localhost:3000";

if (nodeEnv === "production" && !clientOrigin) {
  throw new Error(
    "ERROR CRÍTICO: La variable de entorno CLIENT_ORIGIN no está definida para producción."
  );
}

const recaptchaMinScore = Number(process.env.RECAPTCHA_MIN_SCORE?.trim() || "0.5");
if (!Number.isFinite(recaptchaMinScore) || recaptchaMinScore < 0 || recaptchaMinScore > 1) {
  throw new Error("RECAPTCHA_MIN_SCORE debe estar entre 0 y 1.");
}

export const env = {
  nodeEnv,
  isProduction: nodeEnv === "production",
  port: Number(process.env.PORT) || 4000,
  clientOrigin: clientOrigin || "http://localhost:3000",
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY ?? "1"),
  databaseUrl: required("DATABASE_URL"),
  directUrl: required("DIRECT_URL"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "15m",
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN ?? "7d",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "onboarding@resend.dev",
  frontendUrl: (process.env.FRONTEND_URL?.trim() || defaultFrontendUrl || "http://localhost:3000").replace(/\/+$/, ""),
  
  recaptchaSecretKey: process.env.RECAPTCHA_SECRET_KEY?.trim() || "",
  recaptchaMinScore,

  googleClientId: required("GOOGLE_CLIENT_ID"),
  googleClientSecret: required("GOOGLE_CLIENT_SECRET"),
  googleRedirectUri: required("GOOGLE_REDIRECT_URI"),

  cloudinaryCloudName: required("CLOUDINARY_CLOUD_NAME"),
  cloudinaryApiKey: required("CLOUDINARY_API_KEY"),
  cloudinaryApiSecret: required("CLOUDINARY_API_SECRET"),
} as const;