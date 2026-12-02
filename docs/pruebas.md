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

`npm run test:integration` solo necesita **Docker** con el daemon en marcha. No hay que preparar ninguna base ni definir variables.

```bash
cd backend
npm run test:integration
```

### Qué hace cada ejecución

Lo hace `scripts/pruebas/integracion.mjs`:

1. **Genera un identificador de ejecución** (por ejemplo `mx3n7qap-e466a2d0`) y lo imprime en cada línea: `[pruebas <id>]`.
2. **Comprueba las suites.** Los archivos `tests/*.integration.ts` deben coincidir exactamente con las 8 esperadas. Si falta una, o si hay una nueva que el lanzador no conoce, falla y la nombra antes de levantar nada.
3. **Levanta su propio PostgreSQL desechable:** un contenedor `postgres:18` llamado `jjgym-pruebas-<id>`, publicado solo en `127.0.0.1` con un puerto aleatorio y credenciales aleatorias. Espera a que `pg_isready` responda dentro del contenedor y además comprueba la conexión **desde el host** (`SELECT 1` con el mismo Prisma que migra), con hasta 10 intentos separados por 1 s. Así no falla si el reenvío del puerto de Docker tarda. Lo mismo hace con los contenedores de métricas.
4. **Crea dentro una base por suite**, con `CREATE DATABASE` y sin borrar nada antes: `jjgym_session_test`, `jjgym_training_test`, `jjgym_nutrition_test`, `jjgym_imagenes_test`, `jjgym_invitaciones_test`, `jjgym_suscripciones_test` y `jjgym_cuenta_test`. Las deja en zona GMT, como Neon, y les aplica **todas las migraciones del repositorio** con `prisma migrate deploy`.
5. **Ejecuta cada suite por separado** (`--test-concurrency=1`) con su variable `JJGYM_*_TEST_DATABASE`.
6. **Levanta un contenedor propio para cada suite de métricas** (`particular.postgres` y `particular.expansion`), con las etiquetas que exigen (ver `scripts/metricas/README.md`) y nombres con el `<id>`.
7. **Imprime el resumen** y elimina sus contenedores.

### Garantías de aislamiento

- **Nunca se conecta a otro servidor.** Usa solo el PostgreSQL que crea, así que no toca Neon ni ningún PostgreSQL local existente. Una base preexistente con el mismo nombre (por ejemplo `jjgym_imagenes_test` en tu PostgreSQL local) se conserva intacta. `PRUEBAS_PG_URL` ya no se usa: si está definida, solo se muestra un aviso.
- **Los nombres de base son únicos por ejecución.** Las suites validan su nombre fijo, pero cada nombre vive dentro del servidor exclusivo de la ejecución. Dos ejecuciones simultáneas usan contenedores y puertos distintos y no comparten nada.
- **No borra nada al empezar.** Si una base ya existiera en su servidor, lo que no debería pasar porque el contenedor es nuevo, falla con un mensaje claro y no la modifica.
- **Solo elimina lo suyo.** Lleva la lista de los contenedores que creó. Antes de eliminar uno, comprueba que su etiqueta `jjgym.pruebas.ejecucion` coincide con el `<id>`. Las bases desaparecen con su contenedor.

Etiquetas de todos los contenedores de una ejecución:

| Etiqueta | Valor |
| --- | --- |
| `jjgym.pruebas` | `integracion` |
| `jjgym.pruebas.ejecucion` | `<id>` |

Nombres: `jjgym-pruebas-<id>`, `jjgym-pruebas-<id>-metricas` y `jjgym-metricas-expansion-<id>`.

### Comportamiento ante fallos

| Situación | Resultado | Limpieza |
| --- | --- | --- |
| Todo pasa | Código 0 | Elimina sus contenedores |
| Una suite falla, ejecuta cero casos u omite casos (`skip`, `todo` o cancelados) | Código 1. El resumen marca la suite con ✖ y el motivo; las demás suites se ejecutan igual | Elimina sus contenedores |
| Falta una suite esperada, o hay una nueva sin registrar | Código 1 antes de levantar nada | Nada que limpiar |
| Docker no está disponible | Código 1; nombra las 9 suites que no se ejecutaron | Nada que limpiar |
| Falla la creación de una base o una migración | Código 1 con la salida de Prisma | Elimina sus contenedores |
| Interrupción normal: Ctrl+C (`SIGINT`), Ctrl+Break en Windows (`SIGBREAK`), `SIGTERM` o `SIGHUP`, **también durante la preparación** (creación del contenedor, espera, migraciones) | Detiene el paso o la suite en curso. Código 130, 149, 143 o 129 | Elimina sus contenedores, incluido uno que se estuviera creando en ese momento |
| El PostgreSQL no acepta conexiones desde el host tras 10 intentos | Código 1 con el último error de conexión | Elimina sus contenedores |
| **Terminación forzada** (`kill -9`, «Finalizar tarea» o `Stop-Process -Force` en Windows, corte de energía, caída de Docker) | El proceso muere sin limpiar | **Pueden quedar** sus contenedores (hasta 3) con sus bases; ver abajo |

**Restos de una terminación forzada.** Se identifican por etiqueta; ninguna ejecución borra los restos de otra:

```bash
# Contenedores de pruebas que siguen existiendo y la ejecución a la que pertenecen
docker ps -a --filter label=jjgym.pruebas=integracion --format '{{.Names}}  {{.Label "jjgym.pruebas.ejecucion"}}  {{.Status}}'
# Eliminar los de una ejecución concreta (el <id> aparece en su salida y en el nombre)
docker rm -f -v $(docker ps -aq --filter label=jjgym.pruebas.ejecucion=<id>)
```

Antes de borrar todos los de `jjgym.pruebas=integracion`, comprueba que no haya otra ejecución en curso. En GitHub Actions el runner es efímero, así que no quedan restos entre jobs.

### Por qué una interrupción siempre termina con su propio código

Todos los pasos (Docker, Prisma y las suites) son procesos hijo **asíncronos**: el lanzador nunca bloquea su bucle de eventos y atiende la señal al instante. Con Ctrl+C, la terminal también interrumpe al proceso hijo en curso. Si ese hijo termina por una señal, o en Windows con `STATUS_CONTROL_C_EXIT`, el lanzador lo trata como interrupción y no como un fallo. Por eso el código es 130 y no 1, aunque el aviso del hijo llegue antes que la señal.

### Modo de ejecución

Hay **un solo modo**, el completo, y es igual en local y en la CI: las 9 suites son obligatorias y cada una debe ejecutar al menos un caso, sin casos omitidos. El total de casos no se fija: crece cuando una suite agrega pruebas (por ejemplo, el #65 lleva `suscripcionSede` de 18 a 19 casos). No existe un modo reducido. Sin Docker, el comando falla e indica qué suites quedaron sin ejecutar.

Los servicios externos no se contactan:
- **Wompi:** las suites usan un servidor HTTP local que lo simula y llaves `pub_test_…` ficticias.
- **Cloudinary, Google y correo:** usan valores de prueba.

## CI (GitHub Actions)

Workflow «Pruebas». Corre en todo PR hacia `dev`, en cada push a `dev` y a mano (`workflow_dispatch`). No tiene filtros por ruta, para que los checks nunca queden pendientes.

| Check | Qué ejecuta |
| --- | --- |
| `Backend · tipos y unitarias` | `npm ci`, `prisma generate`, `npm run typecheck`, `npm run test:unit` |
| `Backend · integración (PostgreSQL)` | `docker pull postgres:18` y `npm run test:integration`. El lanzador levanta su propio PostgreSQL desechable y exige las 9 suites (sin servicio compartido) |
| `Frontend · unitarias` | `npm ci`, `npm test` |

La CI solo migra sus bases temporales. Las migraciones de Neon las aplica su encargado. Los checks obligatorios de `dev` los configura el equipo después de verlos en verde.

## Fuera de estas suites

- Pruebas de navegador (`frontend/tests/*_browser.py`).
- Pagos reales con Wompi, que siguen siendo solo de Sandbox.
- Pruebas contra Neon.
