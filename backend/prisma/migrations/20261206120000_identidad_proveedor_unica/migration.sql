-- Cada identidad externa (provider + provider_id, el «sub» de Google) debe
-- pertenecer a una sola cuenta. El inicio de sesión con Google busca primero
-- por esa identidad.
--
-- Si ya hay duplicados, la migración se detiene ANTES de crear el índice y no
-- modifica ninguna cuenta ni sus datos: el error lista los ids de las cuentas
-- en conflicto (no los sub) para resolverlas a mano. Después:
--   npx prisma migrate resolve --rolled-back 20261206120000_identidad_proveedor_unica
-- y se vuelve a ejecutar prisma migrate deploy.
-- Las cuentas sin proveedor externo (provider_id NULL) no cuentan: en
-- PostgreSQL los NULL no chocan en un índice único.
DO $$
DECLARE
  conflictos text;
BEGIN
  SELECT string_agg(format('%s (%s cuentas: %s)', provider, total, cuentas), '; ')
    INTO conflictos
  FROM (
    SELECT provider, count(*) AS total,
           string_agg(idusuario::text, ', ' ORDER BY tiempo_registrado, idusuario) AS cuentas
    FROM "usuarios"
    WHERE provider_id IS NOT NULL
    GROUP BY provider, provider_id
    HAVING count(*) > 1
  ) duplicados;

  IF conflictos IS NOT NULL THEN
    RAISE EXCEPTION 'Identidades externas duplicadas en usuarios(provider, provider_id): %', conflictos
      USING HINT = 'No se modificó ninguna cuenta. Resuelve cada duplicado y vuelve a ejecutar la migración.';
  END IF;
END $$;

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_provider_provider_id_key" ON "usuarios"("provider", "provider_id");
