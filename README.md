# J&J Gym

Aplicación web para clientes, usuarios particulares y administradores de gimnasio. Permite registrar entrenamientos, crear rutinas, consultar el progreso y llevar un registro de nutrición. Los administradores gestionan clientes, invitaciones, membresías, reseñas y reportes por sede.

## Arquitectura

| Directorio | Contenido |
| --- | --- |
| [frontend](frontend/) | Next.js App Router y React. Las páginas llaman a `/api` en el mismo origen y Next.js reenvía las solicitudes a Express. |
| [backend](backend/) | API Express en TypeScript. Prisma 7 conecta con PostgreSQL en Neon. |
| [backend/prisma](backend/prisma/) | Esquema y migraciones de la base de datos. |
| [docs](docs/) | Guías de pruebas, despliegue y módulos. |

## Inicio rápido

Necesitas Node.js 24, npm y una base PostgreSQL de desarrollo aislada. Docker se usa para las pruebas de integración.

Desde la raíz, crea los archivos de entorno a partir de las plantillas si todavía no existen.

```bash
cp -n backend/.env.example backend/.env
cp -n frontend/.env.local.example frontend/.env.local
```

Completa las variables antes de iniciar la aplicación.

| Archivo | Configuración |
| --- | --- |
| [backend/.env.example](backend/.env.example) | `DATABASE_URL` para Prisma Client y `DIRECT_URL` para la CLI, ambas de la misma base de desarrollo. Con Neon, usa la URL con pool para la aplicación y la URL directa para migraciones. El arranque requiere `JWT_SECRET`, las tres variables `GOOGLE_*` y las tres variables `CLOUDINARY_*` de la plantilla. |
| [frontend/.env.local.example](frontend/.env.local.example) | `BACKEND_URL=http://localhost:4000` para desarrollo local. Si usas reCAPTCHA, configura `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` y su secreto correspondiente en el backend. |

Para el correo de verificación y recuperación, configura `RESEND_API_KEY` y un `EMAIL_FROM` autorizado. Mantén los secretos en archivos locales ignorados por Git o en el gestor de secretos del servicio.

En una terminal, instala y arranca el backend. Ejecuta la migración únicamente con las URLs de la base de desarrollo que acabas de preparar.

```bash
cd backend
npm ci
npx --no-install prisma generate --config prisma7.config.ts
npx --no-install prisma migrate deploy --config prisma7.config.ts
npm run dev
```

En otra terminal, desde la raíz del repositorio, inicia el frontend.

```bash
cd frontend
npm ci
npm run dev
```

Abre [la aplicación](http://localhost:3000). La [API](http://localhost:4000/) responde con su estado HTTP en la raíz. Para trabajar con una rama de Neon ya preparada para pruebas, consulta la [guía de desarrollo en ensayo](backend/docs/desarrollo-ensayo.md).

## Pruebas y compilación

| Dónde | Comando | Qué verifica |
| --- | --- | --- |
| `frontend` | `npm test` | Pruebas unitarias. |
| `frontend` | `npm run build` | Compilación de Next.js. |
| `backend` | `npm run typecheck && npm test` | Tipos y pruebas unitarias. |
| `backend` | `npm run build` | Compila TypeScript a `dist/`. |
| `backend` | `npm run test:integration` | Ejecuta las nueve suites de integración contra PostgreSQL desechable creado por el lanzador. Requiere Docker. |

Genera el cliente Prisma antes de compilar o probar el backend. Los mismos checks se ejecutan en GitHub Actions. [Guía de pruebas](docs/pruebas.md)

## Operación y despliegue

El frontend se despliega en Vercel y la API en Render. Configura `BACKEND_URL` como el origen HTTPS del servicio de Render, sin el sufijo `/api`. En Render, usa el dominio público de la web en `CLIENT_ORIGIN` y `FRONTEND_URL`. Registra el callback de Google OAuth en ese mismo dominio bajo `/api/auth/oauth/google/callback`.

Antes de promover una versión, valida el respaldo y las migraciones en una rama de ensayo de Neon. La guía de lanzamiento incluye las variables por servicio, los comandos de compilación, el procedimiento de migración y la recuperación. [Guía de despliegue a producción](docs/despliegue-produccion.md)

Wompi opera en Sandbox. Para el alta de un `super_admin` de desarrollo, consulta el [script de asignación](backend/scripts/asignar-super-admin.ts), limitado a la base local que valida el propio script.

### Cambio de rol y suscripciones personales

El webhook del plan particular actualiza el intento de pago. La vista previa de cuenta muestra `pagos_personales_aprobados` y actualmente permite cambiar de rol. Antes de habilitar el flujo con suscripciones personales activas en una base compartida, hay que definir e implementar qué ocurre con la vigencia o el reembolso al cambiar de rol. Las vigencias por sede están documentadas por separado. [Suscripciones de sede](backend/docs/suscripcion-sede.md)
