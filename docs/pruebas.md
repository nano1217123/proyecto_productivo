# Pruebas reproducibles (ENTG-06)

Los mismos comandos corren en local y en GitHub Actions (`.github/workflows/pruebas.yml`). Todos se ejecutan desde una instalación limpia con `npm ci`.

## Versiones

| Herramienta | Versión | Motivo |
| --- | --- | --- |
| Node.js | **24 (LTS)** | Las suites usan `mock.module` de `node:test` (`--experimental-test-module-mocks`, Node ≥ 22.3) y patrones glob en `node --test`. Verificado con Node 24.16. Los Dockerfiles siguen con `node:20` para la imagen de la app; Node 20 no ejecuta estas suites. |
| PostgreSQL | **18** | Misma versión mayor que Neon (18.x) y que el PostgreSQL local del equipo. En la CI, imagen `postgres:18`. |
| Prisma, tsx, TypeScript | las del lockfile | `npm ci` instala exactamente las versiones de `package-lock.json`. Las migraciones se aplican con el Prisma de `backend/node_modules`. |

## Comandos

### Backend (`cd backend`)

```bash
npm ci
npx prisma generate --config prisma7.config.ts
npm run typecheck          # tsc --noEmit
npm run test:unit          # tests/*.test.ts (no necesita base de datos)
npm test                   # igual que test:unit
npm run test:integration   # tests/*.integration.ts (necesita PostgreSQL; ver abajo)
```

### Frontend (`cd frontend`)

```bash
npm ci
npm test                   # src/**/*.test.mjs
```

`npm test` carga `scripts/cargador-pruebas.mjs`, que registra `tsx` con `tsconfig.test.json`. Así se ejecuta JSX y se resuelve el alias `@/` sin depender del backend ni de configuración local. Next no lee ese archivo.

## Integración (PostgreSQL)

`npm run test:integration` necesita `PRUEBAS_PG_URL`: la URL de administración de un PostgreSQL **desechable en loopback**, con permiso para crear bases. El script se niega a usar cualquier otro host, así que nunca toca Neon.

```bash
# Ejemplo con Docker (credenciales desechables)
docker run -d --rm --name jjgym-pruebas-pg -e POSTGRES_USER=jjgym_ci -e POSTGRES_PASSWORD=ci-desechable-solo-pruebas -p 127.0.0.1:5432:5432 postgres:18
cd backend
PRUEBAS_PG_URL=postgresql://jjgym_ci:ci-desechable-solo-pruebas@127.0.0.1:5432/postgres npm run test:integration
```

En PowerShell: `$env:PRUEBAS_PG_URL = "postgresql://…"; npm run test:integration`.

Qué hace `scripts/pruebas/integracion.mjs`:

1. Para cada suite con base propia, borra y crea su base (`jjgym_session_test`, `jjgym_training_test`, `jjgym_nutrition_test`, `jjgym_imagenes_test`, `jjgym_invitaciones_test` y `jjgym_suscripciones_test`). La deja en zona GMT, como Neon, y aplica **todas las migraciones del repositorio** con `prisma migrate deploy`.
2. Ejecuta cada suite por separado (`--test-concurrency=1`) con su variable `JJGYM_*_TEST_DATABASE`.
3. Para `particular.postgres.integration.ts` y `particular.expansion.integration.ts`, levanta un contenedor `postgres:18` desechable con las etiquetas que exigen (ver `scripts/metricas/README.md`) y lo elimina al terminar. **Necesitan Docker:**
   - Sin Docker, en local se omiten, y el resumen lo indica.
   - Con `PRUEBAS_EXIGIR_DOCKER=1`, como en la CI, faltar Docker es un error.
4. Imprime un resumen por suite. Termina con error si alguna falla o no ejecuta pruebas.

Los servicios externos no se contactan:
- **Wompi:** las suites usan un servidor HTTP local que lo simula y llaves `pub_test_…` ficticias.
- **Cloudinary, Google y correo:** usan valores de prueba.

## CI (GitHub Actions)

Workflow «Pruebas». Corre en todo PR hacia `dev`, en cada push a `dev` y a mano (`workflow_dispatch`). No tiene filtros por ruta, para que los checks nunca queden pendientes.

| Check | Qué ejecuta |
| --- | --- |
| `Backend · tipos y unitarias` | `npm ci`, `prisma generate`, `npm run typecheck`, `npm run test:unit` |
| `Backend · integración (PostgreSQL)` | Servicio `postgres:18` temporal con credenciales desechables; espera a que acepte conexiones; `npm run test:integration` con `PRUEBAS_EXIGIR_DOCKER=1` |
| `Frontend · unitarias` | `npm ci`, `npm test` |

La CI solo migra sus bases temporales. Las migraciones de Neon las aplica su encargado. Los checks obligatorios de `dev` los configura el equipo después de verlos en verde.

## Fuera de estas suites

- Pruebas de navegador (`frontend/tests/*_browser.py`).
- Pagos reales con Wompi, que siguen siendo solo de Sandbox.
- Pruebas contra Neon.
