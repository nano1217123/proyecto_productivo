CREATE TABLE "invitaciones_cliente" (
    "id" UUID NOT NULL,
    "gym_slug" VARCHAR(64) NOT NULL,
    "codigo_hash" CHAR(64) NOT NULL,
    "creado_por" UUID,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vence_en" TIMESTAMPTZ(6) NOT NULL,
    "revocado_en" TIMESTAMPTZ(6),
    "canjeado_en" TIMESTAMPTZ(6),
    "canjeado_por" UUID,

    CONSTRAINT "invitaciones_cliente_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "invitaciones_cliente_codigo_hash_key" ON "invitaciones_cliente"("codigo_hash");
CREATE INDEX "invitaciones_cliente_gym_slug_vence_en_idx" ON "invitaciones_cliente"("gym_slug", "vence_en");

ALTER TABLE "invitaciones_cliente" ADD CONSTRAINT "invitaciones_cliente_creado_por_fkey" FOREIGN KEY ("creado_por") REFERENCES "usuarios"("idusuario") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "invitaciones_cliente" ADD CONSTRAINT "invitaciones_cliente_canjeado_por_fkey" FOREIGN KEY ("canjeado_por") REFERENCES "usuarios"("idusuario") ON DELETE SET NULL ON UPDATE CASCADE;
