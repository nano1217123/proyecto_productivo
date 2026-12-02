# Preparación del lanzamiento de J&J Gym

**Decisión de lanzamiento: pendiente.** El candidato compila y supera las pruebas unitarias. Aún se requieren las nueve suites de integración, un ensayo sobre una rama de Neon derivada de producción y la validación de los ajustes reales de Render, Vercel y proveedores. El alcance con cobros reales tiene un bloqueo adicional en Wompi.

## Revisión y resultados

La auditoría parte del `dev` remoto `f1e0eb6` y de `main` remoto `0ec24d3`. GitHub mostraba 345 commits exclusivos de `dev`, ninguno de `main` y 668 archivos distintos. El repositorio original estaba limpio en `feature/calculadora-imc`. Su `dev` local `77adcc7` estaba dos commits detrás. La rama de correcciones nació en una copia sin archivos de entorno, a partir del hash remoto. El stash «respaldo antes del despliegue» sigue en el repositorio original.

| Comprobación | Resultado |
|---|---|
| Instalación y auditoría npm | `npm ci` en frontend y `npm ci --include=dev` en backend. `npm audit --audit-level=low` informó cero vulnerabilidades en ambos lockfiles en el momento de la comprobación. npm 11 avisó sobre scripts de instalación de esbuild y Prisma sin política explícita. |
| Frontend | Node 24.22.3, Next 16.4.6. Compilación de producción con `VERCEL=1` y configuración ficticia. 162/162 pruebas. El manifiesto apunta al origen HTTPS esperado. Se comprobó el rechazo de una URL ausente o loopback. |
| Backend | `prisma validate`, `prisma generate` 7.10.1, `npm run typecheck` y `npm run build` correctos. 136/136 pruebas. Servidor compilado con variables ficticias, respuesta 200 en `/`, cabeceras Helmet y CORS esperadas y 401 en `/api/perfil` sin sesión. |
| PostgreSQL local | PostgreSQL 18 desechable, 25/25 migraciones aplicadas con `migrate deploy`. `migrate status` al día y `migrate diff` sin diferencias con `schema.prisma`. |
| Integración | 0/9 suites ejecutadas. El lanzador oficial se detuvo al fallar el acceso al socket de Docker. Debe ejecutarse en GitHub Actions o en un entorno autorizado con Docker y PostgreSQL desechable. |
| Servicios externos | Revisión de código y configuración versionada. Los paneles, secretos, dominios activos, cuentas y conexiones reales quedan por validar en el ensayo autorizado. |

## Arquitectura, seguridad y correcciones

- Next.js App Router sirve páginas públicas y el dashboard. El navegador llama a `/api` en el mismo origen y Next reenvía a Render. El proxy de rutas de acceso también consulta el perfil en Express. Las cookies de sesión son host-only, `HttpOnly`, `SameSite=Lax` y `Secure` bajo `NODE_ENV=production`. El refresh se limita a `/api/auth` y su token se guarda como hash. Mantener OAuth y su callback bajo el dominio del frontend para conservar las cookies de estado y PKCE.
- Express usa TypeScript, rutas y middleware, controladores, servicios y repositorios con Prisma y el adaptador Neon. Usa Helmet, límites de cuerpo, rate limiting por ruta, autenticación y autorización por rol/sede. CORS admite un origen configurado y credenciales. Verificar el salto de proxy efectivo en Render y a través de Vercel para que el límite de peticiones use la IP correcta. En el ensayo, comprobar aislamiento entre sedes y que peticiones de otros orígenes no puedan ejecutar mutaciones autenticadas. CORS regula la lectura de respuestas por el navegador y las cookies Lax aportan protección parcial.
- La configuración anterior admitía compilar Vercel con el proxy apuntando a localhost. `34a1d4a` exige un origen HTTPS válido para el backend en builds de Vercel y alinea el recorte de la URL en el proxy. También hace que, en producción, los enlaces de OAuth, recuperación, invitaciones y retorno de pagos deriven de `CLIENT_ORIGIN` si falta `FRONTEND_URL`. Supone un único dominio canónico. Configurar ambas variables explícitamente en Render.
- `359c8d4` incluye `main` en los disparadores de CI. Los Dockerfiles existentes referencian Node 20 Alpine y el frontend usa salida standalone en contenedor. La ruta de lanzamiento recomendada usa runtimes nativos Node 24 y la configuración Next.js existente. No se encontró `render.yaml` ni `vercel.json`. El metadato de la portada contiene un dominio Vercel codificado. Si cambia el dominio público, actualizarlo y verificar los enlaces compartidos antes de promover la versión.
- Los `.env` operativos no están versionados en el candidato. El historial incluye un antiguo `frontend/.env.local` con nombres de variables públicas de Supabase y URL. La búsqueda por patrones de tokens y claves en el candidato e historial disponible no encontró credenciales privadas confirmadas. La coincidencia de Neon correspondía a fixtures de pruebas. Contrastar el acceso del antiguo proyecto Supabase con su propietario si aún existe. La revisión por patrones tiene cobertura limitada.
- reCAPTCHA v3 valida acción y puntuación en login y registro. El middleware omite la verificación si falta el secreto y falla si se exige CAPTCHA sin un token válido. Configurar ambas claves del mismo proyecto y probar el dominio de producción y el de ensayo. Verificar remitente de Resend y entrega de códigos y recuperación. Validar OAuth Google con callback exacto y Cloudinary con credenciales y cuenta del entorno correcto.
- Wompi es exclusivamente Sandbox. Las claves reales producen un fallo de arranque y el API de producción se rechaza. Hay restricciones adicionales para pagos de prueba por sede y los pagos particulares se desactivan en bases compartidas. Para un lanzamiento con cobros reales se requiere acordar moneda, tarifa y conversión, implementar el modo explícito de producción, mantener separados credenciales, intentos, webhook y conciliación por ambiente, y validar idempotencia, importe, moneda, transacción, vencimiento y reintentos. Mantener el alcance pendiente hasta acordar esos criterios. Si se aprueba expresamente un lanzamiento sin cobros, dejar las cuatro llaves Wompi ausentes y verificar el estado visible de pagos deshabilitados en el ensayo. [Wompi ambientes y llaves](https://docs.wompi.co/docs/colombia/ambientes-y-llaves/) · [Wompi eventos](https://docs.wompi.co/docs/colombia/eventos/)

## Configuración para Render

| Campo | Valor |
|---|---|
| Tipo y runtime | Web Service, Node nativo |
| Rama y directorio raíz | `main`, `backend` |
| Runtime | `NODE_VERSION=24.22.3` |
| Build Command | `npm ci --include=dev && npx --no-install prisma generate --config prisma7.config.ts && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/` (comprueba proceso HTTP; comprobar acceso a datos por separado) |
| Auto-Deploy | Desactivado durante el primer corte |
| Pre-Deploy Command | Vacío durante el primer corte. Ejecutar la migración una vez en la ventana autorizada. Después, con política de migraciones aprobada y plan compatible, puede configurarse `npx --no-install prisma migrate deploy --config prisma7.config.ts`. |

Render ofrece el comando de predespliegue en servicios compatibles de pago. En los demás ejecutar el comando de migración desde un entorno de lanzamiento autorizado y después iniciar el despliegue manual. [Documentación de despliegue de Render](https://render.com/docs/deploys)

| Variables en Render | Propósito |
|---|---|
| `NODE_ENV=production`, `PORT` | Cookies seguras y puerto inyectado por Render. |
| `CLIENT_ORIGIN`, `FRONTEND_URL`, `TRUST_PROXY` | Mismo origen canónico HTTPS sin barra final para las dos primeras. Validar `TRUST_PROXY=1` con la topología real. |
| `DATABASE_URL`, `DIRECT_URL` | URLs pooled y directa con SSL respectivamente, de la misma rama y base. El backend exige ambas al arrancar. Separar credenciales de aplicación y DDL si es viable. |
| `JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN` | Secreto de alta entropía conservado durante el corte para preservar sesiones. Duraciones opcionales por defecto `15m` y `7d`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Obligatorios al arranque. Registrar `https://<dominio-web>/api/auth/oauth/google/callback` en Google. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Obligatorios al arranque. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Configurar para correo transaccional con remitente verificado. |
| `RECAPTCHA_SECRET_KEY`, `RECAPTCHA_MIN_SCORE` | Secreto v3 y umbral opcional, por defecto `0.5`. |
| `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET`, `USD_COP_TASA` | Usar solo en ensayo aislado con credenciales Sandbox. |
| `WOMPI_API_URL`, `WOMPI_CHECKOUT_URL`, `WOMPI_REDIRECT_URL` | Opcionales. En ensayo usar los destinos oficiales de Sandbox y la URL HTTPS del resultado. Webhook directo en `/api/pagos/wompi/webhook` del backend de ensayo. |
| `PAGOS_SIMULACION`, `WOMPI_SEDE_PRUEBAS`, `MODERACION_DEPURACION` | Omitir en producción. |
| `PARTICULAR_METRICAS_DIARIAS`, `NUTRITION_METHOD_REVIEWED` | Banderas de producto. Conservar el comportamiento vigente hasta validar los criterios de cada función. |
| `SHADOW_DATABASE_URL` | Reservada para diffs que requieran una base sombra de desarrollo. No es necesaria para desplegar. |

## Configuración para Vercel

| Campo | Valor |
|---|---|
| Framework y Root Directory | Next.js, `frontend` |
| Production Branch y Node.js | `main`, `24.x` |
| Install y Build Command | `npm ci --include=dev` y `npm run build` |
| Output Directory | Predeterminado de Next.js |
| Variables de Production | `BACKEND_URL=https://<host-render>` sin `/api`, y `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` con la clave pública del dominio canónico. `VERCEL=1` lo aporta la plataforma al exponer las variables del sistema. |
| Variables de Preview | `BACKEND_URL` del backend aislado y clave reCAPTCHA de ensayo. `NEXT_PUBLIC_API_URL` es una alternativa heredada que se puede omitir. |

Si el proyecto permite separar creación del deployment y asignación del dominio, conservar el dominio público en el deployment estable hasta aprobar el humo. Mantener los secretos de Render fuera de Vercel. [Variables de entorno de Vercel](https://vercel.com/docs/environment-variables) · [Variables del sistema de Vercel](https://vercel.com/docs/environment-variables/system-environment-variables)

## Migraciones inspeccionadas

| Migración | Efecto y validación |
|---|---|
| `20261009234309_init` | Crea el esquema inicial. Si ya hay tablas, verificar historial antes de intentar aplicarla. |
| `20261015015208_login_refresh_tokens` | Ajusta usuarios y añade sesiones de refresh con hash único. |
| `20261119090000_add_resenas` | Crea reseñas e índices. |
| `20261120170000_add_uuid_v7` | Archivo actual sin cambio de esquema. Su comentario registra que una versión anterior se marcó aplicada manualmente en Neon y después cambió el SQL. Comprobar el checksum almacenado y la historia del entorno real antes de autorizar. Los UUID v7 nuevos los genera Prisma. |
| `20261122000000_sync_drift` | Ajustes a ejercicios, amplía comentarios de reseñas a `TEXT` y sincroniza métricas con clave externa condicional. Revisar drift y filas huérfanas. |
| `20261123120000_pagos_wompi` | Añade administradores por sede e intentos de pago. |
| `20261124090000_pagos_precio_usd` | Añade período mensual por defecto, tasa e importe USD opcionales y restricciones. Conserva importes históricos en COP. |
| `20261124150000_pagos_webhook_wompi` | Añade datos de webhook y unicidad para identificador Wompi. |
| `20261124200000_roles_sedes_auditoria` | Añade miembros únicos por usuario y auditoría de roles. |
| `20261125120000_metricas_dia_local_nullable` | Permite día local nulo. |
| `20261127120000_agregar_auditoria_reportes` | Añade tabla de auditoría y trigger append-only que rechaza UPDATE, DELETE y TRUNCATE. |
| `20261128090000_training_session` | Añade estado y metadatos de series, flexibiliza repeticiones y exige una sesión activa por usuario con índice parcial. |
| `20261128100000_routine_training_plan` | Añade campos de planificación a ejercicios de rutina. |
| `20261128110000_routines_redesign` | Añade metadatos, archivo y ajustes de rutina. |
| `20261129100000_nutrition` | Añade perfiles, referencias, registros, favoritos y checks de cantidades. |
| `20261129110000_respuestas_resenas` | Crea respuestas y relaciones de autoría. |
| `20261129120000_votos_utiles_resenas` | Crea votos útiles con identidad compuesta. |
| `20261129130000_moderacion_resenas` | Añade estado de reseña, denuncias, información privada y decisiones de moderación. |
| `20261130100000_training_history` | Añade atributos del historial de entrenamientos. |
| `20261201120000_progress_tracking` | Añade atributos de usuarios y métricas e índice del historial. |
| `20261202120000_suscripciones_sede` | Añade atributos en pagos, períodos y conciliación con restricciones de integridad. Verificar conteos y estados de pagos históricos, y calcular duración de locks en tablas existentes. |
| `20261203120000_invitaciones_cliente` | Añade invitaciones con hash único. |
| `20261204120000_auditoria_reportes_pagos` | Reemplaza un check de auditoría en una transacción. Confirmar existencia del check previo y compatibilidad de valores. |
| `20261205120000_rutina_ejercicios_dia` | Añade día opcional con check de rango. Las filas existentes conservan NULL. |
| `20261206120000_identidad_proveedor_unica` | Detecta duplicados de proveedor e identidad y aborta antes de crear el índice. Revisión manual de identidad y datos asociados con el responsable de cuentas si aparecen conflictos. No borra cuentas. |

La revisión del SQL no encontró `DROP TABLE`, `DROP COLUMN` ni un borrado masivo de filas. Los riesgos operativos son discrepancias de historial, validación de checks y FKs, unicidad y bloqueos de DDL. Guardar logs de migraciones con acceso restringido. El error de identidades duplicadas puede incluir UUID internos.

## Respaldo, ensayo y aplicación en Neon

1. Inventariar la revisión actualmente desplegada, el ID de rama y las versiones de PostgreSQL, plan, ventana de restauración y roles de Neon. En una sesión de solo lectura comprobar migraciones terminadas, pendientes, fallidas y revertidas. Comparar los checksums de `_prisma_migrations` con archivos de la revisión, teniendo en cuenta variantes de fin de línea. Corroborar especialmente UUID v7. Ante un historial divergente, detener el corte. Reproducir el historial y el esquema real en un clon antes de decidir la reconciliación.
2. Registrar timestamp UTC y verificar que la ventana de restauración lo cubra. Crear una rama de resguardo y, cuando proceda, un dump cifrado en custodia. En un shell controlado usar `pg_dump --format=custom --no-owner --no-acl --file=<archivo-protegido>` con `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGSSLMODE=require` y `PGPASSFILE` protegido suministrados fuera del historial. Usar el host directo y cliente compatible. Verificar con `pg_restore --list` y practicar restauración en otra rama vacía. Documentar por separado los permisos de roles requeridos por la aplicación.
3. Crear una rama de ensayo derivada del mismo punto. Usar roles y endpoints distintos, limitar acceso a la copia y desactivar notificaciones externas reales. Ejecutar pruebas con datos sintéticos en bases desechables de CI y usar la copia de Neon para ensayar el historial y el volumen reales. Inventariar órdenes, suscripciones, auditorías, sesiones y referencias huérfanas. Para comprobar identidades sin imprimir correos, IDs externos ni grupos individuales, ejecutar en la copia:

   ```sql
   SELECT count(*) AS grupos_duplicados
   FROM (
     SELECT 1 FROM usuarios
     WHERE provider_id IS NOT NULL
     GROUP BY provider, provider_id
     HAVING count(*) > 1
   ) AS grupos;
   ```

4. Desde `backend`, con el mismo commit y dependencias previstos para producción, ejecutar contra el endpoint **de ensayo** `npx --no-install prisma migrate status --config prisma7.config.ts`. Comparar el esquema real de partida con el esperado para las migraciones ya registradas y guardar el resultado. Aplicar `npx --no-install prisma migrate deploy --config prisma7.config.ts`, repetir `migrate status` y ejecutar `npx --no-install prisma migrate diff --config prisma7.config.ts --from-config-datasource --to-schema prisma/schema.prisma --exit-code`. Comparar conteos, relaciones, estado de membresías y pagos e índices. Registrar tiempo de migración y ensayar que la API vigente y la nueva operan con el esquema actualizado. Considerar una ventana breve de mantenimiento si la compatibilidad o el tiempo de DDL exige detener escrituras.
5. En la ventana autorizada repetir el punto de recuperación y el preflight con el hash aprobado. Un único operador aplica `migrate deploy` desde un entorno controlado con `DIRECT_URL` directa de producción. Verificar historial y deriva antes de habilitar nuevas versiones. `migrate deploy` aplica pendientes y el diff es una comprobación independiente. Ante un fallo inspeccionar logs, estado real y transacciones antes de reintentar o evaluar `migrate resolve`. [Prisma migrate deploy](https://docs.prisma.io/docs/cli/migrate/deploy) · [Prisma diagnóstico de migraciones](https://docs.prisma.io/docs/orm/v7/prisma-migrate/workflows/troubleshooting) · [Neon restauración de rama](https://github.com/neondatabase/website/blob/main/content/docs/postgres/backup-restore/branch-restore.md)

## Pull Request y corte

1. Con autorización para publicar la rama local, abrir PR de `fix/production-readiness` a `dev`. Esperar CI completa con los tres checks y revisión. Incorporar el trabajo de Wompi si hay cobros reales, o registrar la decisión de salir sin cobros.
2. Abrir PR de `dev` a `main`. Confirmar los hashes remotos de nuevo, la ascendencia y que los checks se ejecuten en el candidato a producción. Usar **Create a merge commit** para conservar el historial y la ascendencia de `dev`. Mantener el merge pendiente hasta confirmar ensayo, criterios y autorización.
3. Registrar deployments anteriores, configuración por ambiente, responsables y ventana. Coordinar el cambio de ramas de Render y Vercel con control de promoción. Comprobar previamente si cambiar la rama dispara un build. Completar migración autorizada y verificar la API de Render con el frontend vigente. Promover Vercel al dominio, ejecutar el humo y observar errores, sesión, latencia, conexiones y pagos. Restablecer autodespliegue condicionado a checks cuando el corte quede aprobado.

## Humo posterior al despliegue y recuperación

- `GET /` de Render responde 200. En Vercel verificar portada, navegación móvil y llamada `/api/perfil` sin sesión con 401 esperado. Confirmar origen HTTPS y ausencia de redirecciones a localhost.
- Con cuentas de prueba autorizadas, verificar login, reCAPTCHA, registro y correo, recuperación, Google OAuth, renovación de sesión, revocación y logout. Revisar cookies, CORS y códigos 401/403 por rol, sede y origen.
- Verificar rutinas e historial, entrenamiento, progreso, nutrición, catálogo, reseñas, perfil, invitaciones, actividad de sede, reportes y Cloudinary. Si la producción debe permanecer de solo lectura para QA, limitar el humo a flujos de consulta y conservar los escenarios de escritura en ensayo.
- Para pagos, verificar checkout, retorno, evento firmado, rechazos, duplicados y conciliación en Sandbox aislado. Prueba de cobro real solo tras habilitar el alcance y bajo autorización específica. Revisar pagos pendientes y correlacionar IDs sin divulgar datos personales.
- Ante 5xx persistentes, fallos de sesión o incoherencias de datos, detener promociones. Reasignar el deployment estable de Vercel y revertir Render a la última revisión compatible con el esquema aplicado. Verificar que configuraciones y credenciales vigentes permitan ese rollback. Preferir una migración correctiva hacia delante si el esquema quedó actualizado y se puede conservar la información.
- Ante corrupción o migración incompatible, detener escrituras y aislar el incidente. Restaurar primero a una rama separada desde el punto de recuperación o el dump. Validar integridad y cuantificar las escrituras posteriores que se deben recuperar. Conciliar pagos y webhooks antes de reabrir. El cambio de ambas URLs de Render hacia la rama recuperada requiere aprobación del responsable de datos y verificación de RPO/RTO.

No se aplicaron cambios en proveedores ni operaciones sobre producción durante esta auditoría.
