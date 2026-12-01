# J&J GYM

Aplicación web para organizar el entrenamiento personal y gestionar la relación entre clientes y sedes de gimnasio. Reúne catálogo de ejercicios, planificación, registro e historial de sesiones, nutrición, progreso, reseñas, gestión de clientes, reportes y pagos. Su valor operativo está en reutilizar el registro personal para planificar y medir avances, y en dar a cada administrador acceso a las sedes que tiene asignadas.

**Actualización** · 28 de noviembre de 2026. **Base analizada** · `feature/ui-ux-enhancements`, commit `9e0597833e5fe74c1d463c286c7297b8f2a98490`. **Rama documental** · `docs/comprehensive-project-documentation`.

## Contenido

1. [Alcance y estado](#1-alcance-y-estado)
2. [Tecnologías](#2-tecnologías)
3. [Arquitectura](#3-arquitectura)
4. [Frontend](#4-frontend)
5. [Backend](#5-backend)
6. [Módulos y pantallas](#6-módulos-y-pantallas)
7. [Roles y seguridad](#7-roles-y-seguridad)
8. [API REST](#8-api-rest)
9. [Datos y migraciones](#9-datos-y-migraciones)
10. [Diseño y accesibilidad](#10-diseño-y-accesibilidad)
11. [Navegación](#11-navegación)
12. [Reglas, requisitos y trazabilidad](#12-reglas-requisitos-y-trazabilidad)
13. [Integraciones y operación](#13-integraciones-y-operación)
14. [Pruebas y hallazgos](#14-pruebas-y-hallazgos)
15. [Glosario](#15-glosario)

## 1. Alcance y estado

La auditoría original corresponde a `9e05978`. La rama documental incorpora además `origin/dev` hasta `1a40a3bab32967ea0fdc7f0b676bea26905e27d9`. La sección 1.1 describe los cambios que amplían o sustituyen los contratos originales. Los resultados de pruebas citados en la sección 14 corresponden a la auditoría original.

### 1.1 Cambios incorporados desde dev

| Área | Comportamiento vigente después de la integración | Evidencia |
| --- | --- | --- |
| Pago y renovación de sede | Wompi Sandbox es el entorno documentado para ensayo. Una aprobación verificada activa, reactiva o renueva un mes calendario de la sede asociada al intento. La renovación anticipada empieza al vencimiento vigente. Se conserva el día de corte en America/Bogota y se ajusta al último día de los meses más cortos. El plan particular conserva pendiente la regla de vigencia. | [Suscripción de sede](backend/docs/suscripcion-sede.md), [regla de fechas](backend/src/lib/suscripcionSede.ts) |
| Integridad de la vigencia | El período se concede en la misma transacción que la aprobación. Hay unicidad por pago y por sede/fecha de inicio. Una segunda aprobación para la misma referencia queda para revisión. El estado de sede vencida es informativo. | [Repositorio](backend/src/repositories/pagos.repository.ts), [migración](backend/prisma/migrations/20261202120000_suscripciones_sede/migration.sql) |
| Resultado de pago | Consulta y concilia el mismo intento. La interfaz ofrece iniciar otro solo cuando la conciliación con Wompi lo permite mediante `puede_reintentar`. Si el estado es incierto o pendiente, ofrece consultar de nuevo o volver. | [Resultado](frontend/src/features/payments/views/PaymentResultPage.jsx), [contrato](backend/docs/suscripcion-sede.md#página-de-resultado) |
| Simulación de pagos | `GET /api/pagos/simulacion` comprueba disponibilidad y `POST /api/pagos/simulacion/aprobar` crea un intento de prueba para una sede o reprocesa una referencia simulada. Exclusiva de `super_admin`, con `PAGOS_SIMULACION=true`, Sandbox y base aislada admitida. Reprocesar el mismo intento conserva el período concedido. Sin interfaz: el admin paga sus sedes con Wompi Sandbox desde Inicio → Suscripción. | [Rutas](backend/src/routes/pagos.routes.ts), [guardas del entorno](backend/src/lib/pagosSimulacion.ts), [pruebas de integración](backend/tests/suscripcionSede.integration.ts) |
| Administración de imágenes | El selector permite buscar ejercicios. `DELETE /api/ejercicios/:id/imagen` recibe `imagenActual`, exige admin o superadmin (el catálogo es global: el cambio se ve en todas las sedes) y actualiza la asociación solo si coincide. Devuelve 200 con `imagenUrl: null`, o 409 con la asociación vigente. El panel usa un SVG predeterminado para ausencia o error de carga. Se conserva el archivo remoto y el snapshot del historial. | [Contrato](backend/docs/quitar-imagen-ejercicio.md), [pestaña](frontend/src/features/admin/components/ImagesTab.jsx) |
| Sesión y acceso directo | La protección del dashboard y el login preservan el destino mediante un retorno validado. | [Validador de destino](frontend/src/features/auth/returnTo.js), [guard](frontend/src/features/auth/components/RequireSession.jsx) |
| Reportes y reseñas | El centro de reportes deja Membresías en solo lectura para el super_admin; el admin paga y consulta sus sedes en Inicio → Suscripción y usa estilos propios. Los cambios de composición de reseñas evitan paneles de moderación duplicados. Los contratos de exportación personal se detallan en su documento versionado. | [Centro](frontend/src/features/reports/CentroReportes.jsx), [CSS](frontend/src/features/reports/reports.css), [reseñas](frontend/src/features/reviews/views/ReviewsPage.jsx), [exportación](backend/docs/reportes-personales.md) |

Los identificadores RF-013 y RN-012 del documento específico de suscripción pertenecen a su propia nomenclatura. En la matriz reconstruida de este README, el pago se vincula a MOD-11, RF-021 y RN-009; la baja de imagen amplía MOD-05, RF-010 y RN-004. Las integraciones con Wompi Sandbox por HTTPS siguen pendientes de verificación extremo a extremo según la guía de suscripción.

#### Datos agregados por la migración de suscripción

El esquema integrado contiene 28 modelos. Además de las tres tablas siguientes, `pagos_intentos` incorpora `ambiente` y la unicidad compuesta de ID, sede y plan para las FKs de vigencia. No se ejecutó la migración durante la resolución.


**`suscripciones_sede`**. [Modelo Prisma](backend/prisma/schema.prisma#L448).

```prisma
model SuscripcionSede {
  gymSlug       String    @id @map("gym_slug") @db.VarChar(64)
  vigenteHasta  DateTime? @map("vigente_hasta") @db.Timestamptz(6)
  diaCorte      Int?      @map("dia_corte") @db.SmallInt
  ultimoPagoId  String?   @map("ultimo_pago_id") @db.Uuid
  creadoEn      DateTime  @default(now()) @map("creado_en") @db.Timestamptz(6)
  actualizadoEn DateTime  @default(now()) @updatedAt @map("actualizado_en") @db.Timestamptz(6)
  ultimoPago PagoIntento?            @relation(fields: [ultimoPagoId], references: [id], onDelete: Restrict, map: "suscripciones_sede_ultimo_pago_id_fkey")
  periodos   SuscripcionSedePeriodo[]
  @@map("suscripciones_sede")
}
```

**`suscripciones_sede_periodos`**. [Modelo Prisma](backend/prisma/schema.prisma#L466).

```prisma
model SuscripcionSedePeriodo {
  id                 String   @id @db.Uuid
  gymSlug            String   @map("gym_slug") @db.VarChar(64)
  plan               String   @default("suscripcion_sede") @db.VarChar(40)
  pagoId             String   @unique(map: "suscripciones_sede_periodos_pago_id_key") @map("pago_id") @db.Uuid
  wompiTransaccionId String   @map("wompi_transaccion_id") @db.VarChar(64)
  tipo               String   @db.VarChar(20)
  aprobadoEn         DateTime @map("aprobado_en") @db.Timestamptz(6)
  desde              DateTime @db.Timestamptz(6)
  hasta              DateTime @db.Timestamptz(6)
  creadoEn           DateTime @default(now()) @map("creado_en") @db.Timestamptz(6)
  pago        PagoIntento     @relation(fields: [pagoId, gymSlug, plan], references: [id, gymSlug, plan], onDelete: Restrict, map: "suscripciones_sede_periodos_pago_fkey")
  suscripcion SuscripcionSede @relation(fields: [gymSlug], references: [gymSlug], onDelete: Restrict, map: "suscripciones_sede_periodos_gym_slug_fkey")
  @@unique([gymSlug, desde], map: "suscripciones_sede_periodos_gym_slug_desde_key")
  @@index([gymSlug, hasta], map: "suscripciones_sede_periodos_gym_slug_hasta_idx")
  @@map("suscripciones_sede_periodos")
}
```

**`pagos_transacciones_revision`**. [Modelo Prisma](backend/prisma/schema.prisma#L489).

```prisma
model PagoTransaccionRevision {
  id                    String   @id @db.Uuid
  pagoId                String   @map("pago_id") @db.Uuid
  wompiTransaccionId    String   @map("wompi_transaccion_id") @db.VarChar(64)
  transaccionAplicadaId String?  @map("transaccion_aplicada_id") @db.VarChar(64)
  motivo                String   @db.VarChar(40)
  origen                String   @db.VarChar(40)
  detectadoEn           DateTime @default(now()) @map("detectado_en") @db.Timestamptz(6)
  pago PagoIntento @relation(fields: [pagoId], references: [id], onDelete: Restrict, map: "pagos_transacciones_revision_pago_id_fkey")
  @@unique([pagoId, wompiTransaccionId], map: "pagos_transacciones_revision_pago_id_wompi_transaccion_id_key")
  @@map("pagos_transacciones_revision")
}
```

El público incluye visitantes que evalúan el producto, personas que entrenan por cuenta propia, clientes vinculados, operadores de sede y supervisores globales. El código permite recorrer desde el registro hasta la gestión de actividad personal y las operaciones administrativas acotadas. La disponibilidad de Neon, correo, OAuth, imágenes y pagos depende del entorno y de los servicios configurados.

| Estado | Interpretación |
| --- | --- |
| Implementado | Cadena de entrada, procesamiento y respuesta localizable en el código. |
| Parcialmente implementado | Cadena funcional para un subconjunto o con una discontinuidad comprobable. |
| No implementado | No se encontró una cadena funcional en el alcance inspeccionado. |
| Simulado | Entrada, datos o salida de demostración sin persistencia operativa del flujo. |
| Obsoleto | Artefacto histórico, componente sin montaje o compatibilidad retirada del flujo primario. |
| No verificable | Resultado dependiente de infraestructura, cuentas o evidencias externas a la revisión. |

Las referencias a archivos indican verificación por lectura. Los resultados de comandos se marcan como ejecución o pruebas. Las conclusiones sobre estructura, impacto y prioridades son inferencias. Se mantiene pendiente comprobar producción, la base desplegada, la entrega de correo y el procesamiento de transacciones reales. El README reconstruye artefactos académicos contemporáneos a esta revisión.

## 2. Tecnologías

El apéndice de esta sección enumera las dependencias directas con versiones resueltas por lockfile. Los manifiestos declaran rangos y los Dockerfiles especifican Node 20 Alpine. Los comandos de comprobación de esta revisión usaron Node 24.22.3 y npm 11.19.1.

| Área | Tecnología y función | Evidencia |
| --- | --- | --- |
| Web | JavaScript, JSX, React, Next.js App Router; SSR para estructura pública, componentes cliente para interacción | [App Router](frontend/src/app), [manifiesto](frontend/package.json) |
| Estado | React Context para identidad, hooks y modelos locales por dominio; formularios controlados y validación nativa/manual | [AuthContext](frontend/src/features/auth/context/AuthContext.jsx), [hooks](frontend/src/features/auth/hooks) |
| Estilos | CSS plano, custom properties, flex, grid, media queries y estilos en línea. Barlow y Barlow Condensed, SVG propios, WebP | [global](frontend/src/app/globals.css), [landing](frontend/src/features/landing), [public](frontend/public) |
| Visualización | Recharts para interfaces gráficas importadas por el frontend; tablas, barras y SVG propios complementan la visualización | [progreso](frontend/src/features/progress), [manifiesto](frontend/package.json) |
| Transporte | Fetch y reescritura de Next hacia Express; cookies, renovación y reintento en cliente HTTP | [config](frontend/next.config.js), [cliente HTTP](frontend/src/lib/api) |
| API | TypeScript ESM, Express, JSON, multipart y descargas; TypeScript compila a `dist`, tsx ejecuta desarrollo y pruebas | [backend](backend/package.json), [tsconfig](backend/tsconfig.json) |
| Persistencia | PostgreSQL, Neon, Prisma y adaptador Neon; SQL complementario para integridad y consultas | [Prisma](backend/prisma), [conexión](backend/src/lib/prisma.ts) |
| Seguridad | Helmet, CORS, JWT, bcryptjs, cookie-parser, express-rate-limit, Zod y validadores manuales | [middleware](backend/src/middleware), [validadores](backend/src/validator) |
| Integraciones | Google, Resend, reCAPTCHA, Cloudinary y Wompi mediante SDK o HTTP según proveedor | [bibliotecas](backend/src/lib), [servicios](backend/src/service) |
| Reportes | PDFKit y Noto Sans; generación CSV y PDF en backend. csv-parse también está declarado para importación | [reportes](backend/docs), [scripts](backend/scripts) |
| Operación | Git, npm, Docker y configuración condicional de Vercel. Supabase figura en restos históricos | [Docker web](frontend/Dockerfile), [Docker API](backend/Dockerfile), [legacy](docs/legacy) |
| Pruebas | Node test runner, tsx e integraciones PostgreSQL; scripts de navegador Python | [API](backend/tests), [navegador](frontend/tests) |

### 2.1 Dependencias directas

| Paquete | Dependencia | Rango | Versión resuelta | Ámbito |
| --- | --- | --- | --- | --- |
| frontend | `next` | `^16.3.3` | `16.4.6` | Ejecución |
| frontend | `react` | `^19.2.8` | `19.2.8` | Ejecución |
| frontend | `react-dom` | `^19.2.8` | `19.2.8` | Ejecución |
| frontend | `recharts` | `^3.10.1` | `3.10.1` | Ejecución |
| backend | `@fontsource/noto-sans` | `^5.3.0` | `5.3.0` | Ejecución |
| backend | `@prisma/adapter-neon` | `^7.10.0` | `7.10.0` | Ejecución |
| backend | `@prisma/client` | `^7.10.0` | `7.10.0` | Ejecución |
| backend | `bcryptjs` | `^3.0.3` | `3.0.3` | Ejecución |
| backend | `cloudinary` | `^2.11.0` | `2.11.0` | Ejecución |
| backend | `cookie-parser` | `^1.4.7` | `1.4.7` | Ejecución |
| backend | `cors` | `^2.8.5` | `2.8.6` | Ejecución |
| backend | `csv-parse` | `^7.0.3` | `7.0.3` | Ejecución |
| backend | `dotenv` | `^16.4.5` | `16.6.1` | Ejecución |
| backend | `express` | `^4.19.2` | `4.22.3` | Ejecución |
| backend | `express-rate-limit` | `^8.6.2` | `8.6.2` | Ejecución |
| backend | `helmet` | `^8.3.0` | `8.3.0` | Ejecución |
| backend | `jsonwebtoken` | `^9.0.3` | `9.0.3` | Ejecución |
| backend | `multer` | `^2.4.0` | `2.5.0` | Ejecución |
| backend | `pdfkit` | `^0.21.0` | `0.21.0` | Ejecución |
| backend | `uuid` | `^14.0.3` | `14.0.3` | Ejecución |
| backend | `zod` | `^4.6.7` | `4.6.7` | Ejecución |
| backend | `@types/bcryptjs` | `^2.4.6` | `2.4.6` | Desarrollo |
| backend | `@types/cookie-parser` | `^1.4.10` | `1.4.10` | Desarrollo |
| backend | `@types/cors` | `^2.8.19` | `2.8.19` | Desarrollo |
| backend | `@types/express` | `^4.17.25` | `4.17.25` | Desarrollo |
| backend | `@types/jsonwebtoken` | `^9.0.10` | `9.0.10` | Desarrollo |
| backend | `@types/multer` | `^2.3.0` | `2.3.0` | Desarrollo |
| backend | `@types/node` | `^26.6.5` | `26.6.5` | Desarrollo |
| backend | `@types/pdfkit` | `^0.17.7` | `0.17.7` | Desarrollo |
| backend | `@types/uuid` | `^10.0.0` | `10.0.0` | Desarrollo |
| backend | `prisma` | `^7.10.0` | `7.10.1` | Desarrollo |
| backend | `tsx` | `^4.23.15` | `4.23.15` | Desarrollo |
| backend | `typescript` | `^7.0.2` | `7.0.2` | Desarrollo |

## 3. Arquitectura

SPA con navegación de Next y renderizado servidor donde corresponde, conectada a un monolito modular Express. El backend usa capas de ruta, controlador, servicio y repositorio en dominios como autenticación y pagos. Nutrición agrupa catálogo, servicio y repositorio bajo su propio directorio; progreso conecta handlers de ruta con repositorios. No hay evidencia de una frontera de dominio uniforme que aísle Prisma de todas las operaciones. Roles, sedes y usuarios son dependencias transversales. El dominio se comparte por contratos HTTP y algunas representaciones públicas duplicadas.

```mermaid
flowchart LR
    U[Navegador] --> N[Next.js y proxy]
    N --> E[Express API]
    E --> R[Servicios y repositorios]
    R --> P[(PostgreSQL en Neon)]
    E --> G[Google OAuth y reCAPTCHA]
    E --> M[Resend]
    E --> C[Cloudinary]
    E --> W[API Wompi]
    U --> Q[Checkout Wompi]
    Q --> W
    W -->|Webhook| E
```

```mermaid
sequenceDiagram
    actor U as Navegador
    participant N as Next.js
    participant E as Express
    participant H as Handler y servicio
    participant D as Prisma y PostgreSQL
    U->>N: Fetch al origen web
    N->>E: Reescritura /api con cookies
    E->>E: Helmet, CORS, parser, identidad, permisos y validación
    E->>H: Entrada validada o contexto de solicitud
    H->>D: Consulta o transacción si corresponde
    D-->>H: Resultado
    H-->>U: JSON, archivo, redirección o error HTTP
```

## 4. Frontend

`src/app/layout.jsx` carga los estilos y el contexto. El grupo `(auth)` organiza las páginas públicas sin prefijo. El layout de dashboard usa `RequireSession` y navegación dependiente del perfil. `DashboardRoute` alterna la experiencia personal y administrativa. `src/proxy.js` consulta el perfil para redirigir desde login o registro si hay sesión. Los wrappers del App Router construyen la URL; vistas y hooks cargan datos, muestran estados y delegan las mutaciones a módulos API. No hay un store global aparte del contexto de identidad.

| Capa | Responsabilidad |
| --- | --- |
| `app` | Rutas, layouts, metadata, composición de pantallas y CSS global. |
| `components/ui` | AuthInput, indicadores/skeletons y ModeBadge. |
| `features/*/views` | Pantallas y composición por dominio, incluidos formularios de acciones. |
| `features/*/components` | Piezas reutilizadas dentro de un dominio, como selector de ejercicios, historial, gráficos y modales. |
| `features/*/hooks` y modelos | Estado de formulario, temporizadores, coordinación de solicitudes, transformación, filtros y validaciones. |
| `features/*/api`, `lib/api` | Contratos HTTP por dominio, JSON, descargas, sesión y errores. |
| `public` | Fotografías y fuentes de landing; iconos y recursos servidos por URL. |

Ejemplo de composición: el historial monta `TrainingHistoryPage`, usa `useTrainingHistory` y `historyApi`, presenta calendario/lista/detalle y dispara mutaciones desde edición o repetición. El cliente HTTP usa rutas relativas y la API de historial limita los datos a su propietario. Cargas, estados vacíos, errores y acciones dependen del dominio y se describen en el inventario.

<details>
<summary>Árbol completo de archivos versionados</summary>

```text
frontend/
├── .dockerignore
├── .env.local.example
├── Dockerfile
├── jsconfig.json
├── next.config.js
├── package-lock.json
├── package.json
├── public/
│   ├── landing/
│   │   ├── barlow-OFL.txt
│   │   ├── barlow-condensed-800.woff2
│   │   ├── belen.webp
│   │   ├── cta-entrenamiento-1440.webp
│   │   ├── cta-entrenamiento-640.webp
│   │   ├── deportistas-640.webp
│   │   ├── deportistas-960.webp
│   │   ├── entrenamiento.webp
│   │   ├── hero-product.webp
│   │   ├── hero-small.webp
│   │   ├── hero.webp
│   │   ├── icon.svg
│   │   ├── inicio.webp
│   │   ├── laureles.webp
│   │   ├── nutricion.webp
│   │   ├── owners.webp
│   │   ├── poblado.webp
│   │   ├── progreso.webp
│   │   └── rutinas.webp
│   └── nutrition/
│       └── foods.webp
├── scripts/
│   └── dev.mjs
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── forgot-password/
│   │   │   │   └── page.jsx
│   │   │   ├── layout.jsx
│   │   │   ├── login/
│   │   │   │   └── page.jsx
│   │   │   ├── register/
│   │   │   │   └── page.jsx
│   │   │   ├── reset-password/
│   │   │   │   └── page.jsx
│   │   │   └── verify-otp/
│   │   │       ├── layout.jsx
│   │   │       └── page.jsx
│   │   ├── auth/
│   │   │   ├── callback/
│   │   │   │   └── page.jsx
│   │   │   └── layout.jsx
│   │   ├── dashboard/
│   │   │   ├── ejercicios/
│   │   │   │   ├── [grupo]/
│   │   │   │   │   └── page.jsx
│   │   │   │   └── page.jsx
│   │   │   ├── entrenamientos/
│   │   │   │   ├── historial/
│   │   │   │   │   └── page.jsx
│   │   │   │   ├── page.jsx
│   │   │   │   └── progreso/
│   │   │   │       └── page.jsx
│   │   │   ├── layout.jsx
│   │   │   ├── nutricion/
│   │   │   │   └── page.jsx
│   │   │   ├── page.jsx
│   │   │   ├── pagos/
│   │   │   │   ├── page.jsx
│   │   │   │   └── resultado/
│   │   │   │       └── page.jsx
│   │   │   ├── particular/
│   │   │   │   └── page.jsx
│   │   │   ├── reportes/
│   │   │   │   └── page.jsx
│   │   │   ├── resenas/
│   │   │   │   └── page.jsx
│   │   │   └── rutinas/
│   │   │       ├── [id]/
│   │   │       │   ├── editar/
│   │   │       │   │   └── page.jsx
│   │   │       │   └── page.jsx
│   │   │       ├── nueva/
│   │   │       │   └── page.jsx
│   │   │       └── page.jsx
│   │   ├── globals.css
│   │   ├── layout.jsx
│   │   └── page.jsx
│   ├── components/
│   │   └── ui/
│   │       ├── AuthInput.jsx
│   │       ├── ModeBadge.jsx
│   │       └── Skeleton.jsx
│   ├── features/
│   │   ├── admin/
│   │   │   ├── api/
│   │   │   │   └── adminApi.js
│   │   │   ├── components/
│   │   │   │   ├── AdminHeader.jsx
│   │   │   │   ├── AdminTabs.jsx
│   │   │   │   ├── BuscarCuenta.jsx
│   │   │   │   ├── ClientesSedeTab.jsx
│   │   │   │   ├── CommunicationTab.jsx
│   │   │   │   ├── ConfigTab.jsx
│   │   │   │   ├── CreateAdminTab.jsx
│   │   │   │   ├── ImagesTab.jsx
│   │   │   │   ├── NoDisponible.jsx
│   │   │   │   └── SubscriptionTab.jsx
│   │   │   ├── hooks/
│   │   │   │   ├── useAdminDashboard.js
│   │   │   │   ├── useImageAssignment.js
│   │   │   │   └── useImageAssignment.test.mjs
│   │   │   ├── lib/
│   │   │   │   └── adminTabs.js
│   │   │   └── views/
│   │   │       └── AdminDashboardPage.jsx
│   │   ├── auth/
│   │   │   ├── api/
│   │   │   │   ├── authApi.js
│   │   │   │   └── recaptcha.js
│   │   │   ├── components/
│   │   │   │   ├── RecaptchaScript.jsx
│   │   │   │   └── RequireSession.jsx
│   │   │   ├── context/
│   │   │   │   └── AuthContext.jsx
│   │   │   ├── hooks/
│   │   │   │   ├── useAuthForm.js
│   │   │   │   └── useRegisterForm.js
│   │   │   └── views/
│   │   │       ├── AuthCallbackPage.jsx
│   │   │       ├── ForgotPasswordPage.jsx
│   │   │       ├── LoginPage.jsx
│   │   │       ├── RegisterPage.jsx
│   │   │       ├── ResetPasswordPage.jsx
│   │   │       └── VerifyOtpPage.jsx
│   │   ├── dashboard/
│   │   │   ├── components/
│   │   │   │   ├── HomeActivity.jsx
│   │   │   │   ├── HomePanel.jsx
│   │   │   │   ├── HomeSummaries.jsx
│   │   │   │   └── HomeTraining.jsx
│   │   │   ├── homeModel.js
│   │   │   ├── homeModel.test.mjs
│   │   │   └── views/
│   │   │       ├── DashboardNavigation.jsx
│   │   │       ├── DashboardPage.jsx
│   │   │       ├── DashboardRoute.jsx
│   │   │       ├── dashboard-navigation.css
│   │   │       └── home.css
│   │   ├── exercises/
│   │   │   ├── api/
│   │   │   │   └── exercisesApi.js
│   │   │   ├── components/
│   │   │   │   └── BodyMuscleDiagram.jsx
│   │   │   ├── hooks/
│   │   │   │   └── useExerciseImages.js
│   │   │   ├── lib/
│   │   │   │   ├── muscleGroups.js
│   │   │   │   ├── muscleMap.js
│   │   │   │   └── slugify.js
│   │   │   └── views/
│   │   │       ├── ExerciseGroupPage.jsx
│   │   │       └── ExercisesPage.jsx
│   │   ├── landing/
│   │   │   ├── bmi-calculator.jsx
│   │   │   ├── commercial.jsx
│   │   │   ├── content.mjs
│   │   │   ├── elements.jsx
│   │   │   ├── intro.jsx
│   │   │   ├── landing.css
│   │   │   ├── landingContent.test.mjs
│   │   │   ├── mobile-menu.jsx
│   │   │   ├── product.jsx
│   │   │   └── showcase.jsx
│   │   ├── nutrition/
│   │   │   ├── api/
│   │   │   │   └── nutritionApi.js
│   │   │   ├── components/
│   │   │   │   ├── FoodCatalog.jsx
│   │   │   │   ├── FoodDialogs.jsx
│   │   │   │   ├── FoodImage.jsx
│   │   │   │   ├── History.jsx
│   │   │   │   ├── NutritionOverview.jsx
│   │   │   │   ├── ProfileForm.jsx
│   │   │   │   ├── ProgressNutrition.jsx
│   │   │   │   └── labels.js
│   │   │   ├── hooks/
│   │   │   │   └── useNutritionData.js
│   │   │   └── views/
│   │   │       ├── NutritionPage.jsx
│   │   │       └── nutrition.css
│   │   ├── particular/
│   │   │   ├── api/
│   │   │   │   └── particularApi.js
│   │   │   ├── components/
│   │   │   │   ├── DailyMetricsConflict.jsx
│   │   │   │   └── DailyTrackerWidget.jsx
│   │   │   ├── hooks/
│   │   │   │   ├── useDailyMetrics.js
│   │   │   │   └── useDailyMetrics.test.mjs
│   │   │   └── views/
│   │   │       └── ParticularDashboardPage.jsx
│   │   ├── payments/
│   │   │   ├── api/
│   │   │   │   └── paymentsApi.js
│   │   │   ├── components/
│   │   │   │   ├── PaymentOptions.jsx
│   │   │   │   └── SubscriptionCard.jsx
│   │   │   ├── lib/
│   │   │   │   ├── estilos.js
│   │   │   │   └── payments.js
│   │   │   └── views/
│   │   │       ├── PaymentResultPage.jsx
│   │   │       └── PaymentsPage.jsx
│   │   ├── progress/
│   │   │   ├── BodyProgress.jsx
│   │   │   ├── LegacyProgressRoute.jsx
│   │   │   ├── ProgressChart.jsx
│   │   │   ├── ProgressPage.jsx
│   │   │   ├── SportProgress.jsx
│   │   │   ├── progress.css
│   │   │   └── progressApi.js
│   │   ├── reports/
│   │   │   ├── CentroReportes.jsx
│   │   │   ├── ReportActions.jsx
│   │   │   ├── reportAccess.js
│   │   │   └── reportCenter.test.mjs
│   │   ├── reviews/
│   │   │   ├── api/
│   │   │   │   ├── reviewsApi.js
│   │   │   │   ├── reviewsReportApi.js
│   │   │   │   └── reviewsReportApi.test.mjs
│   │   │   ├── components/
│   │   │   │   ├── ColaModeracion.jsx
│   │   │   │   ├── DenunciarResena.jsx
│   │   │   │   ├── MisResenas.jsx
│   │   │   │   ├── RespuestaOficial.jsx
│   │   │   │   ├── ResumenResenas.jsx
│   │   │   │   ├── ReviewsReportTab.jsx
│   │   │   │   ├── ReviewsReportTab.test.mjs
│   │   │   │   └── VotoUtil.jsx
│   │   │   └── views/
│   │   │       ├── ReviewsPage.jsx
│   │   │       └── ReviewsPage.test.mjs
│   │   ├── routines/
│   │   │   ├── api/
│   │   │   │   └── routinesApi.js
│   │   │   ├── components/
│   │   │   │   ├── RoutineCard.jsx
│   │   │   │   ├── RoutineExercise.jsx
│   │   │   │   └── RoutineExercisePicker.jsx
│   │   │   ├── hooks/
│   │   │   │   ├── useRoutineActions.js
│   │   │   │   └── useRoutineForm.js
│   │   │   ├── routineModel.js
│   │   │   └── views/
│   │   │       ├── RoutineDetailPage.jsx
│   │   │       ├── RoutineFormPage.jsx
│   │   │       ├── RoutineListPage.jsx
│   │   │       └── routines.css
│   │   ├── sedes/
│   │   │   ├── api/
│   │   │   │   └── sedesApi.js
│   │   │   └── hooks/
│   │   │       └── useSedes.js
│   │   └── training/
│   │       ├── api/
│   │       │   ├── historyApi.js
│   │       │   ├── reportesPersonalesApi.js
│   │       │   ├── reportesPersonalesApi.test.mjs
│   │       │   └── trainingApi.js
│   │       ├── components/
│   │       │   ├── ActiveTraining.jsx
│   │       │   ├── HistoryCalendar.jsx
│   │       │   ├── HistoryComparison.jsx
│   │       │   ├── HistoryDetail.jsx
│   │       │   ├── HistoryEditor.jsx
│   │       │   ├── HistoryList.jsx
│   │       │   ├── ReportesPersonales.jsx
│   │       │   ├── SetRow.jsx
│   │       │   ├── TrainingCatalogDialog.jsx
│   │       │   ├── TrainingExerciseCard.jsx
│   │       │   ├── TrainingExercisePicker.jsx
│   │       │   └── TrainingHistoryList.jsx
│   │       ├── hooks/
│   │       │   ├── historyDates.js
│   │       │   ├── historyDates.test.mjs
│   │       │   ├── trainingSessionModel.js
│   │       │   ├── trainingSessionModel.test.mjs
│   │       │   ├── trainingUnits.js
│   │       │   ├── useActiveTraining.js
│   │       │   ├── useHistoryRequest.js
│   │       │   ├── useRestTimer.js
│   │       │   ├── useTrainingHistory.js
│   │       │   ├── useTrainingHistory.test.mjs
│   │       │   ├── useTrainingSession.js
│   │       │   ├── validarSeries.js
│   │       │   └── validarSeries.test.mjs
│   │       └── views/
│   │           ├── TrainingHistoryPage.jsx
│   │           ├── TrainingPage.jsx
│   │           ├── TrainingProgressPage.jsx
│   │           ├── history.css
│   │           └── training.css
│   ├── lib/
│   │   ├── api/
│   │   │   ├── httpClient.js
│   │   │   ├── sessionFetch.js
│   │   │   └── sessionFetch.test.mjs
│   │   └── bmi.js
│   └── proxy.js
└── tests/
    ├── home_browser.py
    ├── landing_browser.py
    ├── nutrition_browser.py
    └── training_browser.py
```

</details>

## 5. Backend

`server.ts` carga configuración, inicia el listener y habilita depuración de moderación según entorno. `app.ts` monta la app reutilizable. `routes/index.ts` registra los routers. Helmet y CORS se ejecutan antes de parsear JSON (64 KB en sesión activa, 10 KB general) y cookies. La ruta aplica autenticación, autorización, cuotas y validadores según contrato. Los controladores traducen datos y códigos HTTP, los servicios coordinan reglas y los repositorios encapsulan operaciones. `AppError` y el middleware final normalizan respuestas; hay handlers privados adicionales para nutrición y progreso. `types` da contratos TypeScript y amplía Express con identidad. Las interfaces de entrada conviven con validación manual y Zod; no hay directorio DTO uniforme. `dev` y `scripts` cubren ensayo y tareas de operación separadas del servicio normal.

<details>
<summary>Árbol completo de archivos versionados</summary>

```text
backend/
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── docs/
│   ├── auditoria-reportes.md
│   ├── desarrollo-ensayo.md
│   ├── historial-entrenamientos.md
│   ├── mi-nutricion.md
│   ├── mis-rutinas.md
│   ├── registro-entrenamiento.md
│   ├── reportes-membresias.md
│   ├── reportes-personales.md
│   ├── reportes-resenas.md
│   └── resenas-propias.md
├── package-lock.json
├── package.json
├── prisma/
│   ├── migrations/
│   │   ├── 20261009234309_init/
│   │   │   └── migration.sql
│   │   ├── 20261015015208_login_refresh_tokens/
│   │   │   └── migration.sql
│   │   ├── 20261119090000_add_resenas/
│   │   │   └── migration.sql
│   │   ├── 20261120170000_add_uuid_v7/
│   │   │   └── migration.sql
│   │   ├── 20261122000000_sync_drift/
│   │   │   └── migration.sql
│   │   ├── 20261123120000_pagos_wompi/
│   │   │   └── migration.sql
│   │   ├── 20261124090000_pagos_precio_usd/
│   │   │   └── migration.sql
│   │   ├── 20261124150000_pagos_webhook_wompi/
│   │   │   └── migration.sql
│   │   ├── 20261124200000_roles_sedes_auditoria/
│   │   │   └── migration.sql
│   │   ├── 20261125120000_metricas_dia_local_nullable/
│   │   │   └── migration.sql
│   │   ├── 20261127120000_agregar_auditoria_reportes/
│   │   │   └── migration.sql
│   │   ├── 20261128090000_training_session/
│   │   │   └── migration.sql
│   │   ├── 20261128100000_routine_training_plan/
│   │   │   └── migration.sql
│   │   ├── 20261128110000_routines_redesign/
│   │   │   └── migration.sql
│   │   ├── 20261129100000_nutrition/
│   │   │   └── migration.sql
│   │   ├── 20261129110000_respuestas_resenas/
│   │   │   └── migration.sql
│   │   ├── 20261129120000_votos_utiles_resenas/
│   │   │   └── migration.sql
│   │   ├── 20261129130000_moderacion_resenas/
│   │   │   └── migration.sql
│   │   ├── 20261130100000_training_history/
│   │   │   └── migration.sql
│   │   ├── 20261201120000_progress_tracking/
│   │   │   └── migration.sql
│   │   └── migration_lock.toml
│   └── schema.prisma
├── prisma7.config.ts
├── scripts/
│   ├── asignar-super-admin.ts
│   ├── dev.mjs
│   ├── metricas/
│   │   ├── README.md
│   │   ├── archivar-duplicados.sql
│   │   └── diagnostico.sql
│   └── migrate-ejercicios.ts
├── src/
│   ├── app.ts
│   ├── config/
│   │   ├── env.ts
│   │   └── wompi.ts
│   ├── controller/
│   │   ├── auth.controller.ts
│   │   ├── authVerify.controller.ts
│   │   ├── ejercicios.controller.ts
│   │   ├── entrenamientos.controller.ts
│   │   ├── gestion.controller.ts
│   │   ├── historial.controller.ts
│   │   ├── imagenes.controller.ts
│   │   ├── moderacionResenas.controller.ts
│   │   ├── oauth.controller.ts
│   │   ├── pagos.controller.ts
│   │   ├── particular.controller.ts
│   │   ├── perfil.controller.ts
│   │   ├── resenas.controller.ts
│   │   ├── rol.controller.ts
│   │   ├── rutinas.controller.ts
│   │   └── sesionEntrenamiento.controller.ts
│   ├── dev/
│   │   ├── ensayo.ts
│   │   └── serverEnsayo.ts
│   ├── errors/
│   │   └── AppError.ts
│   ├── lib/
│   │   ├── cookies.ts
│   │   ├── email.ts
│   │   ├── emailPolicy.ts
│   │   ├── googleOAuth.ts
│   │   ├── hash.ts
│   │   ├── otp.ts
│   │   ├── pagosPrecios.ts
│   │   ├── passwordPolicy.ts
│   │   ├── prisma.ts
│   │   ├── resenasCsv.ts
│   │   ├── resenasEstadisticas.ts
│   │   ├── resenasPdf.ts
│   │   ├── resenasPdfDiseno.ts
│   │   ├── resetToken.ts
│   │   ├── sanitize.ts
│   │   ├── sedes.ts
│   │   ├── tokens.ts
│   │   ├── uuid.ts
│   │   └── wompi.ts
│   ├── middleware/
│   │   ├── auditoriaReportes.middleware.ts
│   │   ├── auth.middleware.ts
│   │   ├── error.middleware.ts
│   │   ├── rateLimit.middleware.ts
│   │   ├── recaptcha.middleware.ts
│   │   └── requireRole.middleware.ts
│   ├── nutrition/
│   │   ├── catalog.ts
│   │   ├── foods.ts
│   │   ├── method.ts
│   │   ├── repository.ts
│   │   ├── service.ts
│   │   └── validation.ts
│   ├── repositories/
│   │   ├── auditoriaReportes.repository.ts
│   │   ├── ejercicios.repository.ts
│   │   ├── entrenamientos.repository.ts
│   │   ├── gestion.repository.ts
│   │   ├── historial.repository.ts
│   │   ├── moderacionResenas.repository.ts
│   │   ├── oauth.repository.ts
│   │   ├── pagos.repository.ts
│   │   ├── particular.repository.ts
│   │   ├── passwordReset.repository.ts
│   │   ├── progresoCorporal.repository.ts
│   │   ├── progresoDeportivo.repository.ts
│   │   ├── refreshTokens.repository.ts
│   │   ├── reportesMembresias.repository.ts
│   │   ├── reportesPersonales.repository.ts
│   │   ├── resenas.repository.ts
│   │   ├── rutinas.repository.ts
│   │   ├── sesionEntrenamiento.repository.ts
│   │   ├── trainingHistoryData.ts
│   │   ├── usuarioTransaction.ts
│   │   ├── usuarios.repository.ts
│   │   ├── usuariosAuth.repository.ts
│   │   └── verificationCodes.repository.ts
│   ├── routes/
│   │   ├── auth.routes.ts
│   │   ├── ejercicios.routes.ts
│   │   ├── entrenamientos.routes.ts
│   │   ├── gestion.routes.ts
│   │   ├── imagenes.routes.ts
│   │   ├── index.ts
│   │   ├── nutrition.routes.ts
│   │   ├── pagos.routes.ts
│   │   ├── particular.routes.ts
│   │   ├── perfil.routes.ts
│   │   ├── progreso.routes.ts
│   │   ├── reportesMembresias.routes.ts
│   │   ├── reportesPersonales.routes.ts
│   │   ├── resenas.routes.ts
│   │   ├── rol.routes.ts
│   │   └── rutinas.routes.ts
│   ├── server.ts
│   ├── service/
│   │   ├── auth.service.ts
│   │   ├── cloudinary.service.ts
│   │   ├── compararEntrenamientos.ts
│   │   ├── entrenamientos.service.ts
│   │   ├── gestion.service.ts
│   │   ├── oauth.service.ts
│   │   ├── pagos.service.ts
│   │   ├── particular.service.ts
│   │   ├── perfil.service.ts
│   │   ├── reportesMembresias.service.ts
│   │   ├── reportesPersonales.service.ts
│   │   ├── resenas.service.ts
│   │   ├── rol.service.ts
│   │   ├── rutinaSesion.ts
│   │   ├── rutinas.service.ts
│   │   └── volumenEntrenamiento.ts
│   ├── types/
│   │   ├── auth.types.ts
│   │   ├── entrenamientos.types.ts
│   │   ├── express.d.ts
│   │   ├── gestion.types.ts
│   │   ├── oauth.types.ts
│   │   ├── pagos.types.ts
│   │   ├── resenas.types.ts
│   │   ├── rutinas.types.ts
│   │   └── usuario.types.ts
│   └── validator/
│       ├── auth.validator.ts
│       ├── entrenamientos.validator.ts
│       ├── gestion.validator.ts
│       ├── pagos.validator.ts
│       ├── particular.validator.ts
│       ├── resenas.validator.ts
│       ├── rutinas.validator.ts
│       └── sesionEntrenamiento.validator.ts
├── tests/
│   ├── auditoriaReportes.test.ts
│   ├── ensayoYDisenoResenas.test.ts
│   ├── entrenamientos.integration.ts
│   ├── historial.test.ts
│   ├── moderacionResenas.test.ts
│   ├── nutrition.integration.ts
│   ├── nutrition.test.ts
│   ├── particular.expansion.integration.ts
│   ├── particular.metrics.test.ts
│   ├── particular.postgres.integration.ts
│   ├── passwordReset.test.ts
│   ├── reportesMembresias.test.ts
│   ├── reportesPersonales.test.ts
│   ├── resenas.reporte.test.ts
│   ├── resenas.visibilidad.test.ts
│   ├── session.postgres.integration.ts
│   └── session.test.ts
└── tsconfig.json
```

</details>

## 6. Módulos y pantallas

En esta sección, **personal** designa conjuntamente a cliente y particular donde la interfaz comparte controles. Las personas autenticadas tienen acceso al shell privado. Las restricciones efectivas de cada endpoint se indican en [API](#8-api-rest). En condiciones normales, el estado de cada fila es implementado salvo indicación explícita. Las rutas y vínculos corresponden al código, con criterios de recorrido reproducibles en un entorno configurado.

| ID y módulo | Pantallas, componentes y orden funcional | Entradas, reglas, estados y salidas | Conexión y persistencia |
| --- | --- | --- | --- |
| MOD-01 · Landing e IMC | `/`. Navegación y acceso móvil → hero → IMC → indicadores de plataforma → funcionalidades → producto → públicos → sedes → cómo funciona → preguntas frecuentes → planes → CTA final → pie. La calculadora está inmediatamente debajo del hero. Usa fotografías WebP de entrenamiento, producto y sedes y una marca tipográfica J&J GYM junto al icono de landing. | Los CTA remiten a registro, login y suscripciones. Anclas para IMC, características, sedes, pasos y planes. IMC reactivo con 70 kg y 170 cm iniciales, rango 1–300 kg y 50–250 cm, un decimal en es-CO, clasificación y guion cuando faltan datos válidos. Precios y sedes de vitrina son snapshots. | Local. [Composición](frontend/src/app/page.jsx), [contenido](frontend/src/features/landing/content.mjs), [calculadora](frontend/src/features/landing/bmi-calculator.jsx). |
| MOD-02 · Identidad, registro y verificación | `/login`, `/register`, `/verify-otp`, `/auth/callback`. Formulario de credenciales, registro y flujo Google, verificación OTP con reenvío, callback con resolución de sesión. | Identidad, credenciales y código. El registro público crea únicamente `usuario_particular`; un vínculo de cliente se gestiona aparte. Validadores controlan formato; sesión solo tras autenticación o verificación válida. Errores y carga visibles, redirección al panel tras éxito. | `/api/auth`, `/api/perfil`. Usuarios, códigos y refresh. [Vistas](frontend/src/features/auth/views), [servicio](backend/src/service/auth.service.ts). |
| MOD-03 · Recuperación | `/forgot-password` pide correo; `/reset-password` consume token del vínculo y pide nueva contraseña. | Solicitud con mensaje genérico; token temporal, validación de contraseña, invalidación ante consumo o caducidad. Entrega depende de Resend; ensayo la desactiva. | `/api/auth/{forgot-password,reset-password}`; usuarios, tokens de reset y refresh. [API de auth](backend/src/routes/auth.routes.ts). |
| MOD-04 · Perfil, roles e inicio | `/dashboard` muestra HomePanel y resúmenes para personal o panel administrativo según perfil. El inicio personal compone saludo, actividad, accesos, entrenamiento y resúmenes. | Recupera identidad y sede, muestra esqueleto, fallos y ausencia de registros; la altura editable se expone en progreso. La API de perfil documentada soporta lectura y altura, con edición general de datos personales no implementada. | `perfil`, `rol`, `entrenamientos/resumen-inicio`, `nutricion/resumen-inicio`, `rutinas/planificacion`; usuarios y entidades de resumen. [Dashboard](frontend/src/features/dashboard). |
| MOD-05 · Catálogo e imágenes | `/dashboard/ejercicios` representa grupos musculares, con diagrama y variaciones de modalidad; `/dashboard/ejercicios/[grupo]` muestra ejercicios y sus imágenes. El panel administra imágenes en su pestaña. | Grupo y modalidad de catálogo; imagen multipart y asignación al ejercicio. Se distingue consulta del catálogo de carga administrativa; admin y superadmin pueden escribir; el catálogo es global, así que los cambios se ven en todas las sedes. | `ejercicios` e `imagenes/subir`; ejercicios y Cloudinary. [Vistas](frontend/src/features/exercises/views), [pestaña](frontend/src/features/admin/components/ImagesTab.jsx). |
| MOD-06 · Rutinas | `/dashboard/rutinas`, `/nueva`, `/[id]` y `/[id]/editar` bajo la misma raíz. Listado, fichas, detalle, selector de ejercicio, planificación, formularios y acciones. | Nombre, etiqueta y ejercicios ordenados con objetivos por tipo y días. Guardar, archivar, restaurar, eliminar e iniciar. Una rutina archivada no inicia sesión. Estados de listado vacío, error, carga y validación. | `/api/rutinas` y sesión activa; rutinas, rutina_ejercicios, ejercicios y entrenamientos. [Feature](frontend/src/features/routines), [contratos](backend/docs/mis-rutinas.md). |
| MOD-07 · Entrenamiento | `/dashboard/entrenamientos`. Entrenamiento activo, selección de ejercicios, tarjetas de series, temporizador, guardar, finalizar y cancelar. Puede iniciarse desde rutina o repetición. | Entradas por modalidad de serie, descanso y revisión. Guarda borrador persistente, controla actualización concurrente y conserva distinto estado finalizado/cancelado. Fallos de red y conflicto requieren relectura; no se confunde borrador con historial final. | `entrenamientos/activa` y API directa de entrenamiento; entrenamientos, series, ejercicios y rutinas. [Feature](frontend/src/features/training), [contratos](backend/docs/registro-entrenamiento.md). |
| MOD-08 · Historial | `/dashboard/entrenamientos/historial`. Resumen, filtros, calendario, lista, detalle, editor y comparación. | Fecha, filtros e IDs; consultar, repetir como borrador, comparar, corregir y eliminar según propiedad. Distingue vacío, filtrado sin resultados y errores. | `entrenamientos/{historial,actividad,comparar,:id}`; entrenamientos, series y ejercicios. [Contratos](backend/docs/historial-entrenamientos.md). |
| MOD-09 · Progreso y métricas | `/dashboard/particular` monta `ProgressPage` para roles personales. `/dashboard/entrenamientos/progreso` redirige a `/dashboard/particular?vista=rendimiento#vista-previa-progreso` para personal, conservando parámetros de sede/modalidad, y monta `TrainingProgressPage` para administración. | Peso 20–300 kg, altura entera positiva hasta 300 cm, períodos y ejercicio. Gráficas, rangos y registros; una API histórica de métricas conserva contrato de agua y modo diario con conflicto. El cálculo de tendencia depende de los registros disponibles. | `progreso`, `perfil/altura`, `particular/metrics`; métricas diarias, usuarios, entrenamientos, series y ejercicios. [Progreso](frontend/src/features/progress), [particular](frontend/src/features/particular). |
| MOD-10 · Nutrición | `/dashboard/nutricion`. Resumen y perfil, catálogo, sugerencias, porciones, favoritos, historial y progreso nutricional. | Perfil y objetivo, filtro y búsqueda de alimento, fecha, comida, cantidad y unidad. Cotización de aporte, registro/edición/eliminación y favoritos. Catálogo embebido, no depende de API externa de alimentos. El método y la revisión en entorno afectan las referencias. | `/api/nutricion`; perfil, referencia, registro, favorito. [Feature](frontend/src/features/nutrition), [contratos](backend/docs/mi-nutricion.md). |
| MOD-11 · Suscripciones y pagos | `/dashboard/pagos` y `/dashboard/pagos/resultado`. Muestra plan, sede para admin, precio, estado, salida a checkout y resultado con consulta/conciliación. | Admin paga sede asignada, particular paga plan propio. La cotización usa conversión a COP; el retorno por sí solo no aprueba. Webhook verificado y consulta a proveedor determinan estado; eventos o respuestas inconsistentes se rechazan. | `/api/pagos`; pagos_intentos, usuarios y admin_sedes. [Frontend](frontend/src/features/payments), [servicio](backend/src/service/pagos.service.ts). |
| MOD-12 · Reseñas y votos | `/dashboard/resenas`. Sede, escucha de comunidad, reseña propia, filtros, votos y respuestas oficiales según vista y rol. | Calificación entera 1–5, comentario requerido, sede válida y una reseña vigente por cuenta/sede. Propietario edita/retira; respuesta oficial corresponde a admin de la sede. Votos administrados por identidad y reseña. | `/api/resenas`; reseñas, votos, respuestas y asignaciones. [Vista](frontend/src/features/reviews/views/ReviewsPage.jsx), [regla de unicidad](backend/docs/resenas-propias.md). |
| MOD-13 · Moderación (parcial) | Cola contextual dentro de reseñas. Denunciar, revisar, decidir, consultar historial/ocultas, restaurar o depurar según rol. | Denunciante personal, administrador limitado por sede y supervisor global. Registra denuncia y decisión, autor de la decisión y fechas de retención. Todos los handlers de moderación rechazan la operación en producción con 403. Cola y acciones se verificaron por código y con repositorios de prueba. | `resenas/:id/denuncias`, `resenas/moderacion`; denuncias, datos privados, decisiones y reseñas. [Controlador](backend/src/controller/moderacionResenas.controller.ts). |
| MOD-14 · Gestión y superadministración | `/dashboard` administrativo, pestañas Clientes, Imágenes de ejercicios (catálogo global), Información de sede, Suscripción o Asignar administrador. | Cliente seleccionado por correo exacto y confirmación de identidad. Admin en sede asignada; superadmin gestiona casos globales y promoción de cuentas verificadas. Información de sede a partir de catálogo; alta de gimnasios/sedes vía UI y administración genérica de usuarios no implementadas. | `sedes`, `gestion`, `auth/create-admin`; usuarios, miembros_sede, admin_sedes y auditoria_roles. [Panel](frontend/src/features/admin), [servicio](backend/src/service/gestion.service.ts). |
| MOD-15 · Reportes y auditoría | `/dashboard/reportes`, tarjetas y acciones de descarga. Personales, reseñas y membresías; la vista ofrece opciones acordes al perfil. | Fechas, sede y formato según reporte, descargas CSV/PDF de datos propios, de sede o globales. Límite por usuario, límites de generación y auditoría; errores de filtro, permiso, volumen o generación. | `reportes/personales`, `reportes/membresias`, `resenas/*/reporte.*`; fuentes de cada reporte y auditoria_reportes (DAT-15). [Frontend](frontend/src/features/reports), [auditoría](backend/docs/auditoria-reportes.md). |

### 6.1 Lectura y uso de las pantallas

- **Visitante**. Entra por hero o sede. IMC se actualiza al escribir, FAQ abre mediante `details`; el plan individual ofrece crear cuenta y el plan gimnasio lleva al área de pago. La foto del hero, mockups de producto, fotos de sedes Poblado, Laureles y Belén y la foto del CTA se definen en [intro](frontend/src/features/landing/intro.jsx), [producto](frontend/src/features/landing/product.jsx) y [comercial](frontend/src/features/landing/commercial.jsx).
- **Cuenta personal**. Desde el panel, consulta actividad reciente y accesos rápidos. En rutinas planea y abre sesión; en entrenamiento manipula series y descanso; en historial selecciona día o registro, abre detalle y usa los controles de comparación. En progreso alterna evolución corporal y rendimiento; en nutrición completa perfil y registra porciones. En los estados sin datos las vistas presentan texto contextual y acciones iniciales cuando se ofrecen.
- **Administrador**. Desde Clientes confirma la cuenta antes de vincular, puede desvincular y cambia de sede mediante selector. Desde Imágenes elige ejercicio y archivo. Información de sede consulta los datos de catálogo. Suscripción enlaza al checkout. Reseñas y reportes tienen entradas independientes.
- **Superadministrador**. Desde Asignar administrador busca por correo, selecciona sedes y confirma. Reportes consolidados aparecen en su vista; la moderación global depende de las capacidades habilitadas. Los componentes `CommunicationTab` y `NoDisponible` deben interpretarse por montaje efectivo, no como operaciones de comunicación implementadas.

### 6.2 Índice verificable de rutas y vistas

| URL | Entrada | Composición directa | Layout y acceso |
| --- | --- | --- | --- |
| `/forgot-password` | [page.jsx](frontend/src/app/%28auth%29/forgot-password/page.jsx) | [ForgotPasswordPage](frontend/src/features/auth/views/ForgotPasswordPage.jsx) | Público |
| `/login` | [page.jsx](frontend/src/app/%28auth%29/login/page.jsx) | [LoginPage](frontend/src/features/auth/views/LoginPage.jsx) | Público |
| `/register` | [page.jsx](frontend/src/app/%28auth%29/register/page.jsx) | [RegisterPage](frontend/src/features/auth/views/RegisterPage.jsx) | Público |
| `/reset-password` | [page.jsx](frontend/src/app/%28auth%29/reset-password/page.jsx) | [ResetPasswordPage](frontend/src/features/auth/views/ResetPasswordPage.jsx) | Público |
| `/verify-otp` | [page.jsx](frontend/src/app/%28auth%29/verify-otp/page.jsx) | [VerifyOtpPage](frontend/src/features/auth/views/VerifyOtpPage.jsx) | Público |
| `/auth/callback` | [page.jsx](frontend/src/app/auth/callback/page.jsx) | [AuthCallbackPage](frontend/src/features/auth/views/AuthCallbackPage.jsx) | Público |
| `/dashboard/ejercicios/[grupo]` | [page.jsx](frontend/src/app/dashboard/ejercicios/%5Bgrupo%5D/page.jsx) | [ExerciseGroupPage](frontend/src/features/exercises/views/ExerciseGroupPage.jsx) | Dashboard con sesión |
| `/dashboard/ejercicios` | [page.jsx](frontend/src/app/dashboard/ejercicios/page.jsx) | [ExercisesPage](frontend/src/features/exercises/views/ExercisesPage.jsx) | Dashboard con sesión |
| `/dashboard/entrenamientos/historial` | [page.jsx](frontend/src/app/dashboard/entrenamientos/historial/page.jsx) | [TrainingHistoryPage](frontend/src/features/training/views/TrainingHistoryPage.jsx) | Dashboard con sesión |
| `/dashboard/entrenamientos` | [page.jsx](frontend/src/app/dashboard/entrenamientos/page.jsx) | [TrainingPage](frontend/src/features/training/views/TrainingPage.jsx) | Dashboard con sesión |
| `/dashboard/entrenamientos/progreso` | [page.jsx](frontend/src/app/dashboard/entrenamientos/progreso/page.jsx) | [LegacyProgressRoute](frontend/src/features/progress/LegacyProgressRoute.jsx) | Dashboard con sesión |
| `/dashboard/nutricion` | [page.jsx](frontend/src/app/dashboard/nutricion/page.jsx) | [NutritionPage](frontend/src/features/nutrition/views/NutritionPage.jsx) | Dashboard con sesión |
| `/dashboard` | [page.jsx](frontend/src/app/dashboard/page.jsx) | [DashboardRoute](frontend/src/features/dashboard/views/DashboardRoute.jsx) | Dashboard con sesión |
| `/dashboard/pagos` | [page.jsx](frontend/src/app/dashboard/pagos/page.jsx) | [PaymentsPage](frontend/src/features/payments/views/PaymentsPage.jsx) | Dashboard con sesión |
| `/dashboard/pagos/resultado` | [page.jsx](frontend/src/app/dashboard/pagos/resultado/page.jsx) | [PaymentResultPage](frontend/src/features/payments/views/PaymentResultPage.jsx) | Dashboard con sesión |
| `/dashboard/particular` | [page.jsx](frontend/src/app/dashboard/particular/page.jsx) | [ProgressPage](frontend/src/features/progress/ProgressPage.jsx) | Dashboard con sesión |
| `/dashboard/reportes` | [page.jsx](frontend/src/app/dashboard/reportes/page.jsx) | [CentroReportes](frontend/src/features/reports/CentroReportes.jsx) | Dashboard con sesión |
| `/dashboard/resenas` | [page.jsx](frontend/src/app/dashboard/resenas/page.jsx) | [ReviewsPage](frontend/src/features/reviews/views/ReviewsPage.jsx) | Dashboard con sesión |
| `/dashboard/rutinas/[id]/editar` | [page.jsx](frontend/src/app/dashboard/rutinas/%5Bid%5D/editar/page.jsx) | [RoutineFormPage](frontend/src/features/routines/views/RoutineFormPage.jsx) | Dashboard con sesión |
| `/dashboard/rutinas/[id]` | [page.jsx](frontend/src/app/dashboard/rutinas/%5Bid%5D/page.jsx) | [RoutineDetailPage](frontend/src/features/routines/views/RoutineDetailPage.jsx) | Dashboard con sesión |
| `/dashboard/rutinas/nueva` | [page.jsx](frontend/src/app/dashboard/rutinas/nueva/page.jsx) | [RoutineFormPage](frontend/src/features/routines/views/RoutineFormPage.jsx) | Dashboard con sesión |
| `/dashboard/rutinas` | [page.jsx](frontend/src/app/dashboard/rutinas/page.jsx) | [RoutineListPage](frontend/src/features/routines/views/RoutineListPage.jsx) | Dashboard con sesión |
| `/` | [page.jsx](frontend/src/app/page.jsx) | [intro](frontend/src/features/landing/intro.jsx), [product](frontend/src/features/landing/product.jsx), [commercial](frontend/src/features/landing/commercial.jsx) | Público |

## 7. Roles y seguridad

| Operación | Visitante | Particular | Cliente | Admin | Superadmin |
| --- | --- | --- | --- | --- | --- |
| Landing, IMC, catálogo API de ejercicios y sedes | R | R | R | R | R |
| Perfil/rol de sesión | — | R propio | R propio | R propio | R propio |
| Rutinas, entrenamientos y nutrición | — | CRUD propio según recurso | CRUD propio según recurso | API de sesión en operaciones generales; acceso visual dependiente de vista | API de sesión en operaciones generales; acceso visual dependiente de vista |
| Altura, progreso y resúmenes personales restringidos | — | R/U altura y operaciones de peso propio | R/U altura y operaciones de peso propio | — | — |
| Reseñas | — | C/R/U/D propias, R de sede, voto y denuncia | C/R/U/D propias, R de sede, voto y denuncia | R de sede, respuesta y moderación de su sede | R global, moderación, restauración y depuración |
| Clientes | — | — | — | R/C/D vínculo de sede asignada | R/C/D vínculo global, incluidos clientes sin sede en consulta |
| Imágenes de ejercicio | — | — | — | C imagen, U asociación | C imagen, U asociación |
| Asignar administrador y consultar roles válidos | — | — | — | — | C/U asignación, R roles |
| Pago | — | C intento y R estado propio | — | C intento y R estado dentro de su alcance | — |
| Reportes | — | Personales en UI | Personales en UI | R reseñas y membresías de sus sedes | R reseñas y membresías de sede y consolidados |

C, R, U y D representan creación, lectura, modificación y eliminación respectivamente. `cliente` está asociado a `miembros_sede`; un vínculo ocupa una membresía por cuenta. `admin` puede tener varias asignaciones en `admin_sedes`. El backend valida rol actual en endpoints de rol, y realiza comprobación de sede en servicios y repositorios de operación acotada. `usuario_particular` es el identificador técnico de la persona que opera de forma autónoma. `super_admin` se administra mediante mecanismo operativo y asigna el rol admin en cuentas existentes.

### 7.1 Sesiones y credenciales

bcryptjs protege contraseñas y OTP con coste 12; el acceso usa JWT firmado y cookie HttpOnly. El refresh aleatorio tiene representación hash en BD, caducidad, revocación y rotación. Cookies `access_token` (ruta `/`) y `refresh_token` (ruta `/api/auth`) usan SameSite Lax y Secure en producción; plazos predeterminados 15 min y 7 días. El cliente puede intentar renovar tras 401 y repetir la operación. Logout revoca el refresh y limpia cookies. El OTP contiene seis dígitos, caduca a los 15 min, admite cinco intentos y tiene un intervalo de reenvío de 60 s. El token de recuperación usa 32 bytes aleatorios, hash SHA-256, caducidad de 60 min y consumo único. La verificación Google comprueba identidad/correo y usa estado en el intercambio. CORS permite el origen configurado y credenciales; autenticación, búsqueda, descargas y pagos tienen cuotas específicas. El control de origen de algunas escrituras usa `Sec-Fetch-Site`; se aplica de forma localizada en progreso, altura y nutrición. Véanse [cookies](backend/src/lib/cookies.ts), [auth](backend/src/service/auth.service.ts), [OAuth](backend/src/service/oauth.service.ts) y [cuotas](backend/src/middleware/rateLimit.middleware.ts).

```mermaid
sequenceDiagram
    actor U as Usuario
    participant A as API Auth
    participant D as Persistencia
    participant R as Resend
    U->>A: Registro con credenciales
    A->>D: Guarda hash y código
    A->>R: Solicita envío del OTP
    U->>A: Correo y código
    A->>D: Valida, marca verificado y guarda refresh
    A-->>U: Cookies de sesión
    U->>A: Renovación con cookie refresh
    A->>D: Valida y rota credencial
    A-->>U: Cookies renovadas
```

```mermaid
sequenceDiagram
    actor U as Cuenta autenticada
    participant M as Middleware
    participant S as Servicio
    participant D as Persistencia
    U->>M: Solicitud con cookie
    alt JWT inválido o ausente
        M-->>U: 401
    else Identidad válida
        M->>D: Consulta rol cuando la ruta lo exige
        alt Rol fuera del conjunto
            M-->>U: 403
        else Rol permitido
            M->>S: Ejecuta operación
            S->>D: Comprueba propiedad o sede según recurso
            S-->>U: Resultado o error de alcance
        end
    end
```

### 7.2 Cuotas y controles de alcance

| Operación | Clave y límite |
| --- | --- |
| Registro | 5 por IP/hora |
| OTP | 10 verificaciones y 3 reenvíos por IP/15 min en cuotas independientes |
| Acceso | 5 fallos por IP y correo/15 min |
| Refresh y logout | 30 por IP/15 min cuando hay cookie de renovación |
| Recuperación | 3 por IP/hora |
| Asignación de administrador | 10 por IP/15 min en el limitador de autenticación general |
| Perfil y rol | 60 por usuario/min en el limitador compartido |
| Gestión de sedes y cuentas | 30 por usuario/min |
| Descargas | 10 por usuario/min según el router; CSV/PDF comparten cuota dentro de cada familia |
| Reseñas denunciadas | 10 por usuario/min |
| Wompi | Checkout 10 por usuario/15 min; estado 60/min; conciliación 6/min; webhook 120 por IP/min |

La identidad del access token se toma exclusivamente de cookie. Los endpoints con `requireRole` consultan el rol actual en PostgreSQL. El administrador necesita una asignación concordante para operaciones de sede; en respuestas oficiales, votos y decisiones se revalida el alcance en persistencia. Solo cliente y particular votan. Cliente necesita membresía de la sede y ningún autor vota su propia reseña. ReCAPTCHA devuelve 400 por token ausente cuando hay secreto, 422 por acción/score inválido y 503 cuando falla la verificación externa. [Cuotas](backend/src/middleware/rateLimit.middleware.ts), [guard](backend/src/middleware/recaptcha.middleware.ts), [votos](backend/src/repositories/resenas.repository.ts).

## 8. API REST

Base Express `/api`, excepto `GET /` (salud). Las rutas se agrupan abajo por archivo de montaje. La firma de montaje indica método, path, controladores, middleware y validadores efectivos. Los rangos generados por bucles se enumeran también como rutas concretas. `requireAuth` exige sesión, `requireRole` limita el conjunto y cada servicio puede comprobar propiedad. Los controladores con `res.json` devuelven 200 salvo código explícito; 201 representa creación, 204 operación sin cuerpo y 3xx OAuth/redirección cuando corresponde. Las validaciones devuelven típicamente 400; 401 identidad, 403 alcance, 404 recurso, 409 conflicto, 413 tamaño, 415 tipo, 422 restricción semántica, 429 cuota y 5xx fallo interno o proveedor según ruta. El detalle por archivo conserva la evidencia para cada operación.

| Contrato | Entrada y resultado relevantes | Fuente de datos |
| --- | --- | --- |
| Auth | Registro y login con formulario validado, captcha según configuración; verificación y reenvío por correo; refresh/logout por cookie; recuperación correo y token/nueva contraseña; callback recibe parámetros OAuth. | Usuario, VerificationCode, PasswordResetToken, RefreshToken |
| Perfil y rol | Propio por sesión; altura `{alturaCm}`; roles válidos para superadmin. | Usuario |
| Ejercicios e imágenes | `modo`, `:grupo`, `:id`; archivo `imagen` hasta 5 MiB, asignación en ejercicio; catálogo y respuesta de carga. | Ejercicio, Cloudinary |
| Rutinas | Nombre, ejercicios ordenados, programa y banderas; `:id` de rutina; estado/planificación y sesión de salida. | Rutina, RutinaEjercicio, Ejercicio, Entrenamiento |
| Entrenamientos | Fecha, series, sesión activa con revisión; historial con filtros, detalle/repetición/corrección por ID, comparación y estadísticas. | Entrenamiento, SerieEntrenamiento, Ejercicio |
| Progreso/particular | `desde`, `hasta`, `pagina`, `orden`, `grafica` según ruta; `pesoActualKg`, ID y datos de métricas; peso con 204 en mutaciones. | MetricaDiaria, Entrenamiento, SerieEntrenamiento |
| Nutrición | Perfil y filtros de catálogo/historial; cotización con `foodId, quantity, unit`; alta 201 y borrado/favoritos 204. | Catálogo en código y cuatro modelos de nutrición |
| Gestión | `slug` de sede, ID y correo de cuenta, asignaciones confirmadas; vistas de clientes y resumen de cuenta. | MiembroSede, Usuario, AdminSede, AuditoriaRol |
| Pagos | Opciones y checkout, estado por referencia, conciliación con referencia/transacción y webhook externo; respuesta de cotización, enlace o estado. | PagoIntento, Usuario, AdminSede, Wompi |
| Reseñas | Sede, comentario, calificación, texto oficial, filtros y paginación; voto por ID; moderación con motivo/decisión. | Reseñas, respuestas, votos, denuncias, decisiones |
| Reportes | Intervalo ISO opcional, sede o consolidado; CSV/PDF como attachment y con auditoría. | Fuentes de entrenamiento, membresía o reseñas y AuditoriaReporte |

Ejemplos con datos ficticios, partiendo de un origen web local y una sesión de pruebas cuando la ruta la requiera.

```http
GET /api/sedes
Accept: application/json

PATCH /api/perfil/altura
Content-Type: application/json

{"alturaCm":172}

POST /api/progreso/peso
Content-Type: application/json

{"id":"018f1111-2222-7333-8444-555555555555","pesoActualKg":72.5}
```

Para el segundo ejemplo, una entrada superior a 300 se rechaza con 400 y un mensaje de altura inválida; para el tercero, el alta válida responde `204 No Content`. `GET /` devuelve `{"status":"ok","message":"API de autenticación funcionando."}`.

### 8.1 Catálogo por router

Las firmas incluyen parámetros, controladores y guards. Para los contratos con alcance condicionado se aplican además las reglas del módulo. Las rutas con varias extensiones se expanden al final.

#### auth

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| POST | `/api/auth/create-admin` | `authLimiter, requireAuth, requireRole("super_admin"), validateAsignarAdmin, gestionController.asignarAdmin` | [montaje](backend/src/routes/auth.routes.ts#L41) |
| POST | `/api/auth/register` | `registerLimiter, validateRegister, verifyRecaptcha("register"), register` | [montaje](backend/src/routes/auth.routes.ts#L50) |
| POST | `/api/auth/verify-email` | `verifyLimiter, validateVerifyEmail, verifyEmail` | [montaje](backend/src/routes/auth.routes.ts#L57) |
| POST | `/api/auth/resend-code` | `resendLimiter, validateResendCode, resendCode` | [montaje](backend/src/routes/auth.routes.ts#L58) |
| POST | `/api/auth/login` | `loginLimiter, validateLogin, verifyRecaptcha("login"), login` | [montaje](backend/src/routes/auth.routes.ts#L59) |
| POST | `/api/auth/refresh` | `refreshLimiter, refresh` | [montaje](backend/src/routes/auth.routes.ts#L60) |
| POST | `/api/auth/logout` | `refreshLimiter, logout` | [montaje](backend/src/routes/auth.routes.ts#L61) |
| POST | `/api/auth/forgot-password` | `forgotPasswordLimiter, validateForgotPassword, forgotPassword` | [montaje](backend/src/routes/auth.routes.ts#L62) |
| POST | `/api/auth/reset-password` | `validateResetPassword, resetPassword` | [montaje](backend/src/routes/auth.routes.ts#L68) |
| GET | `/api/auth/oauth/google` | `googleStart` | [montaje](backend/src/routes/auth.routes.ts#L70) |
| GET | `/api/auth/oauth/google/callback` | `googleCallback` | [montaje](backend/src/routes/auth.routes.ts#L71) |

#### ejercicios

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| GET | `/api/ejercicios` | `getCatalogoCompleto` | [montaje](backend/src/routes/ejercicios.routes.ts#L13) |
| GET | `/api/ejercicios/grupo/:grupo` | `getEjerciciosPorGrupo` | [montaje](backend/src/routes/ejercicios.routes.ts#L16) |
| PATCH | `/api/ejercicios/:id/imagen` | `requireAuth, requireRole("admin", "super_admin"), actualizarImagenEjercicio` | [montaje](backend/src/routes/ejercicios.routes.ts#L19) |

#### entrenamientos

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/entrenamientos` | `requireAuth` | [montaje](backend/src/routes/entrenamientos.routes.ts#L19) |
| GET | `/api/entrenamientos/activa` | `obtenerActiva` | [montaje](backend/src/routes/entrenamientos.routes.ts#L21) |
| POST | `/api/entrenamientos/activa` | `iniciarSesion` | [montaje](backend/src/routes/entrenamientos.routes.ts#L22) |
| PUT | `/api/entrenamientos/activa/:id` | `guardarSesion` | [montaje](backend/src/routes/entrenamientos.routes.ts#L23) |
| POST | `/api/entrenamientos/activa/:id/finalizar` | `cerrarSesion("finalizado")` | [montaje](backend/src/routes/entrenamientos.routes.ts#L24) |
| POST | `/api/entrenamientos/activa/:id/cancelar` | `cerrarSesion("cancelado")` | [montaje](backend/src/routes/entrenamientos.routes.ts#L25) |
| GET | `/api/entrenamientos` | `listEntrenamientos` | [montaje](backend/src/routes/entrenamientos.routes.ts#L26) |
| POST | `/api/entrenamientos` | `validateCreateEntrenamiento, createEntrenamiento` | [montaje](backend/src/routes/entrenamientos.routes.ts#L27) |
| GET | `/api/entrenamientos/ejercicio/:ejercicioId/progreso` | `getProgreso` | [montaje](backend/src/routes/entrenamientos.routes.ts#L28) |
| GET | `/api/entrenamientos/historial` | `listarHistorial` | [montaje](backend/src/routes/entrenamientos.routes.ts#L29) |
| GET | `/api/entrenamientos/actividad` | `verActividad` | [montaje](backend/src/routes/entrenamientos.routes.ts#L30) |
| GET | `/api/entrenamientos/resumen-inicio` | `requireRole("cliente", "usuario_particular"), verResumenInicio` | [montaje](backend/src/routes/entrenamientos.routes.ts#L31) |
| GET | `/api/entrenamientos/comparar` | `compararHistorial` | [montaje](backend/src/routes/entrenamientos.routes.ts#L32) |
| GET | `/api/entrenamientos/:id` | `verDetalle` | [montaje](backend/src/routes/entrenamientos.routes.ts#L33) |
| POST | `/api/entrenamientos/:id/repetir` | `repetirHistorial` | [montaje](backend/src/routes/entrenamientos.routes.ts#L34) |
| PATCH | `/api/entrenamientos/:id` | `corregirEntrenamiento` | [montaje](backend/src/routes/entrenamientos.routes.ts#L35) |
| DELETE | `/api/entrenamientos/:id` | `deleteEntrenamiento` | [montaje](backend/src/routes/entrenamientos.routes.ts#L36) |

#### gestion y sedes

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| GET | `/api/sedes` | `c.catalogo` | [montaje](backend/src/routes/gestion.routes.ts#L27) |
| Guard | `/api/sedes/:slug/clientes` | `requireAuth, requireRole("admin", "super_admin"), gestionLimiter` | [montaje](backend/src/routes/gestion.routes.ts#L31) |
| GET | `/api/sedes/:slug/clientes` | `validateSedeParam, c.listarClientes` | [montaje](backend/src/routes/gestion.routes.ts#L32) |
| POST | `/api/sedes/:slug/clientes` | `validateSedeParam, validateCuentaConfirmada, c.vincularCliente` | [montaje](backend/src/routes/gestion.routes.ts#L33) |
| DELETE | `/api/sedes/:slug/clientes/:usuarioId` | `validateSedeParam, validateUsuarioIdParam, c.desvincularCliente` | [montaje](backend/src/routes/gestion.routes.ts#L34) |
| Guard | `/api/gestion` | `requireAuth` | [montaje](backend/src/routes/gestion.routes.ts#L43) |
| GET | `/api/gestion/cuentas` | `requireRole("admin", "super_admin"), gestionLimiter, validateBuscarCuenta, c.buscarCuenta` | [montaje](backend/src/routes/gestion.routes.ts#L47) |
| GET | `/api/gestion/clientes-sin-sede` | `requireRole("super_admin"), gestionLimiter, c.clientesSinSede` | [montaje](backend/src/routes/gestion.routes.ts#L56) |

#### imagenes

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| POST | `/api/imagenes/subir` | `requireAuth, requireRole("admin", "super_admin"), upload.single("imagen"), uploadImage` | [montaje](backend/src/routes/imagenes.routes.ts#L20) |

#### nutricion

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/nutricion` | `requireAuth, (req, res, next) => { res.set("Cache-Control", "private, no-store"); if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.get("Sec-Fetch-Site") === "cross-site") { return next(new AppError(403, "Solicitud no autorizada.")); } if (["POST", "PATCH"].includes(req.method) && !req.is("application/json")) { return next(new AppError(415, "Envía los datos en formato JSON.")); } next(); }` | [montaje](backend/src/routes/nutrition.routes.ts#L11) |
| GET | `/api/nutricion/resumen-inicio` | `requireRole("cliente", "usuario_particular"), asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L21) |
| GET | `/api/nutricion/perfil` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L22) |
| PATCH | `/api/nutricion/perfil` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L23) |
| GET | `/api/nutricion/alimentos` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L25) |
| GET | `/api/nutricion/alimentos/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L27) |
| GET | `/api/nutricion/comidas` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L28) |
| GET | `/api/nutricion/recomendaciones` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L29) |
| POST | `/api/nutricion/aporte` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L30) |
| POST | `/api/nutricion/aporte/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L34) |
| GET | `/api/nutricion/registros` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L38) |
| POST | `/api/nutricion/registros` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L40) |
| PATCH | `/api/nutricion/registros/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L42) |
| DELETE | `/api/nutricion/registros/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L44) |
| PUT | `/api/nutricion/favoritos/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L48) |
| DELETE | `/api/nutricion/favoritos/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/nutrition.routes.ts#L52) |

#### pagos

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| POST | `/api/pagos/wompi/webhook` | `webhookLimiter, validateEventoWompi, controller.webhookWompi` | [montaje](backend/src/routes/pagos.routes.ts#L87) |
| Guard | `/api/pagos` | `auth` | [montaje](backend/src/routes/pagos.routes.ts#L96) |
| Guard | `/api/pagos` | `roles(...ROLES_PAGADORES)` | [montaje](backend/src/routes/pagos.routes.ts#L97) |
| GET | `/api/pagos/opciones` | `controller.listarOpciones` | [montaje](backend/src/routes/pagos.routes.ts#L99) |
| GET | `/api/pagos/estado` | `statusLimiter, validateConsultaEstadoPago, controller.consultarEstado` | [montaje](backend/src/routes/pagos.routes.ts#L101) |
| POST | `/api/pagos/conciliar` | `reconcileLimiter, validateConciliarPago, controller.conciliarPago` | [montaje](backend/src/routes/pagos.routes.ts#L108) |
| POST | `/api/pagos/wompi/checkout` | `limiter, validateIniciarPago, controller.iniciarCheckoutWompi` | [montaje](backend/src/routes/pagos.routes.ts#L115) |

#### particular

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/particular` | `requireAuth` | [montaje](backend/src/routes/particular.routes.ts#L12) |
| POST | `/api/particular/metrics` | `validarMetricas(modoDiario), controller.guardarMetricas` | [montaje](backend/src/routes/particular.routes.ts#L13) |
| GET | `/api/particular/metrics/hoy` | `controller.getMetricasHoy` | [montaje](backend/src/routes/particular.routes.ts#L14) |

#### perfil

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| GET | `/api/perfil` | `requireAuth, perfilLimiter, getPerfil` | [montaje](backend/src/routes/perfil.routes.ts#L17) |
| GET | `/api/perfil/altura` | `requireAuth, personal, asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/perfil.routes.ts#L21) |
| PATCH | `/api/perfil/altura` | `requireAuth, personal, asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/perfil.routes.ts#L25) |

#### progreso

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/progreso` | `requireAuth, requireRole("cliente", "usuario_particular"), (req, res, next) => { res.set("Cache-Control", "private, no-store"); if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.get("Sec-Fetch-Site") === "cross-site") { return next(new AppError(403, "Solicitud no autorizada.")); } if (["POST", "PATCH"].includes(req.method) && !req.is("application/json")) { return next(new AppError(415, "Envía los datos en formato JSON.")); } next(); }` | [montaje](backend/src/routes/progreso.routes.ts#L12) |
| GET | `/api/progreso/peso` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/progreso.routes.ts#L39) |
| POST | `/api/progreso/peso` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/progreso.routes.ts#L44) |
| PATCH | `/api/progreso/peso/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/progreso.routes.ts#L50) |
| DELETE | `/api/progreso/peso/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/progreso.routes.ts#L56) |
| GET | `/api/progreso/deporte` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/progreso.routes.ts#L63) |
| GET | `/api/progreso/ejercicios/:id` | `asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/progreso.routes.ts#L67) |

#### reportes/membresias

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/reportes/membresias` | `requireAuth` | [montaje](backend/src/routes/reportesMembresias.routes.ts#L18) |
| GET | `/api/reportes/membresias (variantes)` | `consolidado ? &#96;/consolidado.${formato}&#96; : &#96;/sede/:slug.${formato}&#96;, auditarReporte, cuota, requireRole según alcance; handler en ruta` | [montaje](backend/src/routes/reportesMembresias.routes.ts#L22) |

#### reportes/personales

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/reportes/personales` | `requireAuth` | [montaje](backend/src/routes/reportesPersonales.routes.ts#L14) |
| GET | `/api/reportes/personales/${tipo}.${formato}` | `auditarReporte(tipo, formato), cuota, asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/reportesPersonales.routes.ts#L20) |

#### resenas

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/resenas` | `requireAuth` | [montaje](backend/src/routes/resenas.routes.ts#L34) |
| GET | `/api/resenas/mias` | `listMisResenas` | [montaje](backend/src/routes/resenas.routes.ts#L35) |
| PATCH | `/api/resenas/mias/:id` | `validateResenaId, validateUpdateResena, updateMiResena` | [montaje](backend/src/routes/resenas.routes.ts#L36) |
| DELETE | `/api/resenas/mias/:id` | `validateResenaId, deleteMiResena` | [montaje](backend/src/routes/resenas.routes.ts#L37) |
| GET | `/api/resenas/gestion/gimnasio/:gymSlug` | `requireRole("admin"), listResenasAdministrativas` | [montaje](backend/src/routes/resenas.routes.ts#L38) |
| POST | `/api/resenas/gestion/:id/respuesta` | `requireRole("admin"), validateResenaId, gestionarRespuestaOficial("publicar")` | [montaje](backend/src/routes/resenas.routes.ts#L39) |
| PATCH | `/api/resenas/gestion/:id/respuesta` | `requireRole("admin"), validateResenaId, gestionarRespuestaOficial("editar")` | [montaje](backend/src/routes/resenas.routes.ts#L40) |
| DELETE | `/api/resenas/gestion/:id/respuesta` | `requireRole("admin"), validateResenaId, gestionarRespuestaOficial("retirar")` | [montaje](backend/src/routes/resenas.routes.ts#L41) |
| PUT | `/api/resenas/:id/voto-util` | `validateResenaId, gestionarVotoUtil(true)` | [montaje](backend/src/routes/resenas.routes.ts#L42) |
| DELETE | `/api/resenas/:id/voto-util` | `validateResenaId, gestionarVotoUtil(false)` | [montaje](backend/src/routes/resenas.routes.ts#L43) |
| POST | `/api/resenas/:id/denuncias` | `requireRole("cliente", "usuario_particular"), denunciaLimiter, validateResenaId, denunciarResena` | [montaje](backend/src/routes/resenas.routes.ts#L50) |
| GET | `/api/resenas/moderacion/denuncias` | `requireRole("admin", "super_admin"), listarDenuncias` | [montaje](backend/src/routes/resenas.routes.ts#L51) |
| GET | `/api/resenas/moderacion/historial` | `requireRole("super_admin"), historialModeracion` | [montaje](backend/src/routes/resenas.routes.ts#L52) |
| GET | `/api/resenas/moderacion/decisiones` | `requireRole("super_admin"), listarDecisionesModeracion` | [montaje](backend/src/routes/resenas.routes.ts#L53) |
| GET | `/api/resenas/moderacion/ocultas` | `requireRole("super_admin"), listarResenasOcultas` | [montaje](backend/src/routes/resenas.routes.ts#L54) |
| POST | `/api/resenas/moderacion/denuncias/:id/decisiones` | `requireRole("admin", "super_admin"), validateResenaId, decidirDenuncia` | [montaje](backend/src/routes/resenas.routes.ts#L55) |
| POST | `/api/resenas/moderacion/resenas/:id/restaurar` | `requireRole("super_admin"), validateResenaId, restaurarResena` | [montaje](backend/src/routes/resenas.routes.ts#L56) |
| POST | `/api/resenas/moderacion/depuracion` | `requireRole("super_admin"), depurarModeracion` | [montaje](backend/src/routes/resenas.routes.ts#L57) |
| POST | `/api/resenas` | `requireRole("cliente", "usuario_particular"), validateCreateResena, createResena` | [montaje](backend/src/routes/resenas.routes.ts#L59) |
| GET | `/api/resenas/gimnasio/:gymSlug` | `requireRole("cliente", "usuario_particular", "admin", "super_admin"), listResenasPublicas` | [montaje](backend/src/routes/resenas.routes.ts#L66) |
| GET | `/api/resenas/todas` | `requireRole("super_admin"), listTodasLasResenas` | [montaje](backend/src/routes/resenas.routes.ts#L72) |
| GET | `/api/resenas/gimnasio/:gymSlug/reporte.${formato}` | `auditarReporte("resenas", formato), reporteLimiter, requireRole("admin", "super_admin"), validateReporteResenas("sede"), descargarReporteResenas(formato)` | [montaje](backend/src/routes/resenas.routes.ts#L78) |
| GET | `/api/resenas/reportes/consolidado.${formato}` | `auditarReporte("resenas", formato), reporteLimiter, requireRole("super_admin"), validateReporteResenas("consolidado"), descargarReporteResenas(formato)` | [montaje](backend/src/routes/resenas.routes.ts#L86) |

#### rol

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| GET | `/api/rol/me` | `requireAuth, perfilLimiter, getMyRole` | [montaje](backend/src/routes/rol.routes.ts#L11) |
| GET | `/api/rol/validos` | `requireAuth, requireRole("super_admin"), perfilLimiter, getValidRoles` | [montaje](backend/src/routes/rol.routes.ts#L15) |

#### rutinas

| Método | Ruta | Handler / condiciones | Evidencia |
| --- | --- | --- | --- |
| Guard | `/api/rutinas` | `requireAuth` | [montaje](backend/src/routes/rutinas.routes.ts#L24) |
| GET | `/api/rutinas` | `listRutinas` | [montaje](backend/src/routes/rutinas.routes.ts#L26) |
| POST | `/api/rutinas` | `validateCreateRutina, createRutina` | [montaje](backend/src/routes/rutinas.routes.ts#L27) |
| GET | `/api/rutinas/planificacion` | `requireRole("cliente", "usuario_particular"), asyncHandler con lógica en la ruta` | [montaje](backend/src/routes/rutinas.routes.ts#L28) |
| GET | `/api/rutinas/:id` | `getRutina` | [montaje](backend/src/routes/rutinas.routes.ts#L32) |
| PUT | `/api/rutinas/:id` | `validateUpdateRutina, updateRutina` | [montaje](backend/src/routes/rutinas.routes.ts#L33) |
| POST | `/api/rutinas/:id/iniciar` | `startRoutine` | [montaje](backend/src/routes/rutinas.routes.ts#L34) |
| PATCH | `/api/rutinas/:id/estado` | `changeArchive` | [montaje](backend/src/routes/rutinas.routes.ts#L35) |
| DELETE | `/api/rutinas/:id` | `deleteRutina` | [montaje](backend/src/routes/rutinas.routes.ts#L36) |

#### Expansión de rutas de reportes

- `GET /api/reportes/personales/progreso.csv`
- `GET /api/reportes/personales/progreso.pdf`
- `GET /api/reportes/personales/rutinas.csv`
- `GET /api/reportes/personales/rutinas.pdf`
- `GET /api/reportes/personales/ejercicios.csv`
- `GET /api/reportes/personales/ejercicios.pdf`
- `GET /api/reportes/membresias/sede/:slug.csv`
- `GET /api/reportes/membresias/sede/:slug.pdf`
- `GET /api/reportes/membresias/consolidado.csv`
- `GET /api/reportes/membresias/consolidado.pdf`
- `GET /api/resenas/gimnasio/:gymSlug/reporte.csv`
- `GET /api/resenas/gimnasio/:gymSlug/reporte.pdf`
- `GET /api/resenas/reportes/consolidado.csv`
- `GET /api/resenas/reportes/consolidado.pdf`

### 8.2 Contratos de entrada y salida por operación

| Método y sufijo de `/api` | Entrada | Salida y fallos específicos | Evidencia |
| --- | --- | --- | --- |
| POST `auth/register` | `nombres, apellidos, email, password`; token captcha según configuración | 201 con mensaje, `userId` y eventual indicador de fallo de correo; 409 en cuenta verificada existente | [auth](backend/src/controller/auth.controller.ts), [tipos](backend/src/types/auth.types.ts) |
| POST `auth/verify-email`, `auth/resend-code` | `email, code` y `email` respectivamente | 200 con usuario y cookies en verificación, mensaje en reenvío; 400 por código inválido, 429 por intentos/cuota | [auth](backend/src/service/auth.service.ts) |
| POST `auth/login`, `auth/refresh`, `auth/logout` | Correo, contraseña y captcha para acceso; cookie refresh para renovación o revocación | 200 mensaje, con usuario para login; 401 identidad/credencial inválida; posible 409 para rotación competida | [controlador](backend/src/controller/auth.controller.ts) |
| POST `auth/forgot-password`, `auth/reset-password` | `email` y `token, password` respectivamente | 200 con mensaje; token inválido o vencido 400 | [reset](backend/src/controller/auth.controller.ts) |
| GET `auth/oauth/google`, `auth/oauth/google/callback` | Contexto de inicio, después `code, state` o `error` | Redirección al proveedor y al dashboard o login; cookies temporales limpiadas en callback | [OAuth](backend/src/controller/oauth.controller.ts) |
| GET `perfil`, `rol/me`, `rol/validos` | Sesión; rol global para válidos | 200 `{profile}`, `{rol}` o `{roles}` | [perfil](backend/src/controller/perfil.controller.ts), [rol](backend/src/controller/rol.controller.ts) |
| GET/PATCH `perfil/altura` | GET sin cuerpo, PATCH `alturaCm` entero positivo hasta 300 | 200 con el resultado de perfil corporal; validación estricta | [ruta](backend/src/routes/perfil.routes.ts) |
| GET `ejercicios`, `ejercicios/grupo/:grupo` | Consulta opcional `modo=casa`, slug para grupo | 200 `{grupos}` o arreglo de ejercicios del grupo | [catálogo](backend/src/controller/ejercicios.controller.ts) |
| POST `imagenes/subir`, PATCH `ejercicios/:id/imagen` | Multipart `imagen` y JSON `imagenUrl` | 200 con información de imagen/asignación; fallo de validación, archivo o proveedor | [carga](backend/src/controller/imagenes.controller.ts), [catálogo](backend/src/controller/ejercicios.controller.ts) |
| GET/POST `rutinas` | `estado=archivadas` opcional en GET; datos de rutina en POST | 200 `{rutinas}`, 201 alta | [rutinas](backend/src/controller/rutinas.controller.ts), [esquemas](backend/src/validator/rutinas.validator.ts) |
| GET/PUT/DELETE `rutinas/:id` | ID de sesión válido en URL; PUT con formulario de rutina | 200 `{rutina}` o mensaje de actualización/eliminación, 404 fuera de alcance | [rutinas](backend/src/controller/rutinas.controller.ts) |
| GET `rutinas/planificacion`; PATCH `rutinas/:id/estado`; POST `rutinas/:id/iniciar` | Consulta sin cuerpo; booleano `archivada`; UUID de nueva sesión en `id` | 200 con planificación, `{archivada}` o `{sesion}`; 409 por rutina archivada | [rutas](backend/src/routes/rutinas.routes.ts), [inicio](backend/src/service/rutinaSesion.ts) |
| GET/POST `entrenamientos` | Listado sin cuerpo; POST con `fecha, series` y `notas` opcionales | 200 `{entrenamientos}`, 201 registro; rechazo de fecha o series inválidas | [validador](backend/src/validator/entrenamientos.validator.ts), [controlador](backend/src/controller/entrenamientos.controller.ts) |
| GET/POST `entrenamientos/activa`; PUT `entrenamientos/activa/:id` | Alta `id, contenido`; guardado `revision, contenido` | 200 `{sesion}` (nullable en consulta); 409 según conflicto de sesión/revisión | [sesión](backend/src/controller/sesionEntrenamiento.controller.ts) |
| POST `entrenamientos/activa/:id/finalizar`, `.../cancelar` | `revision` | 200 `{sesion}` en estado final; validación/propiedad/vigencia | [sesión](backend/src/controller/sesionEntrenamiento.controller.ts) |
| GET `entrenamientos/historial`, `actividad`, `resumen-inicio`, `comparar` | Filtros de historial, calendario `semana, mes, hoy` y fechas según ruta; `anterior, reciente` distintos para comparar | 200 con historial/actividad/resumen/comparación; 400 si filtros inválidos | [historial](backend/src/controller/historial.controller.ts) |
| GET/PATCH/DELETE `entrenamientos/:id` y POST `.../:id/repetir` | ID en ruta; edición de `nombre, notas` o `revision, fecha, contenido`; nuevo UUID en `id` al repetir | 200 detalle o mensaje, 204 corrección, 200 `{sesion}` al repetir, 404 si ajeno | [historial](backend/src/controller/historial.controller.ts), [entrenamientos](backend/src/controller/entrenamientos.controller.ts) |
| GET `entrenamientos/ejercicio/:ejercicioId/progreso`; GET `progreso/deporte`, `progreso/ejercicios/:id` | ID numérico para detalle; `hasta` y `desde` opcional en API de progreso | 200 `{progreso}` en ruta antigua, datos deportivos en ruta nueva; 400 por ID/fechas | [progreso](backend/src/routes/progreso.routes.ts) |
| GET/POST `progreso/peso`; PATCH/DELETE `progreso/peso/:id` | `desde, pagina, orden, grafica` opcionales; alta con UUID y `pesoActualKg`; corrección con peso; baja por ID | 200 consulta, 204 mutaciones; 400 por entradas fuera del esquema | [peso](backend/src/routes/progreso.routes.ts) |
| POST `particular/metrics`; GET `particular/metrics/hoy` | Métricas según modo y datos del día esperado en modo diario | 201/200 `{success,data}` y metadatos según modo; 409 por conflicto diario | [métricas](backend/src/controller/particular.controller.ts), [validación](backend/src/validator/particular.validator.ts) |
| GET/PATCH `nutricion/perfil`; GET `nutricion/resumen-inicio`, `recomendaciones`, `comidas` | PATCH con perfil nutricional, lecturas por sesión | 200 datos propios, objetivos/recomendaciones según perfil y método | [nutrición](backend/src/routes/nutrition.routes.ts), [validación](backend/src/nutrition/validation.ts) |
| GET `nutricion/alimentos`, `alimentos/:id`; POST `aporte`, `aporte/:id` | Filtros de catálogo o ID de alimento; `foodId, quantity, unit` con registro opcional en path | 200 catálogo, detalle o aporte; 400 si formato/unidades inválidos | [nutrición](backend/src/routes/nutrition.routes.ts) |
| GET/POST `nutricion/registros`; PATCH/DELETE `nutricion/registros/:id`; PUT/DELETE `nutricion/favoritos/:id` | Fecha, alimento, comida, cantidad/unidad y filtros según método; ID en mutación individual | 200 historial/edición, 201 alta, 204 baja/favorito | [validación](backend/src/nutrition/validation.ts) |
| GET `sedes`, `gestion/cuentas`, `gestion/clientes-sin-sede`, `sedes/:slug/clientes` | Consulta `correo` exacta o slug según ruta | 200 `{sedes}`, `{cuenta}` o `{clientes}`; 403 de alcance y 404 por cuenta/sede | [gestión](backend/src/controller/gestion.controller.ts) |
| POST `sedes/:slug/clientes`; DELETE `sedes/:slug/clientes/:usuarioId`; POST `auth/create-admin` | `usuarioId, correo`; ID en path para baja; `gymSlugs` para asignación de admin | 201 vínculo, 200 baja/promoción; 409 si cuenta no confirmada o incompatible | [gestión](backend/src/validator/gestion.validator.ts) |
| GET `pagos/opciones`, `pagos/estado`; POST `pagos/wompi/checkout`, `pagos/conciliar` | Rol pagador, referencia o selector de estado, plan/sede y datos del intento según operación | 200 `{opciones}` o `{pago}`, 201 checkout, 200 conciliación; 403/404/409/502/503 según alcance y proveedor | [pagos](backend/src/controller/pagos.controller.ts), [validador](backend/src/validator/pagos.validator.ts) |
| POST `pagos/wompi/webhook` | Evento del proveedor; se verifican firma, ambiente, referencia, moneda e importe | 200 procesado o ignorado según evento; firma inválida 401, ambiente incorrecto 422 | [servicio](backend/src/service/pagos.service.ts) |
| POST `resenas`, GET `resenas/mias`, PATCH/DELETE `resenas/mias/:id` | Calificación, comentario y sede al crear; ID y campos editables para mutación | 201 `{resena}`, 200 listado/edición, 204 baja; 404 si ajena y 409 si hay vigente | [reseñas](backend/src/controller/resenas.controller.ts) |
| GET `resenas/gimnasio/:gymSlug`, `resenas/gestion/gimnasio/:gymSlug`, `resenas/todas` | Slug y filtros opcionales, incluyendo página/límite/nota/texto según ruta | 200 listado o proyección paginada/estadística; 403 en gestión fuera de sede | [validador](backend/src/validator/resenas.validator.ts) |
| POST/PATCH/DELETE `resenas/gestion/:id/respuesta`; PUT/DELETE `resenas/:id/voto-util` | Texto de respuesta, ID de reseña, sin cuerpo para voto/retiro | 201/200 `{respuesta}`, 204 retiro; 200 estado y contador de voto; alcance/autoría validados | [reseñas](backend/src/controller/resenas.controller.ts) |
| POST `resenas/:id/denuncias`; GET `resenas/moderacion/{denuncias,historial,decisiones,ocultas}` | Motivo enumerado y descripción opcional de hasta 500; filtros por página/sede según vista | 200 objeto de operación o listado; 403 en producción | [moderación](backend/src/controller/moderacionResenas.controller.ts) |
| POST `resenas/moderacion/denuncias/:id/decisiones`, `resenas/:id/restaurar` dentro de moderación, `moderacion/depuracion` | Acción/motivo/revisión según variante; sin cuerpo para depuración | 200 `{ok:true}` o resumen de depuración; 403 en producción, conflicto por revisión obsoleta | [moderación](backend/src/controller/moderacionResenas.controller.ts) |
| GET de reportes, por cada combinación de alcance y formato de 8.1 | `desde, hasta` opcionales; slug en URL para sede | 200 archivo; 400 filtros, 403 alcance, 404 sede, 422 límites, 429 cuota, 503 si auditoría obligatoria falla | [reportes](backend/src/routes/reportesPersonales.routes.ts), [auditoría](backend/src/middleware/auditoriaReportes.middleware.ts) |

**Consumo y compatibilidad.** El webhook Wompi y callback OAuth tienen consumidores externos. La raíz de salud, `rol/validos`, depuración manual y el detalle independiente `nutricion/alimentos/:id` carecen de llamada directa encontrada en UI. El listado normal de entrenamiento, el alta directa y el progreso anterior tienen adaptadores y piezas de compatibilidad; el flujo principal usa sesión activa, historial y progreso nuevo. La ruta de callback Next existe y el callback Express vigente redirige al dashboard en éxito. `ParticularDashboardPage`/DailyTrackerWidget y sus clases tipo utilidad se conservan en el árbol, mientras la página actual monta `ProgressPage`. No se encontró un servicio de mensajería conectado desde CommunicationTab. [APIs web](frontend/src/features), [rutas web](frontend/src/app), [callback](backend/src/controller/oauth.controller.ts).

## 9. Datos y migraciones

PostgreSQL es la fuente persistente. El corte original de Prisma describe 25 modelos y enums de moderación. La ampliación a 28 se documenta en la sección 1.1. `@map` y `@@map` distinguen nombres del cliente y SQL. `? ` indica nullable/opcional en Prisma; las listas de relación son navegaciones del ORM. `@default` registra valores predeterminados; las migraciones contienen tipos SQL, FKs, índices parciales, restricciones y cambios de esquema que Prisma no expresa de manera completa. El catálogo de sedes usa slugs controlados por código; el catálogo nutricional usa IDs del catálogo embebido. No se consultó la base desplegada. La secuencia de archivos de migración es evidencia del repositorio y sus prefijos no prueban cuándo se aplicaron.

```mermaid
erDiagram
    USUARIOS ||--o{ VERIFICATION_CODES : verifica
    USUARIOS ||--o{ PASSWORD_RESET_TOKENS : recupera
    USUARIOS ||--o{ REFRESH_TOKENS : renueva
    USUARIOS ||--o{ ADMIN_SEDES : administra
    USUARIOS ||--o| MIEMBROS_SEDE : pertenece
    USUARIOS ||--o{ PAGOS_INTENTOS : inicia
    USUARIOS ||--o{ AUDITORIA_ROLES : registra
    USUARIOS ||--o{ RUTINAS : planifica
    RUTINAS ||--o{ RUTINA_EJERCICIOS : contiene
    EJERCICIOS ||--o{ RUTINA_EJERCICIOS : referencia
    USUARIOS ||--o{ ENTRENAMIENTOS : realiza
    ENTRENAMIENTOS ||--o{ SERIES_ENTRENAMIENTO : registra
    EJERCICIOS ||--o{ SERIES_ENTRENAMIENTO : mide
    USUARIOS ||--o{ METRICAS_DIARIAS : mide
    USUARIOS ||--o{ RESENAS : escribe
    RESENAS ||--o{ VOTOS_UTILES_RESENAS : recibe
    RESENAS ||--o| RESPUESTAS_RESENAS : recibe
    RESENAS o|--o{ DENUNCIAS_RESENAS : recibe
    RESENAS ||--o{ DENUNCIAS_RESENAS_PRIVADAS : recibe
    DENUNCIAS_RESENAS o|--o{ DECISIONES_MODERACION_RESENAS : tramita
    DENUNCIAS_RESENAS ||--o| DENUNCIAS_RESENAS_PRIVADAS : reserva
    RESENAS o|--o{ DECISIONES_MODERACION_RESENAS : registra
    USUARIOS ||--o| NUTRICION_PERFILES : configura
    USUARIOS ||--o{ NUTRICION_REFERENCIAS : calcula
    USUARIOS ||--o{ NUTRICION_REGISTROS : registra
    USUARIOS ||--o{ NUTRICION_FAVORITOS : guarda
```

El diagrama sintetiza las relaciones principales. El origen de rutina en entrenamiento es un snapshot JSON; la relación histórica se conserva sin FK a rutinas. El diccionario conserva cardinalidad, tipos y opciones declaradas, incluidos casos con identificadores históricos sin FK. Auditoría de reportes conserva eventos y contexto de actor/alcance.

### 9.1 Diccionario de datos

#### usuarios

[Usuario](backend/prisma/schema.prisma#L10)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `idusuario` | `idusuario` | `String` | Obligatorio | `@id @db.Uuid` |
| `nombres` | `nombres` | `String` | Obligatorio | `@db.VarChar` |
| `apellidos` | `apellidos` | `String` | Obligatorio | `@db.VarChar` |
| `correo` | `correo` | `String` | Obligatorio | `@unique @db.VarChar` |
| `passwordHash` | `password_hash` | `String?` | Opcional | `@map("password_hash") @db.VarChar` |
| `tipoUsuario` | `tipo_usuario` | `String` | Obligatorio | `@default("cliente") @map("tipo_usuario") @db.VarChar` |
| `emailVerified` | `email_verified` | `Boolean` | Obligatorio | `@default(false) @map("email_verified")` |
| `provider` | `provider` | `String` | Obligatorio | `@default("email") @db.VarChar` |
| `providerId` | `provider_id` | `String?` | Opcional | `@map("provider_id") @db.VarChar` |
| `tiempoRegistrado` | `tiempo_registrado` | `DateTime` | Obligatorio | `@default(now()) @map("tiempo_registrado") @db.Timestamptz(6)` |
| `tiempoDuracionInscripcion` | `tiempo_duracion_inscripcion` | `String` | Obligatorio | `@default("30 days") @map("tiempo_duracion_inscripcion") @db.VarChar` |
| `bloqueadoHasta` | `bloqueado_hasta` | `DateTime?` | Opcional | `@map("bloqueado_hasta") @db.Timestamptz(6)` |
| `intentosFallidos` | `intentos_fallidos` | `Int` | Obligatorio | `@default(0) @map("intentos_fallidos")` |
| `alturaCm` | `altura_cm` | `Int?` | Opcional | `@map("altura_cm")` |
| `nutricion` | — | `NutricionPerfil?` | Relación | — |
| `referenciasNutricion` | — | `NutricionReferencia[]` | Relación | — |
| `registrosNutricion` | — | `NutricionRegistro[]` | Relación | — |
| `favoritosNutricion` | — | `NutricionFavorito[]` | Relación | — |
| `entrenamientos` | — | `Entrenamiento[]` | Relación | — |
| `passwordResetTokens` | — | `PasswordResetToken[]` | Relación | — |
| `refreshTokens` | — | `RefreshToken[]` | Relación | — |
| `rutinas` | — | `Rutina[]` | Relación | — |
| `seriesEntrenamiento` | — | `SerieEntrenamiento[]` | Relación | — |
| `verificationCodes` | — | `VerificationCode[]` | Relación | — |
| `resenas` | — | `Resena[]` | Relación | — |
| `votosUtilesResenas` | — | `VotoUtilResena[]` | Relación | — |
| `denunciasPrivadas` | — | `DenunciaResenaPrivada[]` | Relación | — |
| `decisionesResenas` | — | `DecisionModeracionResena[]` | Relación | — |
| `respuestasResenaCreadas` | — | `RespuestaResena[]` | Relación | `@relation("RespuestaResenaCreador")` |
| `respuestasResenaEditadas` | — | `RespuestaResena[]` | Relación | `@relation("RespuestaResenaEditor")` |
| `respuestasResenaRetiradas` | — | `RespuestaResena[]` | Relación | `@relation("RespuestaResenaRetiro")` |
| `metricasDiarias` | — | `MetricaDiaria[]` | Relación | — |
| `adminSedes` | — | `AdminSede[]` | Relación | — |
| `pagosIntentos` | — | `PagoIntento[]` | Relación | — |
| `miembroSede` | — | `MiembroSede?` | Relación | `@relation("MiembroSedeUsuario")` |
| `miembrosAsignados` | — | `MiembroSede[]` | Relación | `@relation("MiembroSedeAsignador")` |
| `auditoriaRoles` | — | `AuditoriaRol[]` | Relación | `@relation("AuditoriaRolUsuario")` |
| `auditoriaAcciones` | — | `AuditoriaRol[]` | Relación | `@relation("AuditoriaRolActor")` |

Declaraciones de tabla · `@@map("usuarios")`

#### ejercicios

[Ejercicio](backend/prisma/schema.prisma#L56)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `BigInt` | Obligatorio | `@id @default(autoincrement())` |
| `grupoSlug` | `grupo_slug` | `String` | Obligatorio | `@map("grupo_slug")` |
| `grupoNombre` | `grupo_nombre` | `String` | Obligatorio | `@map("grupo_nombre")` |
| `nombre` | `nombre` | `String` | Obligatorio | — |
| `slug` | `slug` | `String` | Obligatorio | — |
| `equipo` | `equipo` | `String?` | Opcional | — |
| `musculoPrincipal` | `musculo_principal` | `String?` | Opcional | `@map("musculo_principal")` |
| `descripcion` | `descripcion` | `String?` | Opcional | — |
| `consejo` | `consejo` | `String?` | Opcional | — |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `imagenUrl` | `imagen_url` | `String?` | Opcional | `@map("imagen_url")` |
| `videoUrl` | `video_url` | `String?` | Opcional | `@map("video_url")` |
| `rutinaEjercicios` | — | `RutinaEjercicio[]` | Relación | — |
| `seriesEntrenamiento` | — | `SerieEntrenamiento[]` | Relación | — |

Declaraciones de tabla · `@@unique([grupoSlug, slug])`, `@@map("ejercicios")`

#### entrenamientos

[Entrenamiento](backend/prisma/schema.prisma#L77)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `fecha` | `fecha` | `DateTime` | Obligatorio | `@default(now()) @db.Date` |
| `notas` | `notas` | `String?` | Opcional | — |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `nombre` | `nombre` | `String?` | Opcional | — |
| `estado` | `estado` | `String` | Obligatorio | `@default("finalizado")` |
| `iniciadoEn` | `iniciado_en` | `DateTime?` | Opcional | `@map("iniciado_en") @db.Timestamptz(6)` |
| `finalizadoEn` | `finalizado_en` | `DateTime?` | Opcional | `@map("finalizado_en") @db.Timestamptz(6)` |
| `revision` | `revision` | `Int` | Obligatorio | `@default(0)` |
| `sesion` | `sesion` | `Json?` | Opcional | — |
| `rutinaOrigen` | `rutina_origen` | `Json?` | Opcional | `@map("rutina_origen")` |
| `catalogoHistorico` | `catalogo_historico` | `Json?` | Opcional | `@map("catalogo_historico")` |
| `actualizadoEn` | `actualizado_en` | `DateTime?` | Opcional | `@map("actualizado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |
| `seriesEntrenamiento` | — | `SerieEntrenamiento[]` | Relación | — |

Declaraciones de tabla · `@@index([usuarioId, estado, fecha, creadoEn])`, `@@map("entrenamientos")`

#### rutinas

[Rutina](backend/prisma/schema.prisma#L101)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `nombre` | `nombre` | `String` | Obligatorio | — |
| `diaEtiqueta` | `dia_etiqueta` | `String?` | Opcional | `@map("dia_etiqueta")` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `descripcion` | `descripcion` | `String?` | Opcional | — |
| `objetivo` | `objetivo` | `String?` | Opcional | — |
| `notas` | `notas` | `String?` | Opcional | — |
| `dias` | `dias` | `Int[]` | Obligatorio | `@default([])` |
| `archivada` | `archivada` | `Boolean` | Obligatorio | `@default(false)` |
| `actualizadoEn` | `actualizado_en` | `DateTime?` | Opcional | `@updatedAt @map("actualizado_en") @db.Timestamptz(6)` |
| `rutinaEjercicios` | — | `RutinaEjercicio[]` | Relación | — |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId, archivada])`, `@@map("rutinas")`

#### rutina_ejercicios

[RutinaEjercicio](backend/prisma/schema.prisma#L122)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `BigInt` | Obligatorio | `@id @default(autoincrement())` |
| `rutinaId` | `rutina_id` | `String` | Obligatorio | `@map("rutina_id") @db.Uuid` |
| `ejercicioId` | `ejercicio_id` | `BigInt` | Obligatorio | `@map("ejercicio_id")` |
| `orden` | `orden` | `Int` | Obligatorio | — |
| `tipo` | `tipo` | `String?` | Opcional | — |
| `series` | `series` | `Int?` | Opcional | — |
| `repeticiones` | `repeticiones` | `Int?` | Opcional | — |
| `descanso` | `descanso` | `Int?` | Opcional | — |
| `repeticionesMax` | `repeticiones_max` | `Int?` | Opcional | `@map("repeticiones_max")` |
| `pesoKg` | `peso_kg` | `Float?` | Opcional | `@map("peso_kg")` |
| `asistenciaKg` | `asistencia_kg` | `Float?` | Opcional | `@map("asistencia_kg")` |
| `duracionSeg` | `duracion_seg` | `Int?` | Opcional | `@map("duracion_seg")` |
| `distanciaKm` | `distancia_km` | `Float?` | Opcional | `@map("distancia_km")` |
| `notas` | `notas` | `String?` | Opcional | — |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `ejercicio` | — | `Ejercicio` | Relación | `@relation(fields: [ejercicioId], references: [id])` |
| `rutina` | — | `Rutina` | Relación | `@relation(fields: [rutinaId], references: [id], onDelete: Cascade)` |

Declaraciones de tabla · `@@unique([rutinaId, orden])`, `@@map("rutina_ejercicios")`

#### series_entrenamiento

[SerieEntrenamiento](backend/prisma/schema.prisma#L146)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @db.Uuid` |
| `entrenamientoId` | `entrenamiento_id` | `String` | Obligatorio | `@map("entrenamiento_id") @db.Uuid` |
| `ejercicioId` | `ejercicio_id` | `BigInt` | Obligatorio | `@map("ejercicio_id")` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `numeroSerie` | `numero_serie` | `Int` | Obligatorio | `@map("numero_serie")` |
| `repeticiones` | `repeticiones` | `Int?` | Opcional | — |
| `pesoKg` | `peso_kg` | `Decimal?` | Opcional | `@map("peso_kg") @db.Decimal` |
| `tipo` | `tipo` | `String?` | Opcional | — |
| `duracionSeg` | `duracion_seg` | `Int?` | Opcional | `@map("duracion_seg")` |
| `distanciaKm` | `distancia_km` | `Decimal?` | Opcional | `@map("distancia_km") @db.Decimal` |
| `asistenciaKg` | `asistencia_kg` | `Decimal?` | Opcional | `@map("asistencia_kg") @db.Decimal` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `ejercicio` | — | `Ejercicio` | Relación | `@relation(fields: [ejercicioId], references: [id])` |
| `entrenamiento` | — | `Entrenamiento` | Relación | `@relation(fields: [entrenamientoId], references: [id], onDelete: Cascade)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId, ejercicioId])`, `@@index([entrenamientoId])`, `@@map("series_entrenamiento")`

#### verification_codes

[VerificationCode](backend/prisma/schema.prisma#L169)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `codeHash` | `code_hash` | `String` | Obligatorio | `@map("code_hash") @db.VarChar` |
| `expiresAt` | `expires_at` | `DateTime` | Obligatorio | `@map("expires_at") @db.Timestamptz(6)` |
| `used` | `used` | `Boolean` | Obligatorio | `@default(false)` |
| `intentos` | `intentos` | `Int` | Obligatorio | `@default(0)` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId])`, `@@map("verification_codes")`

#### password_reset_tokens

[PasswordResetToken](backend/prisma/schema.prisma#L184)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `tokenHash` | `token_hash` | `String` | Obligatorio | `@map("token_hash") @db.VarChar` |
| `expiresAt` | `expires_at` | `DateTime` | Obligatorio | `@map("expires_at") @db.Timestamptz(6)` |
| `used` | `used` | `Boolean` | Obligatorio | `@default(false)` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId])`, `@@map("password_reset_tokens")`

#### refresh_tokens

[RefreshToken](backend/prisma/schema.prisma#L198)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `tokenHash` | `token_hash` | `String` | Obligatorio | `@unique @map("token_hash") @db.VarChar` |
| `expiresAt` | `expires_at` | `DateTime` | Obligatorio | `@map("expires_at") @db.Timestamptz(6)` |
| `revoked` | `revoked` | `Boolean` | Obligatorio | `@default(false)` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId])`, `@@map("refresh_tokens")`

#### resenas

[Resena](backend/prisma/schema.prisma#L212)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `gymSlug` | `gym_slug` | `String` | Obligatorio | `@map("gym_slug") @db.VarChar` |
| `calificacion` | `calificacion` | `Int` | Obligatorio | — |
| `comentario` | `comentario` | `String` | Obligatorio | `@db.Text` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |
| `respuesta` | — | `RespuestaResena?` | Relación | — |
| `votosUtiles` | — | `VotoUtilResena[]` | Relación | — |
| `visibilidad` | `visibilidad` | `VisibilidadResena` | Obligatorio | `@default(VISIBLE)` |
| `revision` | `revision` | `Int` | Obligatorio | `@default(1)` |
| `denuncias` | — | `DenunciaResena[]` | Relación | — |
| `denunciasPrivadas` | — | `DenunciaResenaPrivada[]` | Relación | — |
| `decisiones` | — | `DecisionModeracionResena[]` | Relación | — |

Declaraciones de tabla · `@@index([usuarioId])`, `@@index([gymSlug, creadoEn])`, `@@index([visibilidad, gymSlug, creadoEn])`, `@@map("resenas")`

#### VisibilidadResena

[VisibilidadResena](backend/prisma/schema.prisma#L235)

Valores en orden declarado · `VISIBLE`, `OCULTA`

#### MotivoDenunciaResena

[MotivoDenunciaResena](backend/prisma/schema.prisma#L240)

Valores en orden declarado · `ACOSO`, `SPAM`, `DATOS_PERSONALES`, `FRAUDE`, `OTRO`

#### EstadoDenunciaResena

[EstadoDenunciaResena](backend/prisma/schema.prisma#L248)

Valores en orden declarado · `PENDIENTE`, `DERIVADA`, `RESUELTA`

#### AccionModeracionResena

[AccionModeracionResena](backend/prisma/schema.prisma#L254)

Valores en orden declarado · `DERIVAR`, `RESOLVER`, `OCULTAR`, `RESTAURAR`

#### MotivoModeracionResena

[MotivoModeracionResena](backend/prisma/schema.prisma#L261)

Valores en orden declarado · `ACOSO`, `SPAM`, `DATOS_PERSONALES`, `FRAUDE`, `SIN_INFRACCION`, `CONTENIDO_CORREGIDO`, `REQUIERE_REVISION`

#### denuncias_resenas

[DenunciaResena](backend/prisma/schema.prisma#L271)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `resenaId` | `resena_id` | `String?` | Opcional | `@map("resena_id") @db.Uuid` |
| `gymSlug` | `gym_slug` | `String` | Obligatorio | `@map("gym_slug") @db.VarChar(64)` |
| `motivo` | `motivo` | `MotivoDenunciaResena` | Obligatorio | — |
| `estado` | `estado` | `EstadoDenunciaResena` | Obligatorio | `@default(PENDIENTE)` |
| `revision` | `revision` | `Int` | Obligatorio | — |
| `prioritaria` | `prioritaria` | `Boolean` | Obligatorio | `@default(false)` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `revisarEn` | `revisar_en` | `DateTime` | Obligatorio | `@map("revisar_en") @db.Timestamptz(6)` |
| `resueltoEn` | `resuelto_en` | `DateTime?` | Opcional | `@map("resuelto_en") @db.Timestamptz(6)` |
| `eliminarEn` | `eliminar_en` | `DateTime?` | Opcional | `@map("eliminar_en") @db.Timestamptz(6)` |
| `resena` | — | `Resena?` | Relación | `@relation(fields: [resenaId], references: [id], onDelete: SetNull)` |
| `datosPrivados` | — | `DenunciaResenaPrivada?` | Relación | — |
| `decisiones` | — | `DecisionModeracionResena[]` | Relación | — |

Declaraciones de tabla · `@@index([gymSlug, estado, creadoEn])`, `@@index([resenaId])`, `@@index([estado, revisarEn])`, `@@index([eliminarEn])`, `@@map("denuncias_resenas")`

#### denuncias_resenas_privadas

[DenunciaResenaPrivada](backend/prisma/schema.prisma#L294)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `denunciaId` | `denuncia_id` | `String` | Obligatorio | `@id @map("denuncia_id") @db.Uuid` |
| `resenaId` | `resena_id` | `String` | Obligatorio | `@map("resena_id") @db.Uuid` |
| `denuncianteId` | `denunciante_id` | `String` | Obligatorio | `@map("denunciante_id") @db.Uuid` |
| `descripcion` | `descripcion` | `String?` | Opcional | `@db.VarChar(500)` |
| `vencerEn` | `vencer_en` | `DateTime` | Obligatorio | `@map("vencer_en") @db.Timestamptz(6)` |
| `denuncia` | — | `DenunciaResena` | Relación | `@relation(fields: [denunciaId], references: [id], onDelete: Cascade)` |
| `resena` | — | `Resena` | Relación | `@relation(fields: [resenaId], references: [id], onDelete: Cascade)` |
| `denunciante` | — | `Usuario` | Relación | `@relation(fields: [denuncianteId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@unique([resenaId, denuncianteId])`, `@@index([denuncianteId])`, `@@index([vencerEn])`, `@@map("denuncias_resenas_privadas")`

#### decisiones_moderacion_resenas

[DecisionModeracionResena](backend/prisma/schema.prisma#L310)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `denunciaId` | `denuncia_id` | `String?` | Opcional | `@map("denuncia_id") @db.Uuid` |
| `resenaId` | `resena_id` | `String?` | Opcional | `@map("resena_id") @db.Uuid` |
| `actorId` | `actor_id` | `String?` | Opcional | `@map("actor_id") @db.Uuid` |
| `gymSlug` | `gym_slug` | `String` | Obligatorio | `@map("gym_slug") @db.VarChar(64)` |
| `accion` | `accion` | `AccionModeracionResena` | Obligatorio | — |
| `motivo` | `motivo` | `MotivoModeracionResena` | Obligatorio | — |
| `anterior` | `anterior` | `VisibilidadResena?` | Opcional | — |
| `posterior` | `posterior` | `VisibilidadResena?` | Opcional | — |
| `estado` | `estado` | `EstadoDenunciaResena?` | Opcional | — |
| `revision` | `revision` | `Int?` | Opcional | — |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `eliminarEn` | `eliminar_en` | `DateTime?` | Opcional | `@map("eliminar_en") @db.Timestamptz(6)` |
| `denuncia` | — | `DenunciaResena?` | Relación | `@relation(fields: [denunciaId], references: [id], onDelete: Cascade)` |
| `resena` | — | `Resena?` | Relación | `@relation(fields: [resenaId], references: [id], onDelete: SetNull)` |
| `actor` | — | `Usuario?` | Relación | `@relation(fields: [actorId], references: [idusuario], onDelete: SetNull)` |

Declaraciones de tabla · `@@index([denunciaId, creadoEn])`, `@@index([resenaId, creadoEn])`, `@@index([actorId])`, `@@index([eliminarEn])`, `@@map("decisiones_moderacion_resenas")`

#### votos_utiles_resenas

[VotoUtilResena](backend/prisma/schema.prisma#L335)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `resenaId` | `resena_id` | `String` | Obligatorio | `@map("resena_id") @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `resena` | — | `Resena` | Relación | `@relation(fields: [resenaId], references: [id], onDelete: Cascade)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@id([resenaId, usuarioId])`, `@@index([usuarioId])`, `@@map("votos_utiles_resenas")`

#### respuestas_resenas

[RespuestaResena](backend/prisma/schema.prisma#L348)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `resenaId` | `resena_id` | `String` | Obligatorio | `@id @map("resena_id") @db.Uuid` |
| `texto` | `texto` | `String` | Obligatorio | `@db.Text` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `actualizadoEn` | `actualizado_en` | `DateTime` | Obligatorio | `@updatedAt @map("actualizado_en") @db.Timestamptz(6)` |
| `creadoPorId` | `creado_por_id` | `String?` | Opcional | `@map("creado_por_id") @db.Uuid` |
| `actualizadoPorId` | `actualizado_por_id` | `String?` | Opcional | `@map("actualizado_por_id") @db.Uuid` |
| `eliminadoEn` | `eliminado_en` | `DateTime?` | Opcional | `@map("eliminado_en") @db.Timestamptz(6)` |
| `eliminadoPorId` | `eliminado_por_id` | `String?` | Opcional | `@map("eliminado_por_id") @db.Uuid` |
| `resena` | — | `Resena` | Relación | `@relation(fields: [resenaId], references: [id], onDelete: Cascade)` |
| `creador` | — | `Usuario?` | Relación | `@relation("RespuestaResenaCreador", fields: [creadoPorId], references: [idusuario], onDelete: SetNull)` |
| `editor` | — | `Usuario?` | Relación | `@relation("RespuestaResenaEditor", fields: [actualizadoPorId], references: [idusuario], onDelete: SetNull)` |
| `retiradoPor` | — | `Usuario?` | Relación | `@relation("RespuestaResenaRetiro", fields: [eliminadoPorId], references: [idusuario], onDelete: SetNull)` |

Declaraciones de tabla · `@@index([creadoPorId])`, `@@index([actualizadoPorId])`, `@@index([eliminadoPorId])`, `@@map("respuestas_resenas")`

#### metricas_diarias

[MetricaDiaria](backend/prisma/schema.prisma#L369)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `fecha` | `fecha` | `DateTime` | Obligatorio | `@default(now()) @db.Timestamptz(6)` |
| `diaLocal` | `dia_local` | `DateTime?` | Opcional | `@map("dia_local") @db.Date` |
| `pesoActualKg` | `peso_actual_kg` | `Float?` | Opcional | `@map("peso_actual_kg")` |
| `pesoActualizadoEn` | `peso_actualizado_en` | `DateTime?` | Opcional | `@map("peso_actualizado_en") @db.Timestamptz` |
| `vasosAgua` | `vasos_agua` | `Int` | Obligatorio | `@default(0) @map("vasos_agua")` |
| `entrenamientoCompletado` | `entrenamiento_completado` | `Boolean` | Obligatorio | `@default(false) @map("entrenamiento_completado")` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId, fecha(sort: Desc), id(sort: Desc)])`, `@@map("metricas_diarias")`

#### admin_sedes

[AdminSede](backend/prisma/schema.prisma#L388)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `gymSlug` | `gym_slug` | `String` | Obligatorio | `@map("gym_slug") @db.VarChar(64)` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@unique([usuarioId, gymSlug])`, `@@index([gymSlug])`, `@@map("admin_sedes")`

#### pagos_intentos

[PagoIntento](backend/prisma/schema.prisma#L405)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `referencia` | `referencia` | `String` | Obligatorio | `@unique @db.VarChar(64)` |
| `proveedor` | `proveedor` | `String` | Obligatorio | `@default("wompi") @db.VarChar(20)` |
| `plan` | `plan` | `String` | Obligatorio | `@db.VarChar(40)` |
| `periodo` | `periodo` | `String` | Obligatorio | `@default("mensual") @db.VarChar(20)` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `gymSlug` | `gym_slug` | `String?` | Opcional | `@map("gym_slug") @db.VarChar(64)` |
| `precioUsdCentavos` | `precio_usd_centavos` | `Int?` | Opcional | `@map("precio_usd_centavos")` |
| `tasaUsdCop` | `tasa_usd_cop` | `Decimal?` | Opcional | `@map("tasa_usd_cop") @db.Decimal(12, 4)` |
| `montoEnCentavos` | `monto_en_centavos` | `Int` | Obligatorio | `@map("monto_en_centavos")` |
| `moneda` | `moneda` | `String` | Obligatorio | `@default("COP") @db.VarChar(3)` |
| `estado` | `estado` | `String` | Obligatorio | `@default("PENDIENTE") @db.VarChar(20)` |
| `wompiTransaccionId` | `wompi_transaccion_id` | `String?` | Opcional | `@unique @map("wompi_transaccion_id") @db.VarChar(64)` |
| `wompiEventoEn` | `wompi_evento_en` | `DateTime?` | Opcional | `@map("wompi_evento_en") @db.Timestamptz(6)` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `actualizadoEn` | `actualizado_en` | `DateTime` | Obligatorio | `@updatedAt @map("actualizado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Restrict)` |

Declaraciones de tabla · `@@index([usuarioId])`, `@@index([gymSlug])`, `@@map("pagos_intentos")`

#### miembros_sede

[MiembroSede](backend/prisma/schema.prisma#L442)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@unique @map("usuario_id") @db.Uuid` |
| `gymSlug` | `gym_slug` | `String` | Obligatorio | `@map("gym_slug") @db.VarChar(64)` |
| `asignadoPor` | `asignado_por` | `String?` | Opcional | `@map("asignado_por") @db.Uuid` |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation("MiembroSedeUsuario", fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |
| `asignador` | — | `Usuario?` | Relación | `@relation("MiembroSedeAsignador", fields: [asignadoPor], references: [idusuario], onDelete: SetNull)` |

Declaraciones de tabla · `@@index([gymSlug])`, `@@map("miembros_sede")`

#### auditoria_roles

[AuditoriaRol](backend/prisma/schema.prisma#L461)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `actorId` | `actor_id` | `String?` | Opcional | `@map("actor_id") @db.Uuid` |
| `accion` | `accion` | `String` | Obligatorio | `@db.VarChar(40)` |
| `rolAnterior` | `rol_anterior` | `String` | Obligatorio | `@map("rol_anterior") @db.VarChar(20)` |
| `rolNuevo` | `rol_nuevo` | `String` | Obligatorio | `@map("rol_nuevo") @db.VarChar(20)` |
| `gymSlugs` | `gym_slugs` | `String[]` | Obligatorio | `@map("gym_slugs") @db.VarChar(64)` |
| `origen` | `origen` | `String` | Obligatorio | `@db.VarChar(10)` |
| `motivo` | `motivo` | `String?` | Opcional | — |
| `creadoEn` | `creado_en` | `DateTime` | Obligatorio | `@default(now()) @map("creado_en") @db.Timestamptz(6)` |
| `usuario` | — | `Usuario` | Relación | `@relation("AuditoriaRolUsuario", fields: [usuarioId], references: [idusuario], onDelete: Restrict)` |
| `actor` | — | `Usuario?` | Relación | `@relation("AuditoriaRolActor", fields: [actorId], references: [idusuario], onDelete: SetNull)` |

Declaraciones de tabla · `@@index([usuarioId])`, `@@index([creadoEn])`, `@@map("auditoria_roles")`

#### auditoria_reportes

[AuditoriaReporte](backend/prisma/schema.prisma#L481)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(dbgenerated("gen_random_uuid()")) @db.Uuid` |
| `solicitudId` | `solicitud_id` | `String` | Obligatorio | `@map("solicitud_id") @db.Uuid` |
| `actorId` | `actor_id` | `String` | Obligatorio | `@map("actor_id") @db.Uuid` |
| `tipoReporte` | `tipo_reporte` | `String` | Obligatorio | `@map("tipo_reporte") @db.VarChar(20)` |
| `formato` | `formato` | `String` | Obligatorio | `@db.VarChar(3)` |
| `alcance` | `alcance` | `String?` | Opcional | `@db.VarChar(12)` |
| `sedeSlug` | `sede_slug` | `String?` | Opcional | `@map("sede_slug") @db.VarChar(64)` |
| `ocurridoEn` | `ocurrido_en` | `DateTime` | Obligatorio | `@map("ocurrido_en") @db.Timestamptz(6)` |
| `evento` | `evento` | `String` | Obligatorio | `@db.VarChar(24)` |
| `resultado` | `resultado` | `String` | Obligatorio | `@db.VarChar(32)` |

Declaraciones de tabla · `@@unique([solicitudId, evento])`, `@@index([actorId, ocurridoEn])`, `@@index([ocurridoEn])`, `@@map("auditoria_reportes")`

#### nutricion_perfiles

[NutricionPerfil](backend/prisma/schema.prisma#L500)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@id @map("usuario_id") @db.Uuid` |
| `birthYear` | `birth_year` | `Int` | Obligatorio | `@map("birth_year")` |
| `activity` | `activity` | `String` | Obligatorio | — |
| `goal` | `goal` | `String` | Obligatorio | — |
| `preference` | `preference` | `String` | Obligatorio | — |
| `allergens` | `allergens` | `String[]` | Obligatorio | — |
| `needsProfessional` | `needs_professional` | `Boolean` | Obligatorio | `@map("needs_professional")` |
| `tracking` | `tracking` | `Boolean` | Obligatorio | `@default(true)` |
| `zone` | `zone` | `String` | Obligatorio | — |
| `createdAt` | `created_at` | `DateTime` | Obligatorio | `@default(now()) @map("created_at") @db.Timestamptz` |
| `updatedAt` | `updated_at` | `DateTime` | Obligatorio | `@updatedAt @map("updated_at") @db.Timestamptz` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@map("nutricion_perfiles")`

#### nutricion_referencias

[NutricionReferencia](backend/prisma/schema.prisma#L517)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `day` | `day` | `DateTime` | Obligatorio | `@db.Date` |
| `createdAt` | `created_at` | `DateTime` | Obligatorio | `@default(now()) @map("created_at") @db.Timestamptz` |
| `goal` | `goal` | `String` | Obligatorio | — |
| `weight` | `weight` | `Float?` | Opcional | — |
| `minimum` | `minimum` | `Int?` | Opcional | — |
| `maximum` | `maximum` | `Int?` | Opcional | — |
| `method` | `method` | `String` | Obligatorio | — |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId, day, createdAt, id])`, `@@map("nutricion_referencias")`

#### nutricion_registros

[NutricionRegistro](backend/prisma/schema.prisma#L533)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `id` | `id` | `String` | Obligatorio | `@id @default(uuid(7)) @db.Uuid` |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `foodId` | `food_id` | `Int` | Obligatorio | `@map("food_id")` |
| `snapshot` | `snapshot` | `Json` | Obligatorio | — |
| `quantity` | `quantity` | `Float` | Obligatorio | — |
| `unit` | `unit` | `String` | Obligatorio | — |
| `grams` | `grams` | `Float` | Obligatorio | — |
| `protein` | `protein` | `Float` | Obligatorio | — |
| `meal` | `meal` | `String?` | Opcional | — |
| `day` | `day` | `DateTime` | Obligatorio | `@db.Date` |
| `createdAt` | `created_at` | `DateTime` | Obligatorio | `@default(now()) @map("created_at") @db.Timestamptz` |
| `updatedAt` | `updated_at` | `DateTime` | Obligatorio | `@updatedAt @map("updated_at") @db.Timestamptz` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@index([usuarioId, day, createdAt])`, `@@map("nutricion_registros")`

#### nutricion_favoritos

[NutricionFavorito](backend/prisma/schema.prisma#L552)

| Campo Prisma | Columna SQL | Tipo | Presencia | Claves, tipo nativo y atributos |
| --- | --- | --- | --- | --- |
| `usuarioId` | `usuario_id` | `String` | Obligatorio | `@map("usuario_id") @db.Uuid` |
| `foodId` | `food_id` | `Int` | Obligatorio | `@map("food_id")` |
| `createdAt` | `created_at` | `DateTime` | Obligatorio | `@default(now()) @map("created_at") @db.Timestamptz` |
| `usuario` | — | `Usuario` | Relación | `@relation(fields: [usuarioId], references: [idusuario], onDelete: Cascade)` |

Declaraciones de tabla · `@@id([usuarioId, foodId])`, `@@map("nutricion_favoritos")`

### 9.2 Historial DDL e integridad complementaria

Las operaciones DDL listadas abajo complementan el diccionario. Las restricciones pueden cambiar entre migraciones, por lo que importa el orden.

<details>
<summary>20261009234309_init</summary>

[migration.sql](backend/prisma/migrations/20261009234309_init/migration.sql)

```sql
CREATE TABLE "usuarios" (
CREATE TABLE "ejercicios" (
CREATE TABLE "entrenamientos" (
CREATE TABLE "rutinas" (
CREATE TABLE "rutina_ejercicios" (
CREATE TABLE "series_entrenamiento" (
CREATE TABLE "verification_codes" (
CREATE TABLE "password_reset_tokens" (
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");
CREATE UNIQUE INDEX "ejercicios_grupo_slug_slug_key" ON "ejercicios"("grupo_slug", "slug");
CREATE UNIQUE INDEX "rutina_ejercicios_rutina_id_orden_key" ON "rutina_ejercicios"("rutina_id", "orden");
CREATE INDEX "verification_codes_usuario_id_idx" ON "verification_codes"("usuario_id");
CREATE INDEX "password_reset_tokens_usuario_id_idx" ON "password_reset_tokens"("usuario_id");
ALTER TABLE "entrenamientos" ADD CONSTRAINT "entrenamientos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rutinas" ADD CONSTRAINT "rutinas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rutina_ejercicios" ADD CONSTRAINT "rutina_ejercicios_rutina_id_fkey" FOREIGN KEY ("rutina_id") REFERENCES "rutinas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rutina_ejercicios" ADD CONSTRAINT "rutina_ejercicios_ejercicio_id_fkey" FOREIGN KEY ("ejercicio_id") REFERENCES "ejercicios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "series_entrenamiento" ADD CONSTRAINT "series_entrenamiento_entrenamiento_id_fkey" FOREIGN KEY ("entrenamiento_id") REFERENCES "entrenamientos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "series_entrenamiento" ADD CONSTRAINT "series_entrenamiento_ejercicio_id_fkey" FOREIGN KEY ("ejercicio_id") REFERENCES "ejercicios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "series_entrenamiento" ADD CONSTRAINT "series_entrenamiento_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "verification_codes" ADD CONSTRAINT "verification_codes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
```

</details>

<details>
<summary>20261015015208_login_refresh_tokens</summary>

[migration.sql](backend/prisma/migrations/20261015015208_login_refresh_tokens/migration.sql)

```sql
ALTER TABLE "usuarios" ADD COLUMN     "bloqueado_hasta" TIMESTAMPTZ,
CREATE TABLE "refresh_tokens" (
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_usuario_id_idx" ON "refresh_tokens"("usuario_id");
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
```

</details>

<details>
<summary>20261119090000_add_resenas</summary>

[migration.sql](backend/prisma/migrations/20261119090000_add_resenas/migration.sql)

```sql
CREATE TABLE "resenas" (
CREATE INDEX "resenas_usuario_id_idx" ON "resenas"("usuario_id");
CREATE INDEX "resenas_gym_slug_creado_en_idx" ON "resenas"("gym_slug", "creado_en");
ALTER TABLE "resenas"
ADD CONSTRAINT "resenas_usuario_id_fkey"
```

</details>

<details>
<summary>20261120170000_add_uuid_v7</summary>

[migration.sql](backend/prisma/migrations/20261120170000_add_uuid_v7/migration.sql)

```sql
```

</details>

<details>
<summary>20261122000000_sync_drift</summary>

[migration.sql](backend/prisma/migrations/20261122000000_sync_drift/migration.sql)

```sql
ALTER TABLE "ejercicios" ADD COLUMN IF NOT EXISTS "imagen_url" TEXT;
ALTER TABLE "ejercicios" ADD COLUMN IF NOT EXISTS "video_url" TEXT;
ALTER TABLE "resenas" ALTER COLUMN "comentario" SET DATA TYPE TEXT;
CREATE TABLE IF NOT EXISTS "metricas_diarias" (
ALTER TABLE "metricas_diarias"
ADD CONSTRAINT "metricas_diarias_usuario_id_fkey"
```

</details>

<details>
<summary>20261123120000_pagos_wompi</summary>

[migration.sql](backend/prisma/migrations/20261123120000_pagos_wompi/migration.sql)

```sql
CREATE TABLE "admin_sedes" (
CREATE TABLE "pagos_intentos" (
CREATE INDEX "admin_sedes_gym_slug_idx" ON "admin_sedes"("gym_slug");
CREATE UNIQUE INDEX "admin_sedes_usuario_id_gym_slug_key" ON "admin_sedes"("usuario_id", "gym_slug");
CREATE UNIQUE INDEX "pagos_intentos_referencia_key" ON "pagos_intentos"("referencia");
CREATE INDEX "pagos_intentos_usuario_id_idx" ON "pagos_intentos"("usuario_id");
CREATE INDEX "pagos_intentos_gym_slug_idx" ON "pagos_intentos"("gym_slug");
ALTER TABLE "admin_sedes" ADD CONSTRAINT "admin_sedes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pagos_intentos" ADD CONSTRAINT "pagos_intentos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE RESTRICT ON UPDATE CASCADE;
```

</details>

<details>
<summary>20261124090000_pagos_precio_usd</summary>

[migration.sql](backend/prisma/migrations/20261124090000_pagos_precio_usd/migration.sql)

```sql
ALTER TABLE "pagos_intentos"
ALTER TABLE "pagos_intentos"
ADD CONSTRAINT "pagos_intentos_conversion_valida" CHECK (
ALTER TABLE "pagos_intentos"
ADD CONSTRAINT "pagos_intentos_periodo_valido" CHECK ("periodo" IN ('mensual'));
```

</details>

<details>
<summary>20261124150000_pagos_webhook_wompi</summary>

[migration.sql](backend/prisma/migrations/20261124150000_pagos_webhook_wompi/migration.sql)

```sql
ALTER TABLE "pagos_intentos"
CREATE UNIQUE INDEX "pagos_intentos_wompi_transaccion_id_key" ON "pagos_intentos"("wompi_transaccion_id");
ALTER TABLE "pagos_intentos"
ADD CONSTRAINT "pagos_intentos_estado_valido" CHECK (
```

</details>

<details>
<summary>20261124200000_roles_sedes_auditoria</summary>

[migration.sql](backend/prisma/migrations/20261124200000_roles_sedes_auditoria/migration.sql)

```sql
CREATE TABLE "miembros_sede" (
CREATE TABLE "auditoria_roles" (
CREATE UNIQUE INDEX "miembros_sede_usuario_id_key" ON "miembros_sede"("usuario_id");
CREATE INDEX "miembros_sede_gym_slug_idx" ON "miembros_sede"("gym_slug");
CREATE INDEX "auditoria_roles_usuario_id_idx" ON "auditoria_roles"("usuario_id");
CREATE INDEX "auditoria_roles_creado_en_idx" ON "auditoria_roles"("creado_en");
ALTER TABLE "miembros_sede" ADD CONSTRAINT "miembros_sede_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "miembros_sede" ADD CONSTRAINT "miembros_sede_asignado_por_fkey" FOREIGN KEY ("asignado_por") REFERENCES "usuarios"("idusuario") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "auditoria_roles" ADD CONSTRAINT "auditoria_roles_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auditoria_roles" ADD CONSTRAINT "auditoria_roles_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "usuarios"("idusuario") ON DELETE SET NULL ON UPDATE CASCADE;
```

</details>

<details>
<summary>20261125120000_metricas_dia_local_nullable</summary>

[migration.sql](backend/prisma/migrations/20261125120000_metricas_dia_local_nullable/migration.sql)

```sql
ALTER TABLE "metricas_diarias" ADD COLUMN "dia_local" DATE;
```

</details>

<details>
<summary>20261127120000_agregar_auditoria_reportes</summary>

[migration.sql](backend/prisma/migrations/20261127120000_agregar_auditoria_reportes/migration.sql)

```sql
CREATE TABLE "public"."auditoria_reportes" (
CHECK ("tipo_reporte" IN ('resenas', 'progreso', 'rutinas', 'ejercicios', 'membresias')),
CREATE UNIQUE INDEX "auditoria_reportes_solicitud_id_evento_key"
CREATE INDEX "auditoria_reportes_actor_id_ocurrido_en_idx"
CREATE INDEX "auditoria_reportes_ocurrido_en_idx"
```

</details>

<details>
<summary>20261128090000_training_session</summary>

[migration.sql](backend/prisma/migrations/20261128090000_training_session/migration.sql)

```sql
ALTER TABLE "entrenamientos"
ADD CONSTRAINT "entrenamientos_estado_check" CHECK ("estado" IN ('en_curso', 'finalizado', 'cancelado'));
CREATE UNIQUE INDEX "entrenamientos_activo_por_usuario"
CREATE INDEX "entrenamientos_usuario_id_estado_fecha_creado_en_idx"
ALTER TABLE "series_entrenamiento"
CREATE INDEX "series_entrenamiento_usuario_id_ejercicio_id_idx"
CREATE INDEX "series_entrenamiento_entrenamiento_id_idx"
```

</details>

<details>
<summary>20261128100000_routine_training_plan</summary>

[migration.sql](backend/prisma/migrations/20261128100000_routine_training_plan/migration.sql)

```sql
ALTER TABLE "rutina_ejercicios"
```

</details>

<details>
<summary>20261128110000_routines_redesign</summary>

[migration.sql](backend/prisma/migrations/20261128110000_routines_redesign/migration.sql)

```sql
ALTER TABLE "rutinas"
ADD CONSTRAINT "rutinas_dias_validos" CHECK (
CREATE INDEX "rutinas_usuario_id_archivada_idx" ON "rutinas"("usuario_id", "archivada");
ALTER TABLE "rutina_ejercicios"
ADD CONSTRAINT "rutina_ejercicios_objetivos_validos" CHECK (
```

</details>

<details>
<summary>20261129100000_nutrition</summary>

[migration.sql](backend/prisma/migrations/20261129100000_nutrition/migration.sql)

```sql
CREATE TABLE "nutricion_perfiles" (
CREATE TABLE "nutricion_referencias" (
CREATE TABLE "nutricion_registros" (
CREATE TABLE "nutricion_favoritos" (
CREATE INDEX "nutricion_referencias_usuario_id_day_created_at_id_idx" ON "nutricion_referencias"("usuario_id", "day", "created_at", "id");
CREATE INDEX "nutricion_registros_usuario_id_day_created_at_idx" ON "nutricion_registros"("usuario_id", "day", "created_at");
ALTER TABLE "nutricion_perfiles" ADD CONSTRAINT "nutricion_perfiles_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "nutricion_referencias" ADD CONSTRAINT "nutricion_referencias_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "nutricion_registros" ADD CONSTRAINT "nutricion_registros_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "nutricion_favoritos" ADD CONSTRAINT "nutricion_favoritos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "nutricion_registros" ADD CHECK (quantity > 0 AND grams BETWEEN 0.01 AND 10000 AND protein >= 0 AND protein <= grams);
ALTER TABLE "nutricion_referencias" ADD CHECK ((minimum IS NULL AND maximum IS NULL) OR (minimum > 0 AND maximum >= minimum));
```

</details>

<details>
<summary>20261129110000_respuestas_resenas</summary>

[migration.sql](backend/prisma/migrations/20261129110000_respuestas_resenas/migration.sql)

```sql
CREATE TABLE "respuestas_resenas" (
CREATE INDEX "respuestas_resenas_creado_por_id_idx" ON "respuestas_resenas"("creado_por_id");
CREATE INDEX "respuestas_resenas_actualizado_por_id_idx" ON "respuestas_resenas"("actualizado_por_id");
CREATE INDEX "respuestas_resenas_eliminado_por_id_idx" ON "respuestas_resenas"("eliminado_por_id");
ALTER TABLE "respuestas_resenas" ADD CONSTRAINT "respuestas_resenas_resena_id_fkey"
ALTER TABLE "respuestas_resenas" ADD CONSTRAINT "respuestas_resenas_creado_por_id_fkey"
ALTER TABLE "respuestas_resenas" ADD CONSTRAINT "respuestas_resenas_actualizado_por_id_fkey"
ALTER TABLE "respuestas_resenas" ADD CONSTRAINT "respuestas_resenas_eliminado_por_id_fkey"
```

</details>

<details>
<summary>20261129120000_votos_utiles_resenas</summary>

[migration.sql](backend/prisma/migrations/20261129120000_votos_utiles_resenas/migration.sql)

```sql
CREATE TABLE "votos_utiles_resenas" (
CREATE INDEX "votos_utiles_resenas_usuario_id_idx" ON "votos_utiles_resenas"("usuario_id");
ALTER TABLE "votos_utiles_resenas" ADD CONSTRAINT "votos_utiles_resenas_resena_id_fkey"
ALTER TABLE "votos_utiles_resenas" ADD CONSTRAINT "votos_utiles_resenas_usuario_id_fkey"
```

</details>

<details>
<summary>20261129130000_moderacion_resenas</summary>

[migration.sql](backend/prisma/migrations/20261129130000_moderacion_resenas/migration.sql)

```sql
CREATE TYPE "VisibilidadResena" AS ENUM ('VISIBLE', 'OCULTA');
CREATE TYPE "MotivoDenunciaResena" AS ENUM ('ACOSO', 'SPAM', 'DATOS_PERSONALES', 'FRAUDE', 'OTRO');
CREATE TYPE "EstadoDenunciaResena" AS ENUM ('PENDIENTE', 'DERIVADA', 'RESUELTA');
CREATE TYPE "AccionModeracionResena" AS ENUM ('DERIVAR', 'RESOLVER', 'OCULTAR', 'RESTAURAR');
CREATE TYPE "MotivoModeracionResena" AS ENUM ('ACOSO', 'SPAM', 'DATOS_PERSONALES', 'FRAUDE', 'SIN_INFRACCION', 'CONTENIDO_CORREGIDO', 'REQUIERE_REVISION');
ALTER TABLE "resenas" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1,
CREATE TABLE "denuncias_resenas" (
CREATE TABLE "denuncias_resenas_privadas" (
CREATE TABLE "decisiones_moderacion_resenas" (
CREATE INDEX "denuncias_resenas_gym_slug_estado_creado_en_idx" ON "denuncias_resenas"("gym_slug", "estado", "creado_en");
CREATE INDEX "denuncias_resenas_resena_id_idx" ON "denuncias_resenas"("resena_id");
CREATE INDEX "denuncias_resenas_estado_revisar_en_idx" ON "denuncias_resenas"("estado", "revisar_en");
CREATE INDEX "denuncias_resenas_eliminar_en_idx" ON "denuncias_resenas"("eliminar_en");
CREATE INDEX "denuncias_resenas_privadas_denunciante_id_idx" ON "denuncias_resenas_privadas"("denunciante_id");
CREATE INDEX "denuncias_resenas_privadas_vencer_en_idx" ON "denuncias_resenas_privadas"("vencer_en");
CREATE UNIQUE INDEX "denuncias_resenas_privadas_resena_id_denunciante_id_key" ON "denuncias_resenas_privadas"("resena_id", "denunciante_id");
CREATE INDEX "decisiones_moderacion_resenas_denuncia_id_creado_en_idx" ON "decisiones_moderacion_resenas"("denuncia_id", "creado_en");
CREATE INDEX "decisiones_moderacion_resenas_resena_id_creado_en_idx" ON "decisiones_moderacion_resenas"("resena_id", "creado_en");
CREATE INDEX "decisiones_moderacion_resenas_actor_id_idx" ON "decisiones_moderacion_resenas"("actor_id");
CREATE INDEX "decisiones_moderacion_resenas_eliminar_en_idx" ON "decisiones_moderacion_resenas"("eliminar_en");
CREATE INDEX "resenas_visibilidad_gym_slug_creado_en_idx" ON "resenas"("visibilidad", "gym_slug", "creado_en");
ALTER TABLE "denuncias_resenas" ADD CONSTRAINT "denuncias_resenas_resena_id_fkey" FOREIGN KEY ("resena_id") REFERENCES "resenas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "denuncias_resenas_privadas" ADD CONSTRAINT "denuncias_resenas_privadas_denuncia_id_fkey" FOREIGN KEY ("denuncia_id") REFERENCES "denuncias_resenas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "denuncias_resenas_privadas" ADD CONSTRAINT "denuncias_resenas_privadas_resena_id_fkey" FOREIGN KEY ("resena_id") REFERENCES "resenas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "denuncias_resenas_privadas" ADD CONSTRAINT "denuncias_resenas_privadas_denunciante_id_fkey" FOREIGN KEY ("denunciante_id") REFERENCES "usuarios"("idusuario") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "decisiones_moderacion_resenas" ADD CONSTRAINT "decisiones_moderacion_resenas_denuncia_id_fkey" FOREIGN KEY ("denuncia_id") REFERENCES "denuncias_resenas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "decisiones_moderacion_resenas" ADD CONSTRAINT "decisiones_moderacion_resenas_resena_id_fkey" FOREIGN KEY ("resena_id") REFERENCES "resenas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "decisiones_moderacion_resenas" ADD CONSTRAINT "decisiones_moderacion_resenas_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "usuarios"("idusuario") ON DELETE SET NULL ON UPDATE CASCADE;
```

</details>

<details>
<summary>20261130100000_training_history</summary>

[migration.sql](backend/prisma/migrations/20261130100000_training_history/migration.sql)

```sql
ALTER TABLE "entrenamientos"
```

</details>

<details>
<summary>20261201120000_progress_tracking</summary>

[migration.sql](backend/prisma/migrations/20261201120000_progress_tracking/migration.sql)

```sql
ALTER TABLE "usuarios" ADD COLUMN "altura_cm" integer CHECK ("altura_cm" > 0 AND "altura_cm" <= 300);
ALTER TABLE "metricas_diarias" ADD COLUMN "peso_actualizado_en" timestamptz;
CREATE INDEX "metricas_diarias_usuario_id_fecha_id_idx" ON "metricas_diarias" ("usuario_id", "fecha" DESC, "id" DESC);
```

</details>

## 10. Diseño y accesibilidad

La identidad combina superficies oscuras con acentos morados y encabezados condensados. El prefijo `ll` aísla el estilo público; el dashboard y los dominios tienen hojas propias. El manifiesto del frontend no incluye Tailwind ni biblioteca de controles; las variantes se construyen con CSS y estilos React. La etiqueta heredada `--green` representa morado a nivel global; utilidades y módulos conservan colores verdes locales en algunos estados y animaciones. Evítese interpretar por nombre un rol cromático sin leer su valor.

| Token global | HEX | RGB | Función |
| --- | --- | --- | --- |
| green | #b56cff | 181,108,255 | Acento primario |
| green-dark | #8441c6 | 132,65,198 | Variante fuerte |
| green-soft | #321d47 | 50,29,71 | Superficie de acento |
| lime | #d7adff | 215,173,255 | Acento claro y foco |
| ink | #f2f4ef | 242,244,239 | Texto principal |
| muted | #a9afa7 | 169,175,167 | Texto secundario |
| line | #30332f | 48,51,47 | Borde |
| surface | #1c1e1b | 28,30,27 | Superficie |
| background | #242424 | 36,36,36 | Fondo |
| danger | #ff7979 | 255,121,121 | Error |

Barlow 400/500/600/700/800 se importa de Google Fonts y usa fallback de sistema. Barlow Condensed 600/700/800 encabeza h1–h3; la landing dispone de una fuente WOFF2 local con licencia OFL. Los controles heredan fuente. El foco global es sólido 2 px y offset 2 px; el indicador de carga `aria-busy` usa giro de 750 ms lineal, contorno de 2 px y anchura/altura de .9em. El menú y FAQ usan 180 ms cuando hay soporte, auth 170 ms ease para cambios de color, borde, sombra, opacidad y transform, con presión de 1 px. El global reduce duraciones a .01 ms y desactiva scroll suave según preferencia de movimiento.

Los botones primarios se reconocen por relleno/acento, secundarios por borde o superficie, y las acciones destructivas por tratamiento de error específico de módulo. La UI diferencia envío, cargas, estados vacíos, conflictos y errores mediante textos, skeletons y avisos contextuales; las tablas y gráficas aparecen donde el dominio lo requiere. Los controles implementados con `details/summary`, etiquetas asociadas, enlace de salto de landing, `aria-live` de IMC y foco visible favorecen teclado. Contraste de todos los pares, orden de tabulación, foco en diálogos, lectores de pantalla y tamaño táctil efectivo requieren verificación visual. El contraste teórico de `#f2f4ef` sobre `#242424` es aproximadamente 14:1 y el de `#d7adff` sobre ese fondo, aproximadamente 8:1. Esto no mide fondos con transparencia o imágenes.

Las media queries del apéndice conservan los puntos de corte y propiedades tal como existen en código. Los estilos de cuadrícula y columnas se reordenan al reducir el ancho; la navegación usa menús adaptativos en landing y dashboard. Los valores relativos permanecen en su unidad original. Un viewport grande queda acotado por los `max-width` de wrappers correspondientes. El apéndice permite identificar dimensiones, padding, radios, transición, sombras, variantes, responsive, tipografía y estados por selector. Se trata de declaraciones fuente; cascada, zoom e identidad del navegador determinan los valores efectivos.

### 10.1 Inventario de declaraciones visuales

Los bloques preservan selectores, valores y relaciones de cascada. Las referencias permiten cotejar estilos en línea y atributos de gráficos.

<details>
<summary>app/globals.css</summary>

[globals.css](frontend/src/app/globals.css)

```css
@import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600;700;800&display=swap');

:root {
  --green: #b56cff;
  --green-dark: #8441c6;
  --green-soft: #321d47;
  --lime: #d7adff;
  --ink: #f2f4ef;
  --muted: #a9afa7;
  --line: #30332f;
  --surface: #1c1e1b;
  --background: #242424;
  --danger: #ff7979;
}

html {
  scroll-behavior: smooth;
}

body {
  margin: 0;
  background: var(--background);
  color: var(--ink);
  font-family: Barlow, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

@keyframes pulse-animation {
  0%, 100% {
    transform: scale(.95);
    box-shadow: 0 0 0 0 rgba(91, 212, 143, .7);
  }
  70% {
    transform: scale(1);
    box-shadow: 0 0 0 8px rgba(91, 212, 143, 0);
  }
}

@layer base {
  h1, h2, h3 {
    font-family: "Barlow Condensed", "Arial Narrow", Barlow, sans-serif;
  }
}

button, input, select, textarea {
  font-family: inherit;
}

:where(a, button, summary, select, input, textarea):focus-visible {
  outline: 2px solid var(--lime);
  outline-offset: 2px;
}

@keyframes ui-enter {
  from { opacity: .65; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes ui-spin {
  to { transform: rotate(1turn); }
}

button[aria-busy="true"]::before {
  content: "";
  display: inline-block;
  width: .9em;
  height: .9em;
  margin-inline-end: .45em;
  vertical-align: -.07em;
  border: 2px solid currentColor;
  border-inline-end-color: transparent;
  border-radius: 50%;
  animation: ui-spin .75s linear infinite;
}

@media (prefers-reduced-motion: no-preference) {
  @supports selector(details::details-content) {
    :is(.ll-mobile-menu, .ll-faq details, .dashboard-sidebar-mobile)::details-content {
      opacity: 0;
      transition: opacity .18s ease, content-visibility .18s allow-discrete;
    }

    :is(.ll-mobile-menu, .ll-faq details, .dashboard-sidebar-mobile)[open]::details-content {
      opacity: 1;
    }
  }

  @supports not selector(details::details-content) {
    :is(.ll-mobile-menu, .ll-faq details, .dashboard-sidebar-mobile)[open] > :not(summary) {
      animation: ui-enter .18s ease-out;
    }
  }
}

.auth-ui :is(input, select, button[type="submit"]) {
  transition: background-color .17s ease, border-color .17s ease, box-shadow .17s ease, opacity .17s ease, transform .17s ease;
}

.auth-ui button[type="submit"]:active:not(:disabled) { transform: translateY(1px); }
.auth-ui input[aria-invalid="true"] { border-color: var(--danger); }
.auth-ui :is([role="alert"], [role="status"]) { animation: ui-enter .18s ease-out; }

@media (prefers-reduced-motion: reduce) {
  button[aria-busy="true"]::before { animation: none; }
  *, *::before, *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

</details>

<details>
<summary>features/dashboard/views/dashboard-navigation.css</summary>

[dashboard-navigation.css](frontend/src/features/dashboard/views/dashboard-navigation.css)

```css
.dashboard-layout { min-height: 100vh; }
.dashboard-content { min-width: 0; }
.dashboard-sidebar { background: #171817; color: var(--ink); }
.dashboard-sidebar :is(nav, .dashboard-sidebar-desktop) { display: grid; gap: .2rem; }
.dashboard-sidebar-desktop { display: none !important; }
.dashboard-sidebar :is(nav a, button, summary) {
  border: 0;
  background: transparent;
  color: var(--muted);
  border-radius: .5rem;
  padding: .5rem .75rem;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: .65rem;
  font: inherit;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  text-align: left;
  transition: background-color .17s ease, color .17s ease, box-shadow .17s ease, opacity .17s ease, transform .17s ease;
}
.dashboard-sidebar :is(nav a, button):hover, .dashboard-sidebar nav a[aria-current] {
  background: var(--green-soft);
  color: var(--lime);
}
.dashboard-sidebar nav a[aria-current] { box-shadow: inset 3px 0 var(--green); }
.dashboard-sidebar button:disabled { opacity: .65; cursor: wait; }
.dashboard-sidebar :is(nav a, button:enabled, summary):active { transform: translateY(1px); }
.dashboard-sidebar [role="alert"] { animation: ui-enter .18s ease-out; }
.dashboard-sidebar :is(.dashboard-brand, summary strong) { color: var(--green); font-weight: 800; }
.dashboard-brand { text-decoration: none; font-size: 1.5rem; padding: .25rem .7rem .65rem; }
.dashboard-sidebar .home-icon { width: 19px; height: 19px; flex: none; }
.dashboard-sidebar-mobile { padding: .35rem .65rem; border-bottom: 1px solid var(--line); }
.dashboard-sidebar-mobile summary { list-style: none; }
.dashboard-sidebar-mobile summary::-webkit-details-marker { display: none; }
.dashboard-sidebar-mobile summary span { margin-left: auto; }
@media (min-width: 1024px) {
  .dashboard-layout:has(.dashboard-sidebar) { display: grid; grid-template-columns: 222px minmax(0, 1fr); }
  .dashboard-sidebar { position: sticky; top: 0; height: 100dvh; overflow: auto; border-right: 1px solid var(--line); }
  .dashboard-sidebar-desktop { display: grid !important; min-height: 100%; padding: 1rem .75rem; gap: .7rem; grid-template-rows: auto 1fr auto; box-sizing: border-box; }
  .dashboard-sidebar nav { align-content: start; }
  .dashboard-sidebar-mobile { display: none; }
}
```

</details>

<details>
<summary>features/dashboard/views/home.css</summary>

[home.css](frontend/src/features/dashboard/views/home.css)

```css
.home-dashboard {
  --home-background: #171817;
  --home-surface: #222520;
  --home-border: #3e453e;
  --home-text: #f2f4ef;
  --home-muted: #b8c1b5;
  --home-accent: #dbb6ff;
  max-width: 1100px;
  margin: 0 auto;
  padding: 1.25rem clamp(.75rem, 3vw, 1.65rem) 3rem;
  color: var(--home-text);
  overflow-wrap: anywhere;
}
.home-dashboard h1, .home-dashboard h2, .home-dashboard h3, .home-dashboard p { margin: 0; }
.home-header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; }
.home-header h1 { font-size: clamp(1.55rem, 3vw, 2.55rem); font-weight: 800; line-height: 1.13; margin: .18rem 0; letter-spacing: -.035em; }
.home-header p, .home-dashboard small, .home-small { color: var(--home-muted); font-size: .82rem; }
.home-header time { text-transform: capitalize; }
.home-avatar { display: grid; place-items: center; flex: 0 0 2.85rem; aspect-ratio: 1; border-radius: 50%; background: #41314d; color: #f1dcff; font-weight: 750; }
.home-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.home-column { display: contents; }
.home-panel, .home-hero { min-width: 0; padding: clamp(.75rem, 2.3vw, 1.15rem); border-radius: .75rem; border: 1px solid var(--home-border); background: var(--home-surface); }
.home-panel > :where(p, div, ul, h3) { margin-top: .45rem; }
.home-panel > p, .home-hero > p:not(.home-kicker) { color: var(--home-muted); font-size: .875rem; }
.home-panel-head { display: flex; align-items: center; justify-content: space-between; gap: .3rem .6rem; flex-wrap: wrap; }
.home-panel h2, .home-modules h2 { font-size: 1rem; font-weight: 760; }
.home-panel h3 { font-size: 1.05rem; font-weight: 750; }
.home-hero { background: #2b2333; border-color: #574362; padding: clamp(.95rem, 3vw, 1.4rem); }
.home-kicker { display: flex; align-items: center; gap: .45rem; color: var(--home-accent); text-transform: uppercase; letter-spacing: .075em; font-size: .72rem; font-weight: 800; }
.home-icon { width: 1.15rem; height: 1.15rem; color: var(--home-accent); flex: none; }
.home-hero h2 { margin: .32rem 0; font-size: clamp(1.35rem, 4vw, 2.2rem); line-height: 1.12; letter-spacing: -.025em; font-weight: 820; }
.home-actions { display: flex; flex-wrap: wrap; gap: 0 .85rem; align-items: center; margin-top: .5rem; }
.home-button, .home-link { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; font-size: .875rem; font-weight: 700; cursor: pointer; text-align: left; }
.home-button { padding: .5rem .85rem; border-radius: .55rem; background: #d6a7ff; color: #1d1226; text-align: center; }
.home-hero .home-button { flex-basis: 100%; }
.home-button:hover { background: #e5c5ff; }
.home-link { color: var(--home-accent); text-decoration: underline; text-underline-offset: 3px; }
.home-link:hover { color: #f1daff; }
.home-panel > .home-link + .home-link { margin-inline-start: .65rem; }
.home-link:disabled { opacity: .64; cursor: default; }
.home-dashboard :focus-visible { outline: 2px solid var(--home-accent); outline-offset: 3px; }
.home-select { display: grid; gap: .2rem; margin: .5rem 0; font-size: .82rem; }
.home-select select { color: var(--home-text); background: var(--home-background); border: 1px solid var(--home-border); border-radius: .5rem; min-height: 44px; padding: .4rem; max-width: 100%; }
.home-routine-preview { display: flex; align-items: center; justify-content: space-between; gap: .6rem; color: var(--home-muted); font-size: .875rem; }
.home-routine-preview img { object-fit: cover; border-radius: .5rem; }
.home-dashboard progress { display: block; width: 100%; height: .45rem; margin: .6rem 0; appearance: none; accent-color: var(--home-accent); border: 0; border-radius: 1rem; background: #47414b; }
.home-dashboard progress::-webkit-progress-bar { background: #47414b; border-radius: 1rem; }
.home-dashboard progress::-webkit-progress-value { background: var(--home-accent); border-radius: 1rem; }
.home-dashboard progress::-moz-progress-bar { background: var(--home-accent); border-radius: 1rem; }
.home-week-block { display: grid; gap: .5rem; }
.home-calendar { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .15rem; padding: 0; list-style: none; }
.home-calendar li { display: grid; justify-items: center; gap: .3rem; color: var(--home-muted); text-transform: capitalize; font-size: .75rem; }
.home-day { position: relative; display: flex; flex-direction: column; justify-content: center; align-items: center; min-height: 44px; width: 100%; max-width: 44px; border: 1px solid transparent; border-radius: .55rem; background: #313730; color: var(--home-text); line-height: 1.15; }
.home-day.done { background: #d6a7ff; color: #1d1226; }
.home-day.planned::after { content: ""; position: absolute; right: 2px; bottom: 2px; width: .42rem; aspect-ratio: 1; border: 1px solid currentColor; border-radius: 50%; }
.home-day[aria-current] { border: 2px solid #f2f4ef; }
.home-legend { display: flex; flex-wrap: wrap; gap: .25rem .7rem; color: var(--home-muted); font-size: .72rem; }
.home-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .4rem; }
.home-metrics > div { display: grid; align-content: start; gap: .2rem; padding: .55rem; background: var(--home-surface); border-radius: .6rem; border: 1px solid var(--home-border); font-size: .75rem; }
.home-metrics strong { font-size: clamp(1rem, 2vw, 1.4rem); }
.home-metrics small { font-size: .68rem; }
.home-module-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .45rem; margin-top: .4rem; }
.home-module { display: grid; gap: .2rem; padding: .65rem; border: 1px solid var(--home-border); border-radius: .6rem; background: var(--home-surface); }
.home-module > div { display: flex; justify-content: space-between; margin-bottom: .2rem; }
.home-module:hover { border-color: var(--home-accent); }
.home-module strong { font-size: .875rem; }
.home-chart { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .55rem; padding: 0; list-style: none; }
.home-chart li { display: grid; justify-items: center; gap: .3rem; font-size: .8rem; text-align: center; }
.home-chart-track { display: flex; align-items: end; width: 100%; height: 3.5rem; border-bottom: 1px solid var(--home-border); }
.home-chart-track span { width: 100%; border-radius: .3rem .3rem 0 0; background: #8763a3; }
.home-chart li:last-child .home-chart-track span { background: #d6a7ff; }
.home-protein strong { color: var(--home-text); font-size: 1.4rem; }
.home-panel p.home-badge { color: var(--home-accent); font-weight: 700; }
.home-error { font-size: .875rem; }
.home-loading { min-height: 2rem; display: grid; align-items: center; }
.home-skeleton { display: block; height: .7rem; width: 55%; border-radius: .3rem; background: #434843; }

@media (min-width: 820px) {
  .home-grid { grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); align-items: start; }
  .home-column { display: grid; align-content: start; gap: .85rem; }
  .home-hero .home-button { flex-basis: auto; }
}
@media (max-width: 819px) {
  .home-hero { order: 1; }
  .home-week-block { order: 2; }
  .home-modules { order: 3; }
  .home-nutrition { order: 4; }
  .home-progress { order: 5; }
  .home-latest { order: 6; }
  .home-membership { order: 7; }
}
```

</details>

<details>
<summary>features/landing/landing.css</summary>

[landing.css](frontend/src/features/landing/landing.css)

```css
@font-face {
  font-family: "Barlow Condensed Landing";
  src: url("/landing/barlow-condensed-800.woff2") format("woff2");
  font-style: normal;
  font-weight: 800;
  font-display: swap;
}

.ll {
  --ll-bg: #141316;
  --ll-panel: #1d1b20;
  --ll-line: #3b3542;
  --ll-muted: #c2bac8;
  --ll-purple: var(--green);
  --ll-light: var(--lime);
  --ll-display: "Barlow Condensed Landing", "Barlow Condensed", "Arial Narrow", Barlow, sans-serif;
  background: var(--ll-bg);
  color: var(--ink);
  line-height: 1.55;
}
.ll *, .ll *::before, .ll *::after { box-sizing: border-box; }
.ll :where(h1,h2,h3,p,figure,ul,ol) { margin: 0; }
.ll :where(h1,h2,h3) { font-family: var(--ll-display); line-height: .99; font-weight: 800; }
.ll h1 { font-size: clamp(2.8rem, 7.2vw, 6.25rem); letter-spacing: -.025em; text-transform: uppercase; }
.ll h1 em { color: var(--ll-purple); font-style: normal; }
.ll h2 { font-size: clamp(2.55rem, 5.4vw, 4.8rem); letter-spacing: -.02em; text-transform: uppercase; }
.ll h3 { font-size: clamp(1.55rem, 2.5vw, 2.1rem); }
.ll p, .ll figcaption { color: var(--ll-muted); }
.ll a { color: inherit; text-decoration: none; }
.ll a:hover { color: var(--ll-light); }
.ll img { display: block; width: 100%; height: auto; }
.ll [id] { scroll-margin-top: 5.5rem; }
.ll-wrap { width: min(100% - 2rem, 74rem); margin-inline: auto; }
.ll-section { padding-block: clamp(3.5rem, 7.8vw, 7rem); }
.ll-section + .ll-section { border-top: 1px solid var(--ll-line); }
.ll .ll-kicker { color: var(--ll-light); font-size: .875rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
.ll-heading { max-width: 52rem; margin-bottom: clamp(1.5rem, 4vw, 3rem); }
.ll-heading h2 { margin-top: .55rem; }
.ll-icon { flex: 0 0 auto; color: var(--ll-light); }
.ll-skip { position: fixed; z-index: 10; top: .5rem; left: 1rem; transform: translateY(-180%); background: var(--ll-panel); padding: .7rem 1rem; }
.ll-skip:focus { transform: none; }
.ll-header { position: sticky; z-index: 4; top: 0; border-bottom: 1px solid var(--ll-line); background: #161419; }
.ll-header-row, .ll-header-actions, .ll-desktop-nav, .ll-brand, .ll-actions { display: flex; align-items: center; }
.ll-header-row { min-height: 4.45rem; justify-content: space-between; gap: .65rem; position: relative; }
.ll-brand { width: max-content; gap: .35rem; font: 800 1.48rem/1 var(--ll-display); white-space: nowrap; }
.ll-brand > span:last-child { color: var(--ll-light); }
.ll-mark { display: grid; place-items: center; width: 2.25rem; height: 2.25rem; margin-right: .18rem; border: 1px solid #63477a; border-radius: .5rem; background: var(--green-soft); }
.ll-mark .ll-icon { width: 1.15rem; }
.ll-header-actions, .ll-desktop-nav { gap: 1rem; }
.ll-desktop-nav, .ll-login { display: none; }
.ll-button { display: inline-flex; min-height: 2.85rem; align-items: center; justify-content: center; padding: .65rem 1.05rem; border: 1px solid transparent; border-radius: .5rem; white-space: nowrap; font-weight: 700; }
.ll .ll-primary { background: var(--ll-purple); color: #17111d; }
.ll .ll-primary:hover { background: var(--ll-light); color: #17111d; }
.ll .ll-secondary { border-color: #6b5b78; background: #19151d; }
.ll .ll-secondary:hover { border-color: var(--ll-light); }
.ll-mobile-menu summary { display: grid; place-items: center; padding-inline: .55rem; min-height: 2.85rem; border: 1px solid var(--ll-line); border-radius: .5rem; cursor: pointer; list-style: none; }
.ll-mobile-menu summary::-webkit-details-marker { display: none; }
.ll-mobile-menu[open] summary { border-color: var(--ll-purple); }
.ll-mobile-menu nav { position: absolute; inset: calc(100% - .1rem) 0 auto; padding: .5rem; background: var(--ll-panel); border: 1px solid var(--ll-line); border-radius: .55rem; }
.ll-mobile-menu a { display: flex; align-items: center; min-height: 2.8rem; padding-inline: .8rem; }
.ll-hero { display: grid; align-items: center; gap: 2rem; padding-block: clamp(2.7rem, 5.5vw, 5.7rem) 2rem; }
.ll-hero-copy > p:not(.ll-kicker) { max-width: 31rem; margin-block: 1.2rem 1.55rem; font-size: clamp(1.05rem, 2vw, 1.2rem); }
.ll-hero h1 { margin-top: .9rem; }
.ll-actions { flex-wrap: wrap; gap: .7rem; }
.ll-hero-visual { position: relative; isolation: isolate; overflow: hidden; border: 1px solid #4e405b; border-radius: 1rem; background: var(--ll-panel); }
.ll-hero-visual > img { aspect-ratio: 1.18; object-fit: cover; object-position: 50% 35%; filter: saturate(.7); }
.ll-hero-visual::after { content: ""; pointer-events: none; position: absolute; inset: 0; background: linear-gradient(0deg, #150e1bd9, transparent 55%); }
.ll-hero-preview { position: absolute; z-index: 1; inset: auto .8rem .8rem; display: flex; align-items: center; gap: .75rem; padding: .75rem; border: 1px solid #61506d; border-radius: .6rem; background: #19151e; }
.ll-hero-preview span { min-width: 0; }
.ll-hero-preview small { display: block; color: var(--ll-muted); font-size: .87rem; }
.ll-stats { padding-block: .75rem 2rem; }
.ll-stats ul { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); list-style: none; padding: .8rem 0; border-block: 1px solid var(--ll-line); }
.ll-stats li { display: grid; justify-items: center; text-align: center; padding: .4rem .15rem; }
.ll-stats li + li { border-left: 1px solid var(--ll-line); }
.ll-stats .ll-icon { width: 1.1rem; }
.ll-stats strong { font: 800 clamp(2.1rem, 5vw, 3.7rem)/1 var(--ll-display); color: var(--ll-light); }
.ll-stats li > span { color: var(--ll-muted); font-size: .88rem; }
@media (min-width: 48rem) {
  .ll-hero { grid-template-columns: minmax(0,1.02fr) minmax(0,1fr); gap: clamp(1.5rem, 4vw, 4rem); }
  .ll-hero h1 { font-size: clamp(2.9rem, 6.5vw, 6.25rem); }
  .ll-hero-visual > img { aspect-ratio: 1.07; }
  .ll-hero-preview { inset: auto 1.1rem 1.1rem; width: fit-content; padding-inline: 1rem; }
  .ll-stats li { grid-template-columns: auto auto; gap: .15rem .65rem; justify-content: center; align-items: center; }
  .ll-stats li > span { grid-column: 1/-1; }
}
@media (min-width: 61rem) {
  .ll-desktop-nav { display: flex; gap: clamp(1rem, 2.4vw, 2rem); }
  .ll-desktop-nav a, .ll-login { display: inline-flex; min-height: 2.85rem; align-items: center; font-weight: 600; }
  .ll-mobile-menu { display: none; }
}

.ll-feature-grid { display: grid; gap: .7rem; }
.ll-feature { display: flex; align-items: flex-start; gap: .9rem; padding: 1.2rem; border-bottom: 1px solid var(--ll-line); }
.ll-feature p { margin-top: .43rem; }
.ll-feature:first-child { min-height: 10rem; align-items: flex-end; padding: clamp(1.35rem, 4vw, 2.65rem); border: 1px solid #654981; border-radius: .8rem; background: #2b1d37; }
.ll-feature:first-child h3 { font-size: clamp(2rem, 4.4vw, 3.7rem); }
.ll-product { background: #19161e; }
.ll-screen-controls { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: 1rem; }
.ll-screen-controls button { min-height: 2.8rem; padding: .5rem .9rem; border: 1px solid var(--ll-line); border-radius: .45rem; background: var(--ll-panel); color: var(--ink); font-weight: 700; cursor: pointer; }
.ll-screen-controls button[aria-pressed=true] { border-color: var(--ll-light); color: #17111d; background: var(--ll-light); }
.ll-screen { overflow: hidden; max-width: 65rem; margin-inline: auto; border: 1px solid #584865; border-radius: .9rem; background: #17141b; }
.ll-screen-toolbar { border-bottom: 1px solid var(--ll-line); padding: .75rem 1rem; font-weight: 700; }
.ll-screen-toolbar span { margin-right: .8rem; color: var(--ll-light); font-size: .85rem; }
.ll-screen img { aspect-ratio: 1200/755; object-fit: cover; }
.ll-screen figcaption { padding: 1rem; }
.ll-screen figcaption small { font-size: .88rem; }
.ll-audience, .ll-gyms { display: grid; gap: 1rem; }
.ll-audience article, .ll-gyms article { display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--ll-line); border-radius: .8rem; background: var(--ll-panel); }
.ll-audience img, .ll-gyms img { aspect-ratio: 1.8; object-fit: cover; }
.ll-audience img { object-position: 50% 35%; }
.ll-card-body { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: .7rem; padding: clamp(1.15rem, 3vw, 1.85rem); }
.ll-card-body .ll-button { margin-top: auto; }
.ll-card-body p:not(.ll-kicker) { margin-bottom: .45rem; }
.ll-photo-note { margin-top: .75rem; font-size: .875rem; }
@media (min-width: 40rem) {
  .ll-feature-grid, .ll-audience, .ll-gyms { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .ll-feature:first-child { grid-column: 1/-1; }
}
@media (min-width: 62rem) {
  .ll-feature-grid { grid-template-columns: repeat(3, minmax(0,1fr)); }
  .ll-feature:first-child { grid-column: span 2; }
  .ll-gyms { grid-template-columns: repeat(3, minmax(0,1fr)); }
}

.ll-steps { display: grid; gap: .8rem; padding: 0; list-style: none; }
.ll-steps li { padding: 1rem 0 1.3rem; border-top: 1px solid var(--ll-line); }
.ll-step-count { display: flex; align-items: center; justify-content: space-between; margin-bottom: .55rem; }
.ll-step-count span { font: 800 2.3rem/1 var(--ll-display); color: var(--ll-light); }
.ll-steps p { margin-top: .5rem; }
.ll-pricing { background: #1a171f; }
.ll-plan-grid { display: grid; gap: .95rem; }
.ll-plan { display: flex; flex-direction: column; align-items: flex-start; gap: .6rem; padding: clamp(1.25rem, 3vw, 2rem); border: 1px solid var(--ll-line); border-radius: .8rem; background: var(--ll-panel); }
.ll-plan:last-child { border-color: #765693; background: #2a2034; }
.ll-plan .ll-price { margin-block: .55rem; }
.ll-price strong { color: var(--ink); font: 800 clamp(2.9rem, 5vw, 4rem)/1 var(--ll-display); }
.ll-plan ul { align-self: stretch; margin-bottom: .9rem; padding: .8rem 0 0; list-style: none; border-top: 1px solid var(--ll-line); }
.ll-plan li { display: flex; gap: .6rem; padding-block: .25rem; }
.ll-plan li .ll-icon { width: 1rem; }
.ll-plan .ll-button { align-self: stretch; margin-top: auto; }
.ll-payment-note { margin-top: 1rem; font-size: .92rem; }
.ll-bmi-section {
  padding-block: clamp(2rem, 4.5vw, 4rem);
  margin-block: .5rem 1.75rem;
  border-block: 1px solid var(--ll-line);
  background: linear-gradient(110deg, var(--ll-panel), var(--green-soft));
}
.ll-bmi { display: grid; align-items: center; gap: 1.4rem; }
.ll-bmi .ll-heading { margin-bottom: 1rem; }
.ll-bmi p + p { margin-top: .65rem; }
.ll-bmi-panel { padding: clamp(1rem, 3vw, 1.75rem); border: 1px solid #654981; border-radius: .8rem; background: var(--ll-panel); box-shadow: 0 .55rem 1.4rem #0004; }
.ll-bmi-fields { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .85rem; }
.ll-bmi-fields label { display: block; font-weight: 700; }
.ll-bmi-fields input { display: block; width: 100%; min-height: 3rem; margin-block: .35rem; padding-inline: .6rem; border: 1px solid #75677d; border-radius: .4rem; background: var(--ll-bg); color: var(--ink); font-size: 1.2rem; }
.ll-bmi-fields input { transition: border-color .16s ease, box-shadow .16s ease; }
.ll-bmi-fields input:focus { border-color: var(--ll-purple); box-shadow: 0 0 0 3px var(--green-soft); }
.ll-bmi-fields input[aria-invalid=true] { border-color: var(--danger); }
.ll-bmi-fields small, .ll-bmi-result small { display: block; color: var(--ll-muted); font-size: .9rem; font-weight: 400; }
.ll-bmi-result { display: flex; justify-content: space-between; align-items: center; gap: .5rem; margin-top: 1rem; padding: .9rem 1rem; min-height: 6rem; border-left: .2rem solid var(--ll-purple); background: var(--green-soft); }
.ll-bmi-value {
  color: var(--ll-light);
  font: 800 clamp(2.65rem, 6vw, 4rem)/1 var(--ll-display);
  font-variant-numeric: tabular-nums;
  flex: none;
  animation: ui-enter .2s ease-out;
}
.ll-faq { display: grid; gap: 1.4rem; }
.ll-faq details { border-top: 1px solid var(--ll-line); }
.ll-faq details:last-child { border-bottom: 1px solid var(--ll-line); }
.ll-faq summary { min-height: 3.2rem; padding: .7rem .15rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem; cursor: pointer; font-weight: 700; list-style: none; }
.ll-faq summary::-webkit-details-marker { display: none; }
.ll-faq summary span { position: relative; flex: 0 0 1rem; height: 1rem; color: var(--ll-light); }
.ll-faq summary span::before, .ll-faq summary span::after { content: ""; position: absolute; inset: calc(50% - 1px) 1px auto; border-top: 2px solid; }
.ll-faq summary span::after { transform: rotate(90deg); }
.ll-faq details p { padding: 0 1rem 1rem .15rem; }
.ll-final { position: relative; isolation: isolate; overflow: hidden; background: #281d33; text-align: center; }
.ll img.ll-final-photo, .ll-final::before { position: absolute; inset: 0; width: 100%; height: 100%; }
.ll img.ll-final-photo { z-index: -2; object-fit: cover; object-position: center 45%; }
.ll-final::before { content: ""; z-index: -1; background: linear-gradient(#201326b8, #201326ed); }
.ll-final p { max-width: 35rem; margin: 1rem auto 1.4rem; }
.ll-final .ll-actions { justify-content: center; }
.ll-footer { border-top: 1px solid var(--ll-line); padding-top: 2rem; }
.ll-footer-grid { display: grid; gap: 1.2rem; grid-template-columns: repeat(2,minmax(0,1fr)); align-items: start; }
.ll-footer-grid .ll-brand { grid-column: 1/-1; }
.ll-footer nav { display: grid; justify-items: start; }
.ll-footer nav h2 { margin-bottom: .4rem; font-size: 1.35rem; }
.ll-footer nav a { display: flex; align-items: center; min-height: 2.75rem; color: var(--ll-muted); }
.ll-footer nav a:hover { color: var(--ll-light); }
.ll-copyright { margin-top: 1.5rem; padding-block: 1rem; border-top: 1px solid var(--ll-line); font-size: .9rem; }
@media (min-width: 40rem) {
  .ll-steps { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 1.35rem; }
  .ll-plan-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .ll-footer-grid { grid-template-columns: 1.2fr 1fr .7fr; }
  .ll-footer-grid .ll-brand { grid-column: auto; }
}
@media (min-width: 48rem) {
  .ll-bmi, .ll-faq { grid-template-columns: minmax(0,.9fr) minmax(0,1.1fr); gap: clamp(1.6rem,5vw,5rem); }
}
@media (max-width: 23rem) {
  .ll-header-row { gap: .35rem; }
  .ll-header-actions .ll-button { padding-inline: .53rem; }
  .ll-brand { font-size: 1.25rem; gap: .24rem; }
  .ll-mark { width: 1.8rem; height: 1.8rem; }
}

.ll h2:focus { outline: 2px solid var(--ll-light); outline-offset: .25rem; }
@media (max-width: 34rem) {
  .ll-hero .ll-actions .ll-button { flex: 1 1 100%; }
}

.ll-hero-preview { flex-wrap: wrap; }
.ll-hero-preview picture { display: none; width: 100%; }
.ll-hero-preview img { border-radius: .3rem; }
@media (min-width: 48rem) {
  .ll-hero-preview { width: min(19rem, 72%); }
  .ll-hero-preview picture { display: block; }
}

.ll :is(.ll-button, .ll-screen-controls button, summary, nav a, .ll-hero-preview) {
  transition: background-color .17s ease, color .17s ease, border-color .17s ease, transform .17s ease;
}
.ll :is(.ll-button, .ll-screen-controls button):active { transform: translateY(1px); }
.ll-screen-controls button:hover, .ll-hero-preview:hover { border-color: var(--ll-light); }
.ll-mobile-menu nav a:hover { background: var(--green-soft); border-radius: .35rem; }
.ll :is(.ll-audience article, .ll-gyms article, .ll-plan) {
  transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease;
}
.ll :is(.ll-audience article, .ll-gyms article, .ll-plan):focus-within { border-color: var(--ll-purple); }
@media (hover: hover) {
  .ll :is(.ll-audience article, .ll-gyms article, .ll-plan):hover {
    transform: translateY(-3px);
    box-shadow: 0 .55rem 1.4rem #0005;
    border-color: var(--ll-purple);
  }
}
.ll-faq summary span::after { transition: transform .18s ease, opacity .18s ease; }
.ll-faq details[open] summary span::after { transform: none; opacity: 0; }

@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    @keyframes ll-reveal {
      from { opacity: .7; translate: 0 5px; }
      to { opacity: 1; translate: 0; }
    }
    .ll main section :is(.ll-heading, .ll-feature, .ll-audience article, .ll-gyms article, .ll-screen, .ll-plan) {
      animation: ll-reveal linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 35%;
    }
  }
}
```

</details>

<details>
<summary>features/nutrition/views/nutrition.css</summary>

[nutrition.css](frontend/src/features/nutrition/views/nutrition.css)

```css
.nut-shell { max-width: 62rem; margin-inline: auto; padding: clamp(.875rem, 3vw, 2rem); color: var(--ink); }
.nut-shell h1, .nut-shell h2, .nut-shell h3, .nut-dialog h2, .nut-dialog h3 { margin: 0; }
.nut-shell h1 { font-size: clamp(2rem, 5vw, 3rem); line-height: 1; }
.nut-shell h2, .nut-dialog h2 { font-size: 1.8rem; }
.nut-shell p, .nut-dialog p { margin-block: .35rem; line-height: 1.5; color: var(--muted); }
.nut-stack { display: grid; gap: 1rem; }
.nut-header, .nut-between { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; }
.nut-header a { display: inline-block; margin-bottom: .75rem; }
.nut-shell a, .nut-dialog a { color: var(--lime); }
.nut-panel, .nut-dialog { background: var(--surface); border: 1px solid var(--line); border-radius: 1rem; padding: clamp(.9rem, 3vw, 1.5rem); min-width: 0; }
.nut-grid, .nut-fields, .nut-goals { display: grid; gap: .9rem; }
.nut-food small, .nut-list small { color: var(--muted); }
.nut-actions, .nut-tabs { display: flex; flex-wrap: wrap; gap: .55rem; align-items: center; }
.nut-tabs { border-bottom: 1px solid var(--line); padding-bottom: .7rem; }
.nut-shell button, .nut-dialog button { min-height: 44px; border: 1px solid #58515d; border-radius: .65rem; padding: .45rem .85rem; background: #28232d; color: var(--ink); font-size: .95rem; font-weight: 700; cursor: pointer; }
.nut-shell button:hover, .nut-dialog button:hover { border-color: var(--lime); }
.nut-shell button:disabled, .nut-dialog button:disabled { opacity: .55; cursor: default; }
.nut-shell .nut-primary, .nut-dialog .nut-primary, .nut-tabs [aria-current] { color: #1a1024; background: var(--lime); border-color: var(--lime); }
.nut-fields label { display: grid; gap: .4rem; align-content: start; }
.nut-fields label:has(input[type=checkbox]) { display: flex; align-items: center; }
.nut-shell input:not([type=checkbox], [type=radio]), .nut-dialog input, .nut-shell select, .nut-dialog select { box-sizing: border-box; width: 100%; min-height: 44px; padding: .5rem; border-radius: .55rem; background: #211d24; color: var(--ink); border: 1px solid #58515d; color-scheme: dark; font-size: 1rem; }
.nut-shell input:is([type=checkbox], [type=radio]) { accent-color: var(--lime); }
.nut-shell fieldset { min-inline-size: 0; border: 1px solid var(--line); border-radius: .6rem; }
.nut-goal { border: 1px solid var(--line); border-radius: .65rem; padding: .65rem; cursor: pointer; }
.nut-goal:has(input:checked) { border-color: var(--lime); background: var(--green-soft); }
.nut-goal small, .nut-list small { display: block; }
.nut-food { display: flex; flex-direction: column; align-items: flex-start; gap: .4rem; }
.nut-food .nut-actions { margin-top: auto; }
.nut-food > strong { color: var(--lime); }
.nut-list, .nut-distribution { list-style: none; padding: 0; margin: 0; }
.nut-list li, .nut-distribution li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .5rem; padding: .65rem 0; border-bottom: 1px solid var(--line); }
.nut-dialog { box-sizing: border-box; width: min(34rem, calc(100% - 2rem)); max-height: 90dvh; color: var(--ink); }
.nut-dialog::backdrop { background: #0a070ce0; }
.nut-dialog table { width: 100%; text-align: left; border-collapse: collapse; }
.nut-dialog :is(td,th) { padding: .55rem .25rem; border-bottom: 1px solid var(--line); }
.nut-status { color: var(--lime) !important; }
.nut-chart { height: 14rem; min-width: 0; }
@media (min-width: 37rem) {
  .nut-grid, .nut-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .nut-goals { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 58rem) {
  .nut-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
.nut-image { width: 100%; height: 8.75rem; display: grid; place-items: center; border-radius: .65rem; overflow: hidden; background: #28202f; }
.nut-image > div { width: 8.75rem; height: 8.75rem; background-image: url("/nutrition/foods.webp"); background-size: 500% 500%; }
.nut-dialog .nut-image { height: 12rem; }
.nut-dialog .nut-image > div { width: 12rem; height: 12rem; }


.nut-overview, .nut-overview-section { display: grid; gap: .65rem; }
.nut-overview { gap: 1rem; }
.nut-overview h2 { font-size: clamp(1.2rem, 3vw, 1.55rem); }
.nut-section-heading, .nut-goal-summary, .nut-protein-row, .nut-goal-content {
  display: flex; justify-content: space-between; align-items: center; gap: .65rem;
}
.nut-section-heading > small { color: var(--muted); white-space: nowrap; }
.nut-goal-summary { background: var(--green-soft); border-color: var(--green-dark); }
.nut-goal-summary h2 { color: var(--lime); font-size: .95rem; text-transform: uppercase; letter-spacing: .04em; }
.nut-goal-content { justify-content: flex-start; margin-top: .4rem; }
.nut-goal-content strong { font-size: 1.2rem; }
.nut-goal-content p { margin-block: .15rem; }
.nut-goal-content small, .nut-recommendation small { color: var(--muted); }
.nut-goal-icon {
  display: grid; flex: 0 0 2.5rem; height: 2.5rem; place-items: center;
  border: 1px solid var(--green); border-radius: 50%; color: var(--lime);
}
.nut-shell .nut-icon { flex: 0 0 44px; width: 44px; padding: 0; font-size: 1.15rem; }
.nut-protein-row h2 { color: var(--muted); }
.nut-protein-amount { font-weight: 800; font-size: clamp(1.35rem, 5vw, 2.65rem); }
.nut-protein-amount small { font-weight: 600; font-size: .62em; color: var(--muted); }
.nut-ring {
  display: grid; place-items: center; flex: 0 0 auto; width: clamp(3.75rem, 14vw, 5rem); aspect-ratio: 1;
  padding: .25rem; box-sizing: border-box; border-radius: 50%;
  background: conic-gradient(var(--green) var(--nut-progress), var(--line) 0);
}
.nut-ring span { display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%; background: var(--surface); font-weight: 800; }
.nut-register { width: 100%; margin-top: .65rem; }
.nut-register::before { content: "+ "; }
.nut-reference { margin-top: .65rem; color: var(--muted); font-size: .9rem; }
.nut-recommendations { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(.35rem, 2vw, .85rem); }
.nut-recommendation { display: flex; flex-direction: column; align-items: flex-start; padding: clamp(.35rem, 2vw, .75rem); gap: .2rem; overflow-wrap: anywhere; }
.nut-recommendation-image { position: relative; width: 100%; }
.nut-recommendation-image .nut-image { height: auto; aspect-ratio: 4 / 3; }
.nut-recommendation-image .nut-image > div { width: 100%; height: auto; aspect-ratio: 1; }
.nut-shell .nut-recommendation-image .nut-icon { position: absolute; top: 0; right: 0; background: var(--surface); color: var(--lime); }
.nut-recommendation h3 { width: 100%; }
.nut-shell .nut-recommendation h3 button, .nut-shell .nut-food-log, .nut-shell .nut-section-heading button {
  padding-inline: .25rem; border-color: transparent; background: transparent; text-align: left; color: var(--lime);
}
.nut-shell .nut-recommendation h3 button { color: var(--ink); overflow-wrap: anywhere; width: 100%; }
.nut-recommendation p { margin: 0; font-size: .9rem; }
.nut-recommendation small { font-size: .8rem; }
.nut-food-log { margin-top: auto; }
.nut-meal-rows, .nut-week-bars { list-style: none; padding: 0; margin: 0; }
.nut-meal-rows { display: grid; gap: .35rem; }
.nut-meal-rows li {
  display: flex; min-height: 44px; align-items: center; gap: .6rem; padding: 0 .75rem;
  background: var(--surface); border: 1px solid var(--line); border-radius: .65rem;
}
.nut-meal-rows li > span { color: var(--lime); }
.nut-meal-rows small { margin-inline-start: auto; color: var(--muted); text-align: right; }
.nut-shell .nut-meal-rows .nut-icon { color: var(--lime); background: transparent; border-color: transparent; }
.nut-today-details { padding: .5rem; }
.nut-week-bars { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: clamp(.35rem, 2vw, 1rem); margin-block: .5rem; }
.nut-week-bars li { display: grid; justify-items: center; gap: .25rem; color: var(--muted); }
.nut-week-track { display: flex; align-items: end; overflow: hidden; width: 100%; height: clamp(4.5rem, 19vw, 8rem); background: var(--line); border-radius: .4rem; }
.nut-week-track span { display: block; min-height: 2px; width: 100%; background: var(--green-dark); border-radius: .35rem .35rem 0 0; }
.nut-week-track[data-today=true] span { background: var(--lime); }
.nut-week p { font-size: .9rem; }
.nut-chart-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
```

</details>

<details>
<summary>features/progress/progress.css</summary>

[progress.css](frontend/src/features/progress/progress.css)

```css
.progress-page {
  max-width: 1400px;
  min-height: 100vh;
  margin: 0 auto;
  padding: clamp(1rem, 3vw, 2.4rem);
  color: var(--ink);
}
.progress-page, .progress-page * { box-sizing: border-box; }
.progress-header, .progress-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .85rem 1rem;
  flex-wrap: wrap;
}
.progress-header h1 { font-size: clamp(2.25rem, 5vw, 3.25rem); line-height: 1; }
.progress-page h1, .progress-page h2, .progress-page h3 { margin: 0; }
.progress-page h2 { font-size: 1.45rem; }
.progress-page p { margin: .5rem 0; }
.progress-header p, .progress-muted, .progress-page small { color: var(--muted); }
.progress-page a { color: var(--lime); text-underline-offset: .2em; }
.progress-page :is(button, select, input) {
  min-height: 44px;
  max-width: 100%;
  border: 1px solid var(--line);
  border-radius: .55rem;
  padding: .45rem .7rem;
  background: var(--background);
  color: var(--ink);
  font: inherit;
}
.progress-page button, .progress-page select { cursor: pointer; }
.progress-page button:disabled { opacity: .6; cursor: default; }
.progress-page button:not(:disabled):hover { border-color: var(--green); }
.progress-page .progress-primary { background: var(--green); color: #171817; border-color: transparent; font-weight: 800; }
.progress-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
.progress-page label { display: inline-flex; align-items: center; flex-wrap: wrap; gap: .45rem; color: var(--muted); }
.progress-tabs { display: flex; flex-wrap: wrap; gap: .25rem .9rem; border-bottom: 1px solid var(--line); margin-top: 1rem; }
.progress-tabs a {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  color: var(--muted);
  font-weight: 700;
  padding: .55rem .25rem;
  min-height: 44px;
  border-bottom: 2px solid transparent;
}
.progress-tabs a[aria-current] { color: var(--lime); border-color: var(--green); }
.progress-kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr));
  gap: .7rem;
  margin: 1rem 0;
}
.progress-kpi, .progress-panel, .progress-feedback {
  background: var(--surface);
  border-radius: .8rem;
  min-width: 0;
  padding: 1rem;
}
.progress-kpi { display: grid; gap: .2rem; align-content: start; }
.progress-kpi > span, .progress-page small { font-size: .85rem; }
.progress-kpi strong { font-size: 1.5rem; overflow-wrap: anywhere; }
.progress-page svg.home-icon { width: 22px; height: 22px; color: var(--green); flex: none; }
.progress-record-title, .progress-page .progress-record-title svg, .progress-records strong { color: #eac774; }
.progress-record-title { display: flex; align-items: center; gap: .45rem; }
.progress-kpi.progress-record-title { display: grid; }
.progress-grid { display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr); gap: .85rem; margin: .85rem 0; }
.progress-stack { display: grid; gap: .85rem; align-content: start; }
.progress-chart { width: 100%; min-width: 0; height: clamp(210px, 27vw, 300px); margin-top: .65rem; }
.progress-latest > strong, .progress-nutrition strong { display: inline-block; font-size: 1.45rem; }
.progress-latest > :is(a, button), .progress-nutrition > a { display: table; margin-top: .55rem; }
.progress-empty { padding: 1.1rem 0; color: var(--muted); }
.progress-feedback { margin-top: .8rem; border-left: 3px solid var(--green); }
.progress-feedback[role="alert"] { border-color: var(--danger); }
.progress-list { margin: .75rem 0 0; padding: 0; display: grid; gap: .55rem; list-style: none; }
.progress-list li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: .55rem;
  background: var(--background);
  border-radius: .6rem;
  padding: .65rem .8rem;
}
.progress-page small { display: block; }
.progress-row-info, .progress-exercise-info { display: flex; align-items: center; gap: .7rem; }
.progress-row-info svg { box-sizing: content-box; border-radius: .5rem; background: var(--green-soft); padding: .45rem; }
.progress-pagination { justify-content: center; margin-top: .85rem; }
.progress-page progress { width: 100%; height: .45rem; display: block; accent-color: var(--green); border: 0; background: var(--line); border-radius: 1rem; overflow: hidden; margin-block: .55rem; }
.progress-page progress::-webkit-progress-bar { background: var(--line); }
.progress-page progress::-webkit-progress-value { background: var(--green); }
.progress-page progress::-moz-progress-bar { background: var(--green); }
.progress-sport-totals { display: flex; flex-wrap: wrap; gap: .65rem 1.3rem; margin-top: .8rem; }
.progress-sport-totals strong { font-size: 1.35rem; }
.progress-groups { border-top: 1px solid var(--line); margin-top: .7rem; padding-top: .85rem; }
.progress-groups > div { display: grid; grid-template-columns: 1fr auto; margin-top: .5rem; }
.progress-groups progress { grid-column: 1 / -1; }
.progress-exercise-info { margin: .8rem 0; }
.progress-exercise-info img { object-fit: cover; border-radius: .55rem; }
.progress-dialog { width: min(28rem, calc(100% - 2rem)); border: 1px solid var(--line); border-radius: .8rem; background: var(--surface); color: var(--ink); padding: 1.3rem; }
.progress-dialog::backdrop { background: rgb(0 0 0 / .68); }
.progress-dialog form { display: grid; gap: .75rem; }
.progress-dialog label { display: grid; }
.progress-dialog .progress-actions { justify-content: flex-end; }
@media (max-width: 820px) {
  .progress-grid { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 420px) {
  .progress-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .progress-tabs { gap: .1rem .45rem; font-size: .88rem; }
}
.progress-panel > a:last-child { display: inline-block; margin-top: .65rem; }
```

</details>

<details>
<summary>features/routines/views/routines.css</summary>

[routines.css](frontend/src/features/routines/views/routines.css)

```css
.routine-page { --paper: #212320; --line: #454943; --muted: #bec4bb; --accent: #d7adff; max-width: 1120px; margin: auto; padding: clamp(16px, 4vw, 44px) clamp(12px, 3vw, 28px) 84px; overflow-wrap: anywhere; color: #f2f4ef; }
.routine-page h1 { font-size: clamp(2rem, 6vw, 3.5rem); font-weight: 800; line-height: 1.08; letter-spacing: -.04em; margin: 0; }
.routine-page h2 { font-weight: 750; font-size: 1.2rem; margin: 0; }
.routine-page p { margin: .5rem 0; }
.routine-header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 16px; margin-block: 12px 26px; }
.routine-header p, .routine-muted { color: var(--muted); }
.routine-muted { font-size: .875rem; }
.routine-page a { color: var(--accent); text-underline-offset: .2em; }
.routine-page button, .routine-menu summary, .routine-page .routine-primary, .routine-button { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 8px 13px; border: 1px solid var(--line); border-radius: 10px; font-weight: 700; font-size: .88rem; cursor: pointer; }
.routine-page .routine-primary { background: #bd80ff; color: #161019; border-color: #bd80ff; text-decoration: none; }
.routine-page button:disabled { opacity: .5; cursor: default; }
.routine-page button:hover:not(:disabled), .routine-page summary:hover { border-color: var(--accent); }
.routine-page :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.routine-card { background: var(--paper); border: 1px solid var(--line); border-radius: 16px; min-width: 0; }
.routine-panel, .routine-empty { padding: clamp(14px, 3vw, 22px); }
.routine-description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.routine-grid, .routine-week, .routine-stack { display: grid; gap: 14px; }
.routine-empty { text-align: center; padding-block: 35px; }
.routine-empty svg { margin: 0 auto 10px; color: var(--accent); }
.routine-empty a { margin-top: 12px; }
.routine-tags, .routine-actions, .routine-days { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.routine-tags span { padding: 3px 9px; border-radius: 20px; background: #36294a; color: #ecd9ff; font-size: .8rem; }
.routine-tabs { margin-bottom: 16px; }
.routine-tabs [aria-pressed=true] { border-color: var(--accent); background: #36294a; }
.routine-menu { position: relative; }
.routine-menu > div { position: absolute; z-index: 3; right: 0; min-width: 155px; background: #272828; border: 1px solid var(--line); border-radius: 12px; padding: 6px; box-shadow: 0 8px 24px #0009; display: grid; }
.routine-menu a, .routine-menu button { display: flex; align-items: center; justify-content: flex-start; min-height: 44px; padding: 8px; }
.routine-page .routine-danger, .routine-error { color: #ffabab; }
.routine-error { background: #351b1b; border-radius: 8px; padding: 10px; }
.routine-filters, .routine-fields { display: grid; gap: 12px; }
.routine-page label { display: grid; gap: 5px; color: #e2e6df; font-size: .875rem; min-width: 0; }
.routine-page input:not([type=checkbox]), .routine-page select, .routine-page textarea { color: #f2f4ef; background: #151714; border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; min-height: 44px; width: 100%; box-sizing: border-box; font-size: 1rem; }
.routine-days label { display: flex; align-items: center; min-height: 44px; border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px; }
.routine-days input { accent-color: #bd80ff; }
.routine-media { width: 68px; height: 58px; object-fit: contain; background: #171817; border-radius: 8px; flex: none; }
.routine-entry { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.routine-page summary { cursor: pointer; min-height: 44px; padding-block: 10px; }
.routine-save { position: sticky; bottom: var(--dashboard-bottom-nav-height, 60px); z-index: 4; display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px; background: #212320; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 5px 24px #0007; }
@media (min-width: 540px) {
  .routine-week { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .routine-filters, .routine-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 900px) {
  .routine-week { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .routine-save { bottom: 12px; }
}
.routine-measures { display: flex; flex-wrap: wrap; gap: 12px 24px; }
.routine-measures dt { color: var(--muted); font-size: .85rem; }
.routine-measures dd { font-weight: 750; }
.routine-catalog-anchor { scroll-margin-top: 64px; }
.routine-page details:has(input:invalid) summary { color: #ffabab; }
.routine-page .routine-save { flex-wrap: wrap; }
.routine-card .routine-actions { margin-top: 8px; }
.routine-page fieldset { min-inline-size: 0; }

.routine-list-page, .routine-form-page { max-width: 850px; }
.routine-list-page .routine-header { display: grid; gap: 12px; margin-block: 0 12px; }
.routine-list-page .routine-header p { margin-bottom: 0; }
.routine-list-page h1, .routine-form-header h1 { font-size: clamp(1.6rem, 4vw, 2.25rem); }
.routine-list-page .routine-new { width: 100%; }
.routine-list-page .routine-search input { background: var(--paper); }
.routine-list-controls { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; margin-block: 8px; }
.routine-list-controls .routine-tabs { margin: 0; gap: 4px; }
.routine-list-controls button { padding-inline: 9px; border-radius: 20px; }
.routine-list-controls .routine-sort select { background: transparent; }
.routine-list-page .routine-grid { gap: 10px; }
.routine-tile { display: grid; gap: 8px; padding: 12px; }
.routine-tile-heading { display: flex; gap: 10px; align-items: center; min-width: 0; }
.routine-tile-title { flex: 1; min-width: 0; }
.routine-tile-title h2 { font-size: 1.07rem; }
.routine-tile-title a { color: inherit; text-decoration: none; }
.routine-tile-title a:hover { color: var(--accent); text-decoration: underline; }
.routine-tile p { margin: 2px 0; }
.routine-tile .routine-thumbnail { width: 52px; height: 52px; object-fit: cover; }
.routine-cover { width: 100%; height: clamp(136px, 34vw, 260px); object-fit: cover; border-radius: 10px; }
.routine-tile .routine-menu summary { min-width: 44px; padding: 0; border-color: transparent; font-size: 1.25rem; }
.routine-tile .routine-updated { font-size: .75rem; }
.routine-tile-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; padding-top: 8px; border-top: 1px solid var(--line); }
.routine-tile-footer a { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding-inline: 8px; font-size: .875rem; text-decoration: none; }
.routine-tile-footer a:hover { text-decoration: underline; }
.routine-featured .routine-tile-footer > a { flex: 1; border-radius: 10px; }
.routine-featured .routine-tile-footer > a:first-child { background: #30332f; color: #f2f4ef; }

.routine-form-header { justify-content: flex-start; align-items: center; gap: 8px; margin-block: 0 12px; }
.routine-form-header a { display: grid; place-items: center; width: 44px; min-height: 44px; border-radius: 8px; text-decoration: none; font-size: 1.3rem; }
.routine-form-page form { padding: clamp(12px, 3vw, 22px); background: #171817; border: 1px solid var(--line); border-radius: 16px; }
.routine-form-page legend { margin-bottom: 6px; font-size: .875rem; }
.routine-form-page .routine-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
.routine-form-page .routine-days label { justify-content: center; padding: 0; background: var(--paper); cursor: pointer; }
.routine-form-page .routine-days label:has(:checked) { background: #bd80ff; color: #161019; font-weight: 750; }
.routine-form-page .routine-days label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.routine-section-heading, .routine-exercise-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.routine-section-heading p { margin: 0; font-size: .875rem; color: var(--accent); }
.routine-exercise-editor { padding: 10px; }
.routine-exercise-top .routine-entry { margin: 0; flex: 1; min-width: 0; }
.routine-exercise-top .routine-media { width: 44px; height: 44px; }
.routine-exercise-top button, .routine-exercise-actions button { background: transparent; padding-inline: 8px; }
.routine-exercise-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
.routine-exercise-fields input { text-align: center; }
.routine-extra > summary { color: var(--muted); font-size: .875rem; }
.routine-form-page .routine-save { margin-top: 14px; gap: 4px; text-align: center; }
.routine-form-page .routine-save > * { width: 100%; }
.routine-form-page .routine-save > a { padding: 5px; font-size: .875rem; }
.routine-catalog-panel > summary { display: grid; place-items: center; color: var(--accent); border: 1px solid var(--line); border-radius: 10px; font-weight: 700; }
.routine-catalog-panel[open] > summary { margin-bottom: 8px; }
@media (min-width: 480px) {
  .routine-exercise-fields { grid-template-columns: repeat(auto-fit, minmax(94px, 1fr)); }
}
.routine-visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
```

</details>

<details>
<summary>features/training/views/history.css</summary>

[history.css](frontend/src/features/training/views/history.css)

```css
.history-page {
  --history-bg: var(--background);
  --history-card: var(--surface);
  --history-border: var(--line);
  --history-control-border: #8763a3;
  --history-text: var(--ink);
  --history-muted: var(--muted);
  --history-accent: var(--lime);
  min-height: 100vh;
  background: var(--history-bg);
  color: var(--history-text);
  color-scheme: dark;
  accent-color: var(--history-accent);
  padding: clamp(.85rem, 3vw, 2rem) clamp(.65rem, 3vw, 2rem) 5rem;
}
.history-shell, .history-stack, .history-panel { display: grid; gap: .8rem; min-width: 0; }
.history-shell { width: min(100%, 58rem); margin-inline: auto; gap: 1rem; }
.history-page :is(h1, h2, h3, h4, p, dl, dd, ul) { margin: 0; }
.history-page h1 { font-size: clamp(1.85rem, 5vw, 3rem); line-height: 1.08; letter-spacing: -.035em; }
.history-page h2 { font-size: clamp(1.15rem, 3vw, 1.55rem); }
.history-page h3 { font-size: 1.11rem; overflow-wrap: anywhere; }
.history-heading p, .history-muted, .history-page dt { color: var(--history-muted); }
.history-heading { display: grid; gap: .5rem; padding-block: .5rem; }
.history-page a { color: var(--history-accent); text-underline-offset: .2em; }
.history-page :is(button, select, input, textarea) { font: inherit; }
.history-page :is(button, select, input:not([type="checkbox"]), textarea) {
  background: var(--history-bg);
  color: var(--history-text);
  border: 1px solid var(--history-control-border);
  border-radius: .55rem;
  min-height: 44px;
  padding: .5rem .7rem;
  transition: background-color .16s ease, border-color .16s ease, color .16s ease, opacity .16s ease, transform .16s ease;
}
.history-page :is(button, summary, select) { cursor: pointer; }
.history-page :is(input, select, textarea):focus { border-color: var(--history-accent); }
.history-page button:active:not(:disabled) { transform: translateY(1px); }
.history-page :focus-visible { outline: 2px solid var(--history-accent); outline-offset: 3px; }
.history-page button:disabled { opacity: .55; cursor: default; }
.history-page button:hover:not(:disabled), .history-page button[aria-pressed="true"] { border-color: var(--green); background: var(--green-soft); }
.history-card { transition: background-color .18s ease, border-color .18s ease, box-shadow .18s ease; }
.history-card[data-reference] { background: var(--green-soft); }
.history-card[data-reference], .history-card:focus-within { border-color: var(--green); }
@media (hover: hover) {
  .history-card:hover { border-color: var(--green); box-shadow: 0 .35rem 1rem #0004; }
}
.history-page :is([role="alert"], [role="status"]), .history-menu[open] > div {
  animation: ui-enter .18s ease-out;
}
.history-nav, .history-actions, .history-between { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .8rem; }
.history-between, .history-nav { justify-content: space-between; }
.history-nav a, .history-actions a { display: inline-flex; min-height: 44px; align-items: center; }
.history-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
.history-summary > div, .history-card, .history-panel, .history-toolbar, .history-empty {
  border: 1px solid var(--history-border);
  background: var(--history-card);
  border-radius: .7rem;
  padding: clamp(.65rem, 2vw, 1.12rem);
}
.history-summary > div { display: grid; gap: .25rem; }
.history-summary dd { grid-row: 1; font-size: clamp(1.05rem, 3vw, 1.6rem); font-weight: 780; }
.history-page dt { font-size: .83rem; line-height: 1.25; }
.history-toolbar, .history-filters[open], .history-empty { display: grid; gap: .8rem; }
.history-search input { width: 100%; }
.history-form-grid { display: grid; gap: .65rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); }
.history-page label { display: grid; gap: .3rem; color: var(--history-muted); }
.history-page label, .history-page input, .history-page select { min-width: 0; }
.history-page label.history-check { display: flex; align-items: center; min-height: 44px; }
.history-page details[open] > summary { margin-bottom: .55rem; }
.history-indicator { display: inline-block; background: var(--history-accent); width: .5rem; height: .5rem; border-radius: 50%; }
.history-month { text-transform: capitalize; }
.history-card { display: grid; gap: .75rem; }
.history-card-top { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: .65rem; }
.history-card-top p { font-size: .84rem; }
.history-date { display: grid; place-items: center; background: var(--green-soft); color: var(--history-accent); padding: .4rem .55rem; border-radius: .55rem; min-width: 3.1rem; }
.history-date small { text-transform: uppercase; font-size: .61rem; }
.history-date strong { font-size: 1.3rem; line-height: 1.1; }
.history-menu { position: relative; }
.history-menu summary { list-style: none; border-radius: .4rem; min-width: 44px; min-height: 44px; display: grid; place-items: center; font-size: 1.45rem; }
.history-menu summary::-webkit-details-marker { display: none; }
.history-menu > div { position: absolute; right: 0; z-index: 3; display: grid; gap: .25rem; width: max-content; padding: .35rem; border: 1px solid var(--history-border); background: var(--history-card); border-radius: .55rem; box-shadow: 0 .5rem 1rem #0007; }
.history-menu :is(button, a) { text-align: left; padding: .5rem .7rem; }
.history-card-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr)); gap: .5rem; }
.history-card-metrics dd { font-weight: 750; }
.history-tags { display: flex; flex-wrap: wrap; gap: .35rem; }
.history-tags span { padding: .2rem .5rem; background: var(--history-bg); border-radius: .35rem; font-size: .8rem; }
.history-page .history-record { background: #44371f; color: #ffe0a0; }
.history-card-footer { display: flex; justify-content: space-between; gap: .5rem; border-top: 1px solid var(--history-border); padding-top: .35rem; }
.history-card-footer button { border-color: transparent; background: transparent; color: var(--history-accent); }
.history-page .history-primary { background: var(--history-accent); color: var(--history-card); border-color: var(--history-accent); border-radius: .55rem; padding: .55rem .75rem; font-weight: 750; text-decoration: none; }
.history-page .history-primary:hover:not(:disabled) { background: var(--green); color: var(--history-card); }
.history-page .history-danger { color: #ffb3ae; }
.history-error { display: grid; gap: .5rem; border: 1px solid #8c5350; border-radius: .55rem; padding: .75rem; background: #432926; color: #ffdfdb; }
.history-error button { justify-self: start; }
.history-empty { justify-items: center; text-align: center; padding-block: 2rem; }
.history-empty > span { color: var(--history-accent); font-size: 2rem; }
.history-empty .history-actions { justify-content: center; }
.history-calendar { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center; gap: .22rem; }
.history-calendar button { display: grid; place-items: center; min-width: 0; padding: .2rem 0; }
.history-calendar button small { display: inline-block; min-width: 1.1rem; color: var(--history-card); background: var(--history-accent); border-radius: .8rem; font-size: .65rem; }
.history-calendar [aria-current="date"] { box-shadow: inset 0 0 0 1px var(--history-accent); }
.history-dialog {
  border: 1px solid var(--history-border);
  border-radius: .75rem;
  background: var(--history-bg);
  color: var(--history-text);
  margin: auto;
  width: min(calc(100% - 1.25rem), 48rem);
  max-height: 90dvh;
  overflow: auto;
  padding: clamp(.65rem, 2vw, 1.3rem);
}
.history-dialog[open] { animation: ui-enter .2s ease-out; }
.history-dialog::backdrop { background: rgb(0 0 0 / 75%); }
.history-dialog-close { display: flex; justify-content: end; margin-bottom: .55rem; }
.history-detail-heading { display: grid; gap: .4rem; }
.history-exercise-title { display: flex; gap: .7rem; align-items: center; }
.history-exercise-title img { border-radius: .5rem; object-fit: cover; background: var(--background); }
.history-scroll { overflow-x: auto; }
.history-scroll table { width: 100%; border-collapse: collapse; font-size: .86rem; }
.history-scroll :is(th, td) { text-align: left; border-bottom: 1px solid var(--history-border); padding: .55rem .45rem; }
.history-muscle label { grid-template-columns: 1fr auto; }
.history-muscle progress { grid-column: 1 / -1; width: 100%; accent-color: var(--history-accent); }
.history-set-editor { min-width: 0; border: 1px solid var(--history-border); border-radius: .45rem; padding: .55rem; }
.history-set-editor button { margin-top: .45rem; }
.history-page form > fieldset { padding: 0; border: 0; }
.history-visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (min-width: 39rem) {
  .history-summary { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .history-calendar button { min-height: 56px; }
}
```

</details>

<details>
<summary>features/training/views/training.css</summary>

[training.css](frontend/src/features/training/views/training.css)

```css
.training-page {
  min-height: 100vh;
  padding: 1rem 1rem 6rem;
  background: #171817;
  color: var(--ink);
}

.training-shell {
  display: grid;
  gap: 1rem;
  width: min(100%, 58rem);
  margin-inline: auto;
}

.training-page h1, .training-page h2, .training-page h3, .training-page p { margin: 0; }
.training-page h1 { font-size: clamp(2.1rem, 6vw, 3.6rem); line-height: 1; }
.training-page h2 { font-size: 1.65rem; line-height: 1.1; }
.training-page h3 { font-size: 1.45rem; line-height: 1.1; }
.training-page a { color: var(--lime); text-underline-offset: .2em; }
.training-top, .training-actions, .training-dialog-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .55rem .75rem;
}
.training-top, .training-dialog-heading, .training-section-heading { justify-content: space-between; }
.training-top a { min-height: 44px; display: inline-flex; align-items: center; font-weight: 700; }

.training-card, .training-hero, .training-work {
  display: grid;
  gap: .9rem;
  min-width: 0;
}
.training-card, .training-hero {
  padding: clamp(.85rem, 3vw, 1.5rem);
  border: 1px solid #444641;
  border-radius: 1rem;
  background: #212320;
}
.training-hero { padding-block: 1.6rem; background: #282030; border-color: #684981; }
.training-hero button { justify-self: start; }
.training-eyebrow, .training-sync { color: var(--lime); font-weight: 700; }
.training-muted, .training-page small { color: var(--muted); }
.training-error { color: #ffadad; }

.training-page button, .training-dialog button {
  min-height: 44px;
  padding: .5rem .8rem;
  border: 1px solid #5a5d56;
  border-radius: .6rem;
  color: var(--ink);
  background: #272925;
  font-size: .95rem;
  font-weight: 700;
  cursor: pointer;
}
.training-page button:hover, .training-dialog button:hover { border-color: var(--lime); }
.training-page button:disabled, .training-dialog button:disabled { opacity: .55; cursor: default; }
.training-page .training-primary, .training-dialog .training-primary {
  color: #180f21;
  background: var(--lime);
  border-color: var(--lime);
}
.training-actions > label { flex: 1 1 12rem; }
.training-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem; }
.training-metrics > div {
  display: grid;
  gap: .2rem;
  min-width: 0;
  padding: .55rem .75rem;
  border-radius: .65rem;
  background: #171817;
}
.training-metrics strong { font-size: clamp(1rem, 4vw, 1.45rem); overflow-wrap: anywhere; }
.training-page progress { width: 100%; height: .75rem; accent-color: var(--green); }
.training-page label, .training-dialog label { display: grid; gap: .25rem; min-width: 0; font-size: .85rem; font-weight: 700; }
.training-page input:not([type=checkbox]), .training-page select, .training-page textarea,
.training-dialog input:not([type=checkbox], [type=radio]), .training-dialog select {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: .45rem .55rem;
  color: var(--ink);
  background: #171817;
  border: 1px solid #5a5d56;
  border-radius: .5rem;
  font-size: 1rem;
}
.training-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .55rem; }
.training-exercise-heading { display: flex; align-items: center; gap: .75rem; }
.training-exercise-heading img { object-fit: cover; border-radius: .5rem; }
.training-work { padding: 0; border: 0; margin: 0; }
.training-page summary, .training-dialog summary { cursor: pointer; min-height: 44px; align-content: center; }
.training-page details[open] > :not(summary), .training-dialog details[open] > :not(summary) { margin-block: .4rem; }
.training-page input[type=checkbox], .training-dialog input:is([type=radio], [type=checkbox]) {
  width: 1.2rem;
  height: 1.2rem;
  accent-color: var(--green);
}
.training-page .training-toggle { display: flex; align-items: center; min-height: 44px; }
.training-summary-exercise { border-top: 1px solid #444641; padding-top: .75rem; }

.training-dialog {
  box-sizing: border-box;
  width: min(calc(100% - 1rem), 42rem);
  max-height: 90dvh;
  margin: auto;
  padding: 1rem;
  color: var(--ink);
  background: #212320;
  border: 1px solid #5a5d56;
  border-radius: 1rem;
}
.training-dialog[open] { display: grid; gap: .75rem; }
.training-dialog::backdrop { background: rgb(0 0 0 / 75%); }
.training-catalog-results { overflow-y: auto; min-height: 0; }
.training-catalog-item { padding: .4rem 0; border-bottom: 1px solid #444641; }
.training-catalog-item > label { display: flex; align-items: center; min-height: 44px; gap: .65rem; }
.training-catalog-item span { display: grid; }
@media (min-width: 660px) {
  .training-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

.training-session {
  display: grid;
  gap: .55rem;
  min-width: 0;
  box-sizing: border-box;
  width: min(100%, 46rem);
  margin-inline: auto;
  padding: .65rem;
  border: 1px solid #444641;
  border-radius: 1rem;
  background: #171817;
}

.training-session-header { display: flex; align-items: center; gap: .35rem; }
.training-session-title { flex: 1; min-width: 0; }
.training-session-title h1 { font-size: clamp(1.35rem, 4vw, 1.9rem); overflow-wrap: anywhere; }
.training-session h2 { font-size: 1.2rem; }
.training-pill {
  display: inline-block;
  width: fit-content;
  padding: .1rem .4rem;
  border-radius: 1rem;
  color: var(--lime);
  background: var(--green-soft);
  font-size: .75rem;
  font-weight: 700;
}
.training-session-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .4rem; }
.training-session-metrics > div {
  display: grid;
  gap: .2rem;
  padding: .55rem;
  border-radius: .65rem;
  background: #212320;
}
.training-session-metrics span { color: var(--lime); }
.training-session-metrics strong { font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.training-session progress { height: .4rem; border: 0; border-radius: 1rem; background: #444641; }
.training-session progress::-webkit-progress-bar { border-radius: 1rem; background: #444641; }
.training-session progress::-webkit-progress-value { border-radius: 1rem; background: var(--lime); }
.training-session progress::-moz-progress-bar { border-radius: 1rem; background: var(--lime); }
.training-session .training-work { gap: .55rem; }
.training-session .training-subtle, .training-session .training-icon-button {
  display: inline-grid;
  place-items: center;
  color: var(--lime);
  background: transparent;
  border-color: transparent;
}
.training-session .training-icon-button { min-width: 44px; min-height: 44px; padding: .25rem; font-size: 1.2rem; }

.training-session .training-exercise {
  position: relative;
  display: block;
  min-width: 0;
  padding: .4rem .55rem;
  border-radius: .75rem;
  background: #212320;
}
.training-session .training-exercise-toggle {
  display: flex;
  align-items: center;
  gap: .65rem;
  width: 100%;
  padding: .15rem;
  border: 0;
  background: transparent;
  text-align: left;
}
.training-session .training-exercise[data-expanded=true] .training-exercise-toggle { padding-inline-end: 44px; }
.training-exercise-title { display: grid; gap: .15rem; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.training-exercise-title small { font-weight: 400; }
.training-exercise-placeholder {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  flex: none;
  border-radius: .55rem;
  color: var(--muted);
  background: #272925;
}
.training-session .training-exercise-heading img { flex: none; }
.training-exercise-body:not([hidden]) { display: grid; gap: .45rem; margin-top: .4rem; }
.training-menu { position: relative; }
.training-session .training-exercise-menu { position: absolute; inset: .45rem .45rem auto auto; }
.training-menu > summary { list-style: none; cursor: pointer; }
.training-menu > summary::-webkit-details-marker { display: none; }
.training-session .training-menu-panel {
  position: absolute;
  z-index: 4;
  inset-inline-end: 0;
  display: grid;
  gap: .45rem;
  box-sizing: border-box;
  width: min(18rem, calc(100vw - 4.5rem));
  min-width: 0;
  padding: .65rem;
  border: 1px solid #5a5d56;
  border-radius: .65rem;
  background: #272925;
}
.training-session .training-sets { gap: 0; }
.training-session .training-set {
  display: grid;
  grid-template-columns: minmax(1.65rem, .55fr) minmax(2.2rem, 1fr) repeat(var(--training-fields, 2), minmax(0, 1.25fr)) 36px 28px;
  align-items: center;
  gap: .25rem;
  padding: .15rem 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  font-size: .85rem;
}
.training-session .training-sets[data-fields="1"] { --training-fields: 1; }
.training-session .training-set + .training-set { border-top: 1px solid var(--line); }
.training-session .training-set-head { color: var(--muted); font-size: .72rem; padding-block: .35rem; }
.training-session .training-set small { overflow-wrap: anywhere; }
.training-session .training-set input { min-height: 38px; background: #272925; text-align: center; padding-inline: .15rem; appearance: textfield; }
.training-session .training-set input::-webkit-inner-spin-button { appearance: none; }
.training-session :is(.training-check, .training-remove-set) { padding-inline: 0; border: 0; background: transparent; }
.training-session .training-check { color: var(--muted); }
.training-session .training-check[aria-pressed=true] { color: var(--lime); }
.training-session .training-remove-set { color: var(--muted); }
.training-session .training-add-set { justify-self: stretch; color: var(--lime); }
.training-session .training-exercise-note summary { color: var(--muted); font-size: .85rem; }
.training-rest-strip {
  display: flex;
  align-items: center;
  gap: .35rem;
  min-width: 0;
  padding: .3rem .55rem;
  border: 1px solid #684981;
  border-radius: .65rem;
  background: #282030;
}
.training-rest-strip > span, .training-rest-strip strong { color: var(--lime); }
.training-rest-strip > div { flex: 1; display: grid; min-width: 0; }
.training-rest-strip strong { font-size: 1.2rem; font-variant-numeric: tabular-nums; }
.training-session .training-rest-strip button { padding-inline: .4rem; }
.training-session .training-rest-strip .training-icon-button { min-width: 34px; }
.training-session .training-finish { display: grid; gap: .35rem; padding-top: 0; }
.training-session .training-sync { font-size: .85rem; }
```

</details>

<details>
<summary>Paleta literal por archivo y equivalentes RGB</summary>

| Literal | Canales | Referencias |
| --- | --- | --- |
| `#0004` | 0, 0, 0 / α=68/255 | [features/landing/landing.css](frontend/src/features/landing/landing.css), [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#0005` | 0, 0, 0 / α=85/255 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#0007` | 0, 0, 0 / α=119/255 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#0009` | 0, 0, 0 / α=153/255 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#0a070ce0` | 10, 7, 12 / α=224/255 | [features/nutrition/views/nutrition.css](frontend/src/features/nutrition/views/nutrition.css) |
| `#10110f` | 16, 17, 15 / α=1 | [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/reports/ReportActions.jsx](frontend/src/features/reports/ReportActions.jsx) |
| `#111310` | 17, 19, 16 / α=1 | [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `#141316` | 20, 19, 22 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#150e1bd9` | 21, 14, 27 / α=217/255 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#151714` | 21, 23, 20 / α=1 | [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ClientesSedeTab.jsx](frontend/src/features/admin/components/ClientesSedeTab.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/reports/CentroReportes.jsx](frontend/src/features/reports/CentroReportes.jsx), [features/reports/ReportActions.jsx](frontend/src/features/reports/ReportActions.jsx), [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx), [features/training/components/TrainingExercisePicker.jsx](frontend/src/features/training/components/TrainingExercisePicker.jsx) |
| `#161019` | 22, 16, 25 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#161419` | 22, 20, 25 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#161b17` | 22, 27, 23 / α=1 | [features/training/views/TrainingProgressPage.jsx](frontend/src/features/training/views/TrainingProgressPage.jsx) |
| `#17111d` | 23, 17, 29 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#17141b` | 23, 20, 27 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#171817` | 23, 24, 23 / α=1 | [app/(auth)/verify-otp/page.jsx](frontend/src/app/%28auth%29/verify-otp/page.jsx), [components/ui/Skeleton.jsx](frontend/src/components/ui/Skeleton.jsx), [features/auth/views/AuthCallbackPage.jsx](frontend/src/features/auth/views/AuthCallbackPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/dashboard/views/dashboard-navigation.css](frontend/src/features/dashboard/views/dashboard-navigation.css), [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/exercises/views/ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/particular/views/ParticularDashboardPage.jsx](frontend/src/features/particular/views/ParticularDashboardPage.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/payments/views/PaymentsPage.jsx](frontend/src/features/payments/views/PaymentsPage.jsx), [features/progress/progress.css](frontend/src/features/progress/progress.css), [features/reports/CentroReportes.jsx](frontend/src/features/reports/CentroReportes.jsx), [features/reviews/components/ColaModeracion.jsx](frontend/src/features/reviews/components/ColaModeracion.jsx), [features/reviews/components/DenunciarResena.jsx](frontend/src/features/reviews/components/DenunciarResena.jsx), [features/reviews/components/RespuestaOficial.jsx](frontend/src/features/reviews/components/RespuestaOficial.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx), [features/training/components/TrainingExercisePicker.jsx](frontend/src/features/training/components/TrainingExercisePicker.jsx), [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#180f21` | 24, 15, 33 / α=1 | [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#19151d` | 25, 21, 29 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#19151e` | 25, 21, 30 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#19161e` | 25, 22, 30 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#1a1024` | 26, 16, 36 / α=1 | [features/nutrition/views/nutrition.css](frontend/src/features/nutrition/views/nutrition.css) |
| `#1a171f` | 26, 23, 31 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#1c1e1b` | 28, 30, 27 / α=1 | [app/globals.css](frontend/src/app/globals.css), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/nutrition/components/ProgressNutrition.jsx](frontend/src/features/nutrition/components/ProgressNutrition.jsx) |
| `#1d1226` | 29, 18, 38 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#1d1b20` | 29, 27, 32 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#201326b8` | 32, 19, 38 / α=184/255 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#201326ed` | 32, 19, 38 / α=237/255 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#20221d` | 32, 34, 29 / α=1 | [features/exercises/components/BodyMuscleDiagram.jsx](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx) |
| `#211d24` | 33, 29, 36 / α=1 | [features/nutrition/views/nutrition.css](frontend/src/features/nutrition/views/nutrition.css) |
| `#212320` | 33, 35, 32 / α=1 | [components/ui/ModeBadge.jsx](frontend/src/components/ui/ModeBadge.jsx), [components/ui/Skeleton.jsx](frontend/src/components/ui/Skeleton.jsx), [features/admin/components/AdminHeader.jsx](frontend/src/features/admin/components/AdminHeader.jsx), [features/admin/components/ClientesSedeTab.jsx](frontend/src/features/admin/components/ClientesSedeTab.jsx), [features/admin/components/CommunicationTab.jsx](frontend/src/features/admin/components/CommunicationTab.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/CreateAdminTab.jsx](frontend/src/features/admin/components/CreateAdminTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/exercises/views/ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/components/SubscriptionCard.jsx](frontend/src/features/payments/components/SubscriptionCard.jsx), [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/reviews/components/ColaModeracion.jsx](frontend/src/features/reviews/components/ColaModeracion.jsx), [features/reviews/components/MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx), [features/reviews/components/ResumenResenas.jsx](frontend/src/features/reviews/components/ResumenResenas.jsx), [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/components/ReportesPersonales.jsx](frontend/src/features/training/components/ReportesPersonales.jsx), [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#222520` | 34, 37, 32 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#242424` | 36, 36, 36 / α=1 | [app/globals.css](frontend/src/app/globals.css), [features/admin/components/AdminHeader.jsx](frontend/src/features/admin/components/AdminHeader.jsx) |
| `#251833` | 37, 24, 51 / α=1 | [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `#262822` | 38, 40, 34 / α=1 | [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx) |
| `#272828` | 39, 40, 40 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#272925` | 39, 41, 37 / α=1 | [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#281d33` | 40, 29, 51 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#28202f` | 40, 32, 47 / α=1 | [features/nutrition/views/nutrition.css](frontend/src/features/nutrition/views/nutrition.css) |
| `#282030` | 40, 32, 48 / α=1 | [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#28232d` | 40, 35, 45 / α=1 | [features/nutrition/views/nutrition.css](frontend/src/features/nutrition/views/nutrition.css) |
| `#292b28` | 41, 43, 40 / α=1 | [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/exercises/views/ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx) |
| `#2a2034` | 42, 32, 52 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#2a2d27` | 42, 45, 39 / α=1 | [features/exercises/components/BodyMuscleDiagram.jsx](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx) |
| `#2b1d37` | 43, 29, 55 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#2b2333` | 43, 35, 51 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#30332f` | 48, 51, 47 / α=1 | [app/globals.css](frontend/src/app/globals.css), [components/ui/Skeleton.jsx](frontend/src/components/ui/Skeleton.jsx), [features/admin/components/AdminHeader.jsx](frontend/src/features/admin/components/AdminHeader.jsx), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/nutrition/components/ProgressNutrition.jsx](frontend/src/features/nutrition/components/ProgressNutrition.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx) |
| `#313730` | 49, 55, 48 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#321d47` | 50, 29, 71 / α=1 | [app/globals.css](frontend/src/app/globals.css), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx) |
| `#33362f` | 51, 54, 47 / α=1 | [features/exercises/components/BodyMuscleDiagram.jsx](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx) |
| `#351b1b` | 53, 27, 27 / α=1 | [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx) |
| `#36294a` | 54, 41, 74 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#383c35` | 56, 60, 53 / α=1 | [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `#3b3542` | 59, 53, 66 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#3e453e` | 62, 69, 62 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#41314d` | 65, 49, 77 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#41433f` | 65, 67, 63 / α=1 | [components/ui/ModeBadge.jsx](frontend/src/components/ui/ModeBadge.jsx), [components/ui/Skeleton.jsx](frontend/src/components/ui/Skeleton.jsx), [features/admin/components/AdminHeader.jsx](frontend/src/features/admin/components/AdminHeader.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ClientesSedeTab.jsx](frontend/src/features/admin/components/ClientesSedeTab.jsx), [features/admin/components/CommunicationTab.jsx](frontend/src/features/admin/components/CommunicationTab.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/CreateAdminTab.jsx](frontend/src/features/admin/components/CreateAdminTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/exercises/views/ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/components/SubscriptionCard.jsx](frontend/src/features/payments/components/SubscriptionCard.jsx), [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/reports/CentroReportes.jsx](frontend/src/features/reports/CentroReportes.jsx), [features/reviews/components/ColaModeracion.jsx](frontend/src/features/reviews/components/ColaModeracion.jsx), [features/reviews/components/DenunciarResena.jsx](frontend/src/features/reviews/components/DenunciarResena.jsx), [features/reviews/components/MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx), [features/reviews/components/ResumenResenas.jsx](frontend/src/features/reviews/components/ResumenResenas.jsx), [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/training/components/ReportesPersonales.jsx](frontend/src/features/training/components/ReportesPersonales.jsx) |
| `#41463f` | 65, 70, 63 / α=1 | [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/reports/CentroReportes.jsx](frontend/src/features/reports/CentroReportes.jsx), [features/reports/ReportActions.jsx](frontend/src/features/reports/ReportActions.jsx), [features/reviews/components/ColaModeracion.jsx](frontend/src/features/reviews/components/ColaModeracion.jsx), [features/reviews/components/MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx), [features/reviews/components/RespuestaOficial.jsx](frontend/src/features/reviews/components/RespuestaOficial.jsx), [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/reviews/components/VotoUtil.jsx](frontend/src/features/reviews/components/VotoUtil.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx), [features/training/components/TrainingExercisePicker.jsx](frontend/src/features/training/components/TrainingExercisePicker.jsx) |
| `#432926` | 67, 41, 38 / α=1 | [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#434843` | 67, 72, 67 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#44371f` | 68, 55, 31 / α=1 | [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#444641` | 68, 70, 65 / α=1 | [features/training/views/TrainingProgressPage.jsx](frontend/src/features/training/views/TrainingProgressPage.jsx), [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#454943` | 69, 73, 67 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#47414b` | 71, 65, 75 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#4e405b` | 78, 64, 91 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#574362` | 87, 67, 98 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#584865` | 88, 72, 101 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#58515d` | 88, 81, 93 / α=1 | [features/nutrition/views/nutrition.css](frontend/src/features/nutrition/views/nutrition.css) |
| `#5a5d56` | 90, 93, 86 / α=1 | [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#5ba8ff` | 91, 168, 255 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#5ee7d8` | 94, 231, 216 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#61506d` | 97, 80, 109 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#63477a` | 99, 71, 122 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#654981` | 101, 73, 129 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#684981` | 104, 73, 129 / α=1 | [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#6b5b78` | 107, 91, 120 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#6f756b` | 111, 117, 107 / α=1 | [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js) |
| `#6fcf97` | 111, 207, 151 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#75677d` | 117, 103, 125 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#75dfa2` | 117, 223, 162 / α=1 | [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |
| `#765693` | 118, 86, 147 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#7fd6c2` | 127, 214, 194 / α=1 | [features/exercises/components/BodyMuscleDiagram.jsx](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx), [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#8441c6` | 132, 65, 198 / α=1 | [app/globals.css](frontend/src/app/globals.css) |
| `#8763a3` | 135, 99, 163 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css), [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#8c5350` | 140, 83, 80 / α=1 | [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#8fd14f` | 143, 209, 79 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#a24eed` | 162, 78, 237 / α=1 | [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx) |
| `#a457f2` | 164, 87, 242 / α=1 | [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |
| `#a8ea87` | 168, 234, 135 / α=1 | [features/training/views/TrainingProgressPage.jsx](frontend/src/features/training/views/TrainingProgressPage.jsx) |
| `#a9afa7` | 169, 175, 167 / α=1 | [app/(auth)/verify-otp/page.jsx](frontend/src/app/%28auth%29/verify-otp/page.jsx), [app/globals.css](frontend/src/app/globals.css), [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [features/admin/components/AdminHeader.jsx](frontend/src/features/admin/components/AdminHeader.jsx), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ClientesSedeTab.jsx](frontend/src/features/admin/components/ClientesSedeTab.jsx), [features/admin/components/CommunicationTab.jsx](frontend/src/features/admin/components/CommunicationTab.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/CreateAdminTab.jsx](frontend/src/features/admin/components/CreateAdminTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/admin/components/SubscriptionTab.jsx](frontend/src/features/admin/components/SubscriptionTab.jsx), [features/auth/views/AuthCallbackPage.jsx](frontend/src/features/auth/views/AuthCallbackPage.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/exercises/components/BodyMuscleDiagram.jsx](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/exercises/views/ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx), [features/nutrition/components/ProgressNutrition.jsx](frontend/src/features/nutrition/components/ProgressNutrition.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/components/PaymentOptions.jsx](frontend/src/features/payments/components/PaymentOptions.jsx), [features/payments/components/SubscriptionCard.jsx](frontend/src/features/payments/components/SubscriptionCard.jsx), [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/payments/views/PaymentsPage.jsx](frontend/src/features/payments/views/PaymentsPage.jsx), [features/reviews/components/MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx), [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/reviews/components/VotoUtil.jsx](frontend/src/features/reviews/components/VotoUtil.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/training/components/TrainingExercisePicker.jsx](frontend/src/features/training/components/TrainingExercisePicker.jsx) |
| `#b56cff` | 181, 108, 255 / α=1 | [app/globals.css](frontend/src/app/globals.css), [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/exercises/views/ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx), [features/nutrition/components/History.jsx](frontend/src/features/nutrition/components/History.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/components/PaymentOptions.jsx](frontend/src/features/payments/components/PaymentOptions.jsx), [features/payments/components/SubscriptionCard.jsx](frontend/src/features/payments/components/SubscriptionCard.jsx), [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/payments/views/PaymentsPage.jsx](frontend/src/features/payments/views/PaymentsPage.jsx), [features/reviews/components/RespuestaOficial.jsx](frontend/src/features/reviews/components/RespuestaOficial.jsx), [features/reviews/components/VotoUtil.jsx](frontend/src/features/reviews/components/VotoUtil.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx), [features/training/components/TrainingExercisePicker.jsx](frontend/src/features/training/components/TrainingExercisePicker.jsx) |
| `#b8c1b5` | 184, 193, 181 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#b8c6ba` | 184, 198, 186 / α=1 | [features/training/views/TrainingProgressPage.jsx](frontend/src/features/training/views/TrainingProgressPage.jsx) |
| `#bd80ff` | 189, 128, 255 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#bec4bb` | 190, 196, 187 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#c0c7bd` | 192, 199, 189 / α=1 | [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/CreateAdminTab.jsx](frontend/src/features/admin/components/CreateAdminTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx), [features/training/components/TrainingExercisePicker.jsx](frontend/src/features/training/components/TrainingExercisePicker.jsx) |
| `#c2bac8` | 194, 186, 200 / α=1 | [features/landing/landing.css](frontend/src/features/landing/landing.css) |
| `#c792ea` | 199, 146, 234 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#c7ccc2` | 199, 204, 194 / α=1 | [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx) |
| `#c8cbc5` | 200, 203, 197 / α=1 | [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/components/PaymentOptions.jsx](frontend/src/features/payments/components/PaymentOptions.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |
| `#d5ad55` | 213, 173, 85 / α=1 | [features/reviews/components/MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx), [features/reviews/components/ResumenResenas.jsx](frontend/src/features/reviews/components/ResumenResenas.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx) |
| `#d6a7ff` | 214, 167, 255 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#d7adff` | 215, 173, 255 / α=1 | [app/globals.css](frontend/src/app/globals.css), [components/ui/ModeBadge.jsx](frontend/src/components/ui/ModeBadge.jsx), [features/admin/components/AdminHeader.jsx](frontend/src/features/admin/components/AdminHeader.jsx), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/nutrition/components/ProgressNutrition.jsx](frontend/src/features/nutrition/components/ProgressNutrition.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/reviews/components/RespuestaOficial.jsx](frontend/src/features/reviews/components/RespuestaOficial.jsx), [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/reviews/components/VotoUtil.jsx](frontend/src/features/reviews/components/VotoUtil.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/components/ReportesPersonales.jsx](frontend/src/features/training/components/ReportesPersonales.jsx) |
| `#dbb6ff` | 219, 182, 255 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#ddd7f5` | 221, 215, 245 / α=1 | [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx) |
| `#e2e6df` | 226, 230, 223 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#e5c5ff` | 229, 197, 255 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#e8c879` | 232, 200, 121 / α=1 | [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx) |
| `#e8dcc4` | 232, 220, 196 / α=1 | [features/admin/components/NoDisponible.jsx](frontend/src/features/admin/components/NoDisponible.jsx) |
| `#eac774` | 234, 199, 116 / α=1 | [features/progress/progress.css](frontend/src/features/progress/progress.css) |
| `#ecd9ff` | 236, 217, 255 / α=1 | [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#f1daff` | 241, 218, 255 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#f1dcff` | 241, 220, 255 / α=1 | [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css) |
| `#f2f4ef` | 242, 244, 239 / α=1 | [app/globals.css](frontend/src/app/globals.css), [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [components/ui/ModeBadge.jsx](frontend/src/components/ui/ModeBadge.jsx), [features/admin/components/AdminHeader.jsx](frontend/src/features/admin/components/AdminHeader.jsx), [features/admin/components/AdminTabs.jsx](frontend/src/features/admin/components/AdminTabs.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/admin/components/NoDisponible.jsx](frontend/src/features/admin/components/NoDisponible.jsx), [features/admin/components/SubscriptionTab.jsx](frontend/src/features/admin/components/SubscriptionTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/dashboard/views/home.css](frontend/src/features/dashboard/views/home.css), [features/exercises/views/ExerciseGroupPage.jsx](frontend/src/features/exercises/views/ExerciseGroupPage.jsx), [features/exercises/views/ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/particular/views/ParticularDashboardPage.jsx](frontend/src/features/particular/views/ParticularDashboardPage.jsx), [features/payments/components/PaymentOptions.jsx](frontend/src/features/payments/components/PaymentOptions.jsx), [features/payments/components/SubscriptionCard.jsx](frontend/src/features/payments/components/SubscriptionCard.jsx), [features/payments/lib/estilos.js](frontend/src/features/payments/lib/estilos.js), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/payments/views/PaymentsPage.jsx](frontend/src/features/payments/views/PaymentsPage.jsx), [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx), [features/training/components/TrainingExercisePicker.jsx](frontend/src/features/training/components/TrainingExercisePicker.jsx) |
| `#f4a261` | 244, 162, 97 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#ff7979` | 255, 121, 121 / α=1 | [app/globals.css](frontend/src/app/globals.css), [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx), [features/auth/views/VerifyOtpPage.jsx](frontend/src/features/auth/views/VerifyOtpPage.jsx), [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx) |
| `#ff7f7f` | 255, 127, 127 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#ff8fa3` | 255, 143, 163 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#ff9898` | 255, 152, 152 / α=1 | [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ClientesSedeTab.jsx](frontend/src/features/admin/components/ClientesSedeTab.jsx), [features/admin/components/CreateAdminTab.jsx](frontend/src/features/admin/components/CreateAdminTab.jsx), [features/particular/components/DailyTrackerWidget.jsx](frontend/src/features/particular/components/DailyTrackerWidget.jsx), [features/payments/components/PaymentOptions.jsx](frontend/src/features/payments/components/PaymentOptions.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |
| `#ff9ecb` | 255, 158, 203 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#ffabab` | 255, 171, 171 / α=1 | [features/reviews/components/ReviewsReportTab.jsx](frontend/src/features/reviews/components/ReviewsReportTab.jsx), [features/routines/views/routines.css](frontend/src/features/routines/views/routines.css) |
| `#ffadad` | 255, 173, 173 / α=1 | [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `#ffb3ae` | 255, 179, 174 / α=1 | [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#ffb84d` | 255, 184, 77 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#ffcf70` | 255, 207, 112 / α=1 | [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/admin/components/NoDisponible.jsx](frontend/src/features/admin/components/NoDisponible.jsx), [features/admin/components/SubscriptionTab.jsx](frontend/src/features/admin/components/SubscriptionTab.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/reviews/components/ColaModeracion.jsx](frontend/src/features/reviews/components/ColaModeracion.jsx), [features/reviews/components/MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx), [features/reviews/components/RespuestaOficial.jsx](frontend/src/features/reviews/components/RespuestaOficial.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx) |
| `#ffd166` | 255, 209, 102 / α=1 | [features/exercises/lib/muscleGroups.js](frontend/src/features/exercises/lib/muscleGroups.js) |
| `#ffdfdb` | 255, 223, 219 / α=1 | [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `#ffe0a0` | 255, 224, 160 / α=1 | [features/training/views/history.css](frontend/src/features/training/views/history.css) |
| `rgb(0 0 0 / .68)` | rgb(0 0 0 / .68) | [features/progress/progress.css](frontend/src/features/progress/progress.css) |
| `rgb(0 0 0 / 75%)` | rgb(0 0 0 / 75%) | [features/training/views/history.css](frontend/src/features/training/views/history.css), [features/training/views/training.css](frontend/src/features/training/views/training.css) |
| `rgba(0,0,0,0.42)` | rgba(0,0,0,0.42) | [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `rgba(120,42,42,.18)` | rgba(120,42,42,.18) | [features/payments/components/PaymentOptions.jsx](frontend/src/features/payments/components/PaymentOptions.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |
| `rgba(120,86,20,.15)` | rgba(120,86,20,.15) | [features/admin/components/NoDisponible.jsx](frontend/src/features/admin/components/NoDisponible.jsx) |
| `rgba(120,86,20,.2)` | rgba(120,86,20,.2) | [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/admin/components/SubscriptionTab.jsx](frontend/src/features/admin/components/SubscriptionTab.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx) |
| `rgba(181,108,255,.12)` | rgba(181,108,255,.12) | [components/ui/ModeBadge.jsx](frontend/src/components/ui/ModeBadge.jsx) |
| `rgba(181,108,255,.18)` | rgba(181,108,255,.18) | [components/ui/AuthInput.jsx](frontend/src/components/ui/AuthInput.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `rgba(181,108,255,.45)` | rgba(181,108,255,.45) | [components/ui/ModeBadge.jsx](frontend/src/components/ui/ModeBadge.jsx) |
| `rgba(181,108,255,0.14)` | rgba(181,108,255,0.14) | [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `rgba(181,108,255,0.15)` | rgba(181,108,255,0.15) | [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `rgba(181,108,255,0.32)` | rgba(181,108,255,0.32) | [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `rgba(255,121,121,.4)` | rgba(255,121,121,.4) | [features/training/components/SetRow.jsx](frontend/src/features/training/components/SetRow.jsx) |
| `rgba(255,121,121,.42)` | rgba(255,121,121,.42) | [features/payments/components/PaymentOptions.jsx](frontend/src/features/payments/components/PaymentOptions.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |
| `rgba(255,121,121,0.32)` | rgba(255,121,121,0.32) | [features/admin/components/BuscarCuenta.jsx](frontend/src/features/admin/components/BuscarCuenta.jsx), [features/admin/components/ConfigTab.jsx](frontend/src/features/admin/components/ConfigTab.jsx), [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `rgba(255,196,87,.35)` | rgba(255,196,87,.35) | [features/admin/components/ClientesSedeTab.jsx](frontend/src/features/admin/components/ClientesSedeTab.jsx), [features/admin/components/NoDisponible.jsx](frontend/src/features/admin/components/NoDisponible.jsx) |
| `rgba(255,196,87,.45)` | rgba(255,196,87,.45) | [features/admin/components/ImagesTab.jsx](frontend/src/features/admin/components/ImagesTab.jsx), [features/admin/components/SubscriptionTab.jsx](frontend/src/features/admin/components/SubscriptionTab.jsx), [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx), [features/reviews/views/ReviewsPage.jsx](frontend/src/features/reviews/views/ReviewsPage.jsx) |
| `rgba(28,30,27,0.95)` | rgba(28,30,27,0.95) | [features/auth/views/ForgotPasswordPage.jsx](frontend/src/features/auth/views/ForgotPasswordPage.jsx), [features/auth/views/LoginPage.jsx](frontend/src/features/auth/views/LoginPage.jsx), [features/auth/views/RegisterPage.jsx](frontend/src/features/auth/views/RegisterPage.jsx), [features/auth/views/ResetPasswordPage.jsx](frontend/src/features/auth/views/ResetPasswordPage.jsx) |
| `rgba(38,112,69,.18)` | rgba(38,112,69,.18) | [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |
| `rgba(91, 212, 143, .7)` | rgba(91, 212, 143, .7) | [app/globals.css](frontend/src/app/globals.css) |
| `rgba(91, 212, 143, 0)` | rgba(91, 212, 143, 0) | [app/globals.css](frontend/src/app/globals.css) |
| `rgba(91,212,143,.45)` | rgba(91,212,143,.45) | [features/payments/views/PaymentResultPage.jsx](frontend/src/features/payments/views/PaymentResultPage.jsx) |

</details>

### 10.2 Dimensiones y color declarados en JSX y JavaScript

El inventario recoge literales; los estilos calculados deben interpretarse desde la expresión fuente.

<details>
<summary>app/(auth)/verify-otp/page.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [15](frontend/src/app/%28auth%29/verify-otp/page.jsx#L15) | `#171817`, `#a9afa7` |

</details>

<details>
<summary>app/page.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [18](frontend/src/app/page.jsx#L18) | `width: 1080`, `height: 1050` |

</details>

<details>
<summary>components/ui/AuthInput.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [5](frontend/src/components/ui/AuthInput.jsx#L5) | `#c0c7bd`, `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `rgba(181,108,255,.18)` |
| [7](frontend/src/components/ui/AuthInput.jsx#L7) | `#a9afa7` |
| [21](frontend/src/components/ui/AuthInput.jsx#L21) | `#ff7979` |

</details>

<details>
<summary>components/ui/ModeBadge.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [7](frontend/src/components/ui/ModeBadge.jsx#L7) | `rgba(181,108,255,.45)`, `rgba(181,108,255,.12)`, `#d7adff` |
| [8](frontend/src/components/ui/ModeBadge.jsx#L8) | `#41433f`, `#212320`, `#f2f4ef` |

</details>

<details>
<summary>components/ui/Skeleton.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [7](frontend/src/components/ui/Skeleton.jsx#L7) | `#171817` |
| [9](frontend/src/components/ui/Skeleton.jsx#L9) | `#30332f` |
| [31](frontend/src/components/ui/Skeleton.jsx#L31) | `#171817` |
| [39](frontend/src/components/ui/Skeleton.jsx#L39) | `#41433f`, `#212320` |
| [52](frontend/src/components/ui/Skeleton.jsx#L52) | `#171817` |
| [60](frontend/src/components/ui/Skeleton.jsx#L60) | `#41433f`, `#212320` |
| [73](frontend/src/components/ui/Skeleton.jsx#L73) | `#171817` |
| [81](frontend/src/components/ui/Skeleton.jsx#L81) | `#41433f`, `#212320` |

</details>

<details>
<summary>features/admin/components/AdminHeader.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [3](frontend/src/features/admin/components/AdminHeader.jsx#L3) | `#d7adff` |
| [7](frontend/src/features/admin/components/AdminHeader.jsx#L7) | `#242424`, `#30332f` |
| [9](frontend/src/features/admin/components/AdminHeader.jsx#L9) | `#f2f4ef` |
| [12](frontend/src/features/admin/components/AdminHeader.jsx#L12) | `#d7adff` |
| [15](frontend/src/features/admin/components/AdminHeader.jsx#L15) | `#a9afa7` |
| [18](frontend/src/features/admin/components/AdminHeader.jsx#L18) | `#41433f`, `#212320`, `#f2f4ef`, `#a9afa7` |

</details>

<details>
<summary>features/admin/components/AdminTabs.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [9](frontend/src/features/admin/components/AdminTabs.jsx#L9) | `#30332f` |
| [18](frontend/src/features/admin/components/AdminTabs.jsx#L18) | `#d7adff` |
| [20](frontend/src/features/admin/components/AdminTabs.jsx#L20) | `#b56cff`, `#321d47`, `#d7adff` |
| [21](frontend/src/features/admin/components/AdminTabs.jsx#L21) | `#41463f`, `#151714`, `#a9afa7`, `#f2f4ef` |

</details>

<details>
<summary>features/admin/components/BuscarCuenta.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [14](frontend/src/features/admin/components/BuscarCuenta.jsx#L14) | `#41463f`, `#151714`, `#f2f4ef`, `#b56cff` |
| [16](frontend/src/features/admin/components/BuscarCuenta.jsx#L16) | `#b56cff`, `#10110f`, `#d7adff` |
| [18](frontend/src/features/admin/components/BuscarCuenta.jsx#L18) | `#41433f`, `#a9afa7`, `#f2f4ef` |
| [20](frontend/src/features/admin/components/BuscarCuenta.jsx#L20) | `rgba(255,121,121,0.32)`, `#351b1b`, `#ff7979` |
| [22](frontend/src/features/admin/components/BuscarCuenta.jsx#L22) | `rgba(181,108,255,0.32)`, `#321d47`, `#d7adff` |
| [48](frontend/src/features/admin/components/BuscarCuenta.jsx#L48) | `#c0c7bd` |
| [66](frontend/src/features/admin/components/BuscarCuenta.jsx#L66) | `#ff7979` |
| [74](frontend/src/features/admin/components/BuscarCuenta.jsx#L74) | `#41433f`, `#151714` |
| [75](frontend/src/features/admin/components/BuscarCuenta.jsx#L75) | `#a9afa7` |
| [77](frontend/src/features/admin/components/BuscarCuenta.jsx#L77) | `#a9afa7` |
| [79](frontend/src/features/admin/components/BuscarCuenta.jsx#L79) | `#a9afa7` |
| [81](frontend/src/features/admin/components/BuscarCuenta.jsx#L81) | `#a9afa7` |
| [82](frontend/src/features/admin/components/BuscarCuenta.jsx#L82) | `#ff9898` |
| [85](frontend/src/features/admin/components/BuscarCuenta.jsx#L85) | `#a9afa7` |
| [89](frontend/src/features/admin/components/BuscarCuenta.jsx#L89) | `#a9afa7` |
| [95](frontend/src/features/admin/components/BuscarCuenta.jsx#L95) | `#a9afa7` |
| [101](frontend/src/features/admin/components/BuscarCuenta.jsx#L101) | `#ffcf70` |
| [102](frontend/src/features/admin/components/BuscarCuenta.jsx#L102) | `#ffcf70` |

</details>

<details>
<summary>features/admin/components/ClientesSedeTab.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [104](frontend/src/features/admin/components/ClientesSedeTab.jsx#L104) | `#a9afa7` |
| [109](frontend/src/features/admin/components/ClientesSedeTab.jsx#L109) | `#212320`, `#41433f` |
| [113](frontend/src/features/admin/components/ClientesSedeTab.jsx#L113) | `#a9afa7` |
| [118](frontend/src/features/admin/components/ClientesSedeTab.jsx#L118) | `#a9afa7` |
| [120](frontend/src/features/admin/components/ClientesSedeTab.jsx#L120) | `#a9afa7` |
| [124](frontend/src/features/admin/components/ClientesSedeTab.jsx#L124) | `#41433f`, `#151714` |
| [127](frontend/src/features/admin/components/ClientesSedeTab.jsx#L127) | `#a9afa7` |
| [139](frontend/src/features/admin/components/ClientesSedeTab.jsx#L139) | `#212320`, `#41433f` |
| [141](frontend/src/features/admin/components/ClientesSedeTab.jsx#L141) | `#a9afa7` |
| [154](frontend/src/features/admin/components/ClientesSedeTab.jsx#L154) | `#ff9898` |
| [170](frontend/src/features/admin/components/ClientesSedeTab.jsx#L170) | `#212320`, `rgba(255,196,87,.35)` |
| [172](frontend/src/features/admin/components/ClientesSedeTab.jsx#L172) | `#a9afa7` |
| [177](frontend/src/features/admin/components/ClientesSedeTab.jsx#L177) | `#a9afa7` |
| [181](frontend/src/features/admin/components/ClientesSedeTab.jsx#L181) | `#41433f`, `#151714` |
| [184](frontend/src/features/admin/components/ClientesSedeTab.jsx#L184) | `#a9afa7` |

</details>

<details>
<summary>features/admin/components/CommunicationTab.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [13](frontend/src/features/admin/components/CommunicationTab.jsx#L13) | `#212320`, `#41433f` |
| [18](frontend/src/features/admin/components/CommunicationTab.jsx#L18) | `#a9afa7` |

</details>

<details>
<summary>features/admin/components/ConfigTab.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [10](frontend/src/features/admin/components/ConfigTab.jsx#L10) | `#212320`, `#41433f` |
| [15](frontend/src/features/admin/components/ConfigTab.jsx#L15) | `#a9afa7` |
| [20](frontend/src/features/admin/components/ConfigTab.jsx#L20) | `#a9afa7` |
| [22](frontend/src/features/admin/components/ConfigTab.jsx#L22) | `rgba(255,121,121,0.32)`, `#351b1b`, `#ff7979` |
| [26](frontend/src/features/admin/components/ConfigTab.jsx#L26) | `#a9afa7` |
| [29](frontend/src/features/admin/components/ConfigTab.jsx#L29) | `#41433f`, `#151714` |
| [30](frontend/src/features/admin/components/ConfigTab.jsx#L30) | `#a9afa7` |
| [31](frontend/src/features/admin/components/ConfigTab.jsx#L31) | `#f2f4ef` |
| [33](frontend/src/features/admin/components/ConfigTab.jsx#L33) | `#41433f`, `#151714` |
| [34](frontend/src/features/admin/components/ConfigTab.jsx#L34) | `#a9afa7` |
| [35](frontend/src/features/admin/components/ConfigTab.jsx#L35) | `#f2f4ef` |

</details>

<details>
<summary>features/admin/components/CreateAdminTab.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [64](frontend/src/features/admin/components/CreateAdminTab.jsx#L64) | `#212320`, `#41433f` |
| [66](frontend/src/features/admin/components/CreateAdminTab.jsx#L66) | `#a9afa7` |
| [81](frontend/src/features/admin/components/CreateAdminTab.jsx#L81) | `#ff9898` |
| [85](frontend/src/features/admin/components/CreateAdminTab.jsx#L85) | `#c0c7bd` |

</details>

<details>
<summary>features/admin/components/ImagesTab.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [8](frontend/src/features/admin/components/ImagesTab.jsx#L8) | `#d7adff` |
| [9](frontend/src/features/admin/components/ImagesTab.jsx#L9) | `#151714`, `#41463f`, `#f2f4ef`, `#b56cff` |
| [10](frontend/src/features/admin/components/ImagesTab.jsx#L10) | `#c0c7bd` |
| [11](frontend/src/features/admin/components/ImagesTab.jsx#L11) | `#b56cff`, `#10110f`, `#d7adff` |
| [12](frontend/src/features/admin/components/ImagesTab.jsx#L12) | `rgba(255,121,121,0.32)`, `#351b1b`, `#ff7979` |
| [13](frontend/src/features/admin/components/ImagesTab.jsx#L13) | `rgba(181,108,255,0.32)`, `#321d47`, `#d7adff` |
| [20](frontend/src/features/admin/components/ImagesTab.jsx#L20) | `#41433f`, `#151714` |
| [96](frontend/src/features/admin/components/ImagesTab.jsx#L96) | `#212320`, `#41433f` |
| [98](frontend/src/features/admin/components/ImagesTab.jsx#L98) | `#a9afa7` |
| [104](frontend/src/features/admin/components/ImagesTab.jsx#L104) | `#a9afa7` |
| [122](frontend/src/features/admin/components/ImagesTab.jsx#L122) | `#a9afa7` |
| [143](frontend/src/features/admin/components/ImagesTab.jsx#L143) | `#a9afa7` |
| [164](frontend/src/features/admin/components/ImagesTab.jsx#L164) | `#a9afa7` |
| [167](frontend/src/features/admin/components/ImagesTab.jsx#L167) | `#ffcf70` |
| [168](frontend/src/features/admin/components/ImagesTab.jsx#L168) | `#d7adff` |
| [213](frontend/src/features/admin/components/ImagesTab.jsx#L213) | `#6f756b` |
| [216](frontend/src/features/admin/components/ImagesTab.jsx#L216) | `#ff7979` |
| [222](frontend/src/features/admin/components/ImagesTab.jsx#L222) | `#41433f`, `#151714` |
| [224](frontend/src/features/admin/components/ImagesTab.jsx#L224) | `#a9afa7` |
| [225](frontend/src/features/admin/components/ImagesTab.jsx#L225) | `#f2f4ef` |
| [230](frontend/src/features/admin/components/ImagesTab.jsx#L230) | `#a9afa7` |
| [233](frontend/src/features/admin/components/ImagesTab.jsx#L233) | `#a9afa7` |
| [237](frontend/src/features/admin/components/ImagesTab.jsx#L237) | `#a9afa7` |
| [244](frontend/src/features/admin/components/ImagesTab.jsx#L244) | `#d7adff` |
| [250](frontend/src/features/admin/components/ImagesTab.jsx#L250) | `rgba(255,196,87,.45)`, `rgba(120,86,20,.2)`, `#ffcf70` |
| [257](frontend/src/features/admin/components/ImagesTab.jsx#L257) | `#41433f`, `#a9afa7` |
| [266](frontend/src/features/admin/components/ImagesTab.jsx#L266) | `#a9afa7` |

</details>

<details>
<summary>features/admin/components/NoDisponible.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [9](frontend/src/features/admin/components/NoDisponible.jsx#L9) | `rgba(255,196,87,.35)`, `rgba(120,86,20,.15)`, `#e8dcc4` |
| [11](frontend/src/features/admin/components/NoDisponible.jsx#L11) | `#ffcf70` |
| [14](frontend/src/features/admin/components/NoDisponible.jsx#L14) | `#f2f4ef` |

</details>

<details>
<summary>features/admin/components/SubscriptionTab.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [14](frontend/src/features/admin/components/SubscriptionTab.jsx#L14) | `#f2f4ef` |
| [17](frontend/src/features/admin/components/SubscriptionTab.jsx#L17) | `#a9afa7` |
| [22](frontend/src/features/admin/components/SubscriptionTab.jsx#L22) | `rgba(255,196,87,.45)`, `rgba(120,86,20,.2)`, `#ffcf70` |

</details>

<details>
<summary>features/auth/views/AuthCallbackPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [16](frontend/src/features/auth/views/AuthCallbackPage.jsx#L16) | `#171817` |
| [17](frontend/src/features/auth/views/AuthCallbackPage.jsx#L17) | `#a9afa7` |

</details>

<details>
<summary>features/auth/views/ForgotPasswordPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [38](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L38) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310` |
| [39](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L39) | `#383c35`, `rgba(28,30,27,0.95)`, `rgba(0,0,0,0.42)` |
| [41](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L41) | `#a9afa7` |
| [45](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L45) | `rgba(255,121,121,0.32)`, `#351b1b`, `#ff7979` |
| [48](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L48) | `rgba(181,108,255,0.32)`, `#251833`, `#d7adff` |
| [55](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L55) | `#c0c7bd`, `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `rgba(181,108,255,.18)` |
| [67](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L67) | `#b56cff`, `#10110f`, `rgba(181,108,255,0.15)`, `#d7adff` |
| [73](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L73) | `#a9afa7` |
| [83](frontend/src/features/auth/views/ForgotPasswordPage.jsx#L83) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310`, `#a9afa7` |

</details>

<details>
<summary>features/auth/views/LoginPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [57](frontend/src/features/auth/views/LoginPage.jsx#L57) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310` |
| [59](frontend/src/features/auth/views/LoginPage.jsx#L59) | `#383c35`, `rgba(28,30,27,0.95)`, `rgba(0,0,0,0.42)` |
| [61](frontend/src/features/auth/views/LoginPage.jsx#L61) | `#a9afa7` |
| [64](frontend/src/features/auth/views/LoginPage.jsx#L64) | `rgba(255,121,121,0.32)`, `#351b1b`, `#ff7979` |
| [68](frontend/src/features/auth/views/LoginPage.jsx#L68) | `#c0c7bd`, `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `rgba(181,108,255,.18)` |
| [73](frontend/src/features/auth/views/LoginPage.jsx#L73) | `#c0c7bd`, `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `rgba(181,108,255,.18)` |
| [77](frontend/src/features/auth/views/LoginPage.jsx#L77) | `#a9afa7`, `#b56cff` |
| [81](frontend/src/features/auth/views/LoginPage.jsx#L81) | `#b56cff` |
| [84](frontend/src/features/auth/views/LoginPage.jsx#L84) | `#b56cff`, `#10110f`, `rgba(181,108,255,0.15)`, `#d7adff` |
| [89](frontend/src/features/auth/views/LoginPage.jsx#L89) | `#a9afa7`, `#30332f` |
| [91](frontend/src/features/auth/views/LoginPage.jsx#L91) | `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `#321d47` |
| [93](frontend/src/features/auth/views/LoginPage.jsx#L93) | `#a9afa7` |
| [101](frontend/src/features/auth/views/LoginPage.jsx#L101) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310`, `#a9afa7` |

</details>

<details>
<summary>features/auth/views/RegisterPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [20](frontend/src/features/auth/views/RegisterPage.jsx#L20) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310` |
| [22](frontend/src/features/auth/views/RegisterPage.jsx#L22) | `#383c35`, `rgba(28,30,27,0.95)`, `rgba(0,0,0,0.42)` |
| [24](frontend/src/features/auth/views/RegisterPage.jsx#L24) | `#a9afa7` |
| [26](frontend/src/features/auth/views/RegisterPage.jsx#L26) | `rgba(255,121,121,0.32)`, `#351b1b`, `#ff7979` |
| [37](frontend/src/features/auth/views/RegisterPage.jsx#L37) | `#b56cff`, `#10110f`, `rgba(181,108,255,0.15)`, `#d7adff` |
| [42](frontend/src/features/auth/views/RegisterPage.jsx#L42) | `#a9afa7`, `#30332f` |
| [44](frontend/src/features/auth/views/RegisterPage.jsx#L44) | `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `#321d47` |
| [48](frontend/src/features/auth/views/RegisterPage.jsx#L48) | `#a9afa7` |
| [58](frontend/src/features/auth/views/RegisterPage.jsx#L58) | `#171817`, `#a9afa7` |

</details>

<details>
<summary>features/auth/views/ResetPasswordPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [56](frontend/src/features/auth/views/ResetPasswordPage.jsx#L56) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310` |
| [57](frontend/src/features/auth/views/ResetPasswordPage.jsx#L57) | `#383c35`, `rgba(28,30,27,0.95)`, `rgba(0,0,0,0.42)` |
| [59](frontend/src/features/auth/views/ResetPasswordPage.jsx#L59) | `#a9afa7` |
| [64](frontend/src/features/auth/views/ResetPasswordPage.jsx#L64) | `#b56cff`, `#10110f`, `rgba(181,108,255,0.15)`, `#d7adff` |
| [80](frontend/src/features/auth/views/ResetPasswordPage.jsx#L80) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310` |
| [81](frontend/src/features/auth/views/ResetPasswordPage.jsx#L81) | `#383c35`, `rgba(28,30,27,0.95)`, `rgba(0,0,0,0.42)` |
| [83](frontend/src/features/auth/views/ResetPasswordPage.jsx#L83) | `#a9afa7` |
| [88](frontend/src/features/auth/views/ResetPasswordPage.jsx#L88) | `rgba(255,121,121,0.32)`, `#351b1b`, `#ff7979` |
| [94](frontend/src/features/auth/views/ResetPasswordPage.jsx#L94) | `rgba(181,108,255,0.32)`, `#251833`, `#d7adff` |
| [100](frontend/src/features/auth/views/ResetPasswordPage.jsx#L100) | `#c0c7bd`, `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `rgba(181,108,255,.18)` |
| [102](frontend/src/features/auth/views/ResetPasswordPage.jsx#L102) | `#a9afa7` |
| [116](frontend/src/features/auth/views/ResetPasswordPage.jsx#L116) | `#c0c7bd`, `#41463f`, `#151714`, `#f2f4ef`, `#b56cff`, `rgba(181,108,255,.18)` |
| [132](frontend/src/features/auth/views/ResetPasswordPage.jsx#L132) | `#b56cff`, `#10110f`, `rgba(181,108,255,0.15)`, `#d7adff` |
| [150](frontend/src/features/auth/views/ResetPasswordPage.jsx#L150) | `rgba(181,108,255,0.14)`, `#10110f`, `#111310` |
| [151](frontend/src/features/auth/views/ResetPasswordPage.jsx#L151) | `#a9afa7` |

</details>

<details>
<summary>features/auth/views/VerifyOtpPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [31](frontend/src/features/auth/views/VerifyOtpPage.jsx#L31) | `#171817` |
| [32](frontend/src/features/auth/views/VerifyOtpPage.jsx#L32) | `#212320`, `#41433f` |
| [33](frontend/src/features/auth/views/VerifyOtpPage.jsx#L33) | `#f2f4ef` |
| [34](frontend/src/features/auth/views/VerifyOtpPage.jsx#L34) | `#a9afa7` |
| [50](frontend/src/features/auth/views/VerifyOtpPage.jsx#L50) | `#151714`, `#41463f`, `#f2f4ef` |
| [52](frontend/src/features/auth/views/VerifyOtpPage.jsx#L52) | `#ff7979` |
| [53](frontend/src/features/auth/views/VerifyOtpPage.jsx#L53) | `#b56cff`, `#10110f` |

</details>

<details>
<summary>features/exercises/components/BodyMuscleDiagram.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [6](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L6) | `#33362f` |
| [7](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L7) | `#20221d` |
| [8](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L8) | `#2a2d27` |
| [11](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L11) | `opacity: 0.95` |
| [12](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L12) | `opacity: 0.4` |
| [13](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L13) | `opacity: 1` |
| [105](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L105) | `#7fd6c2` |
| [121](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L121) | `#a9afa7` |
| [128](frontend/src/features/exercises/components/BodyMuscleDiagram.jsx#L128) | `#a9afa7` |

</details>

<details>
<summary>features/exercises/lib/muscleGroups.js</summary>

| Ancla | Literales |
| --- | --- |
| [9](frontend/src/features/exercises/lib/muscleGroups.js#L9) | `#b56cff` |
| [26](frontend/src/features/exercises/lib/muscleGroups.js#L26) | `#5ba8ff` |
| [43](frontend/src/features/exercises/lib/muscleGroups.js#L43) | `#ffb84d` |
| [60](frontend/src/features/exercises/lib/muscleGroups.js#L60) | `#ff7f7f` |
| [77](frontend/src/features/exercises/lib/muscleGroups.js#L77) | `#ff9ecb` |
| [94](frontend/src/features/exercises/lib/muscleGroups.js#L94) | `#7fd6c2` |
| [111](frontend/src/features/exercises/lib/muscleGroups.js#L111) | `#6fcf97` |
| [128](frontend/src/features/exercises/lib/muscleGroups.js#L128) | `#8fd14f` |
| [145](frontend/src/features/exercises/lib/muscleGroups.js#L145) | `#ff8fa3` |
| [162](frontend/src/features/exercises/lib/muscleGroups.js#L162) | `#5ee7d8` |
| [179](frontend/src/features/exercises/lib/muscleGroups.js#L179) | `#ffd166` |
| [196](frontend/src/features/exercises/lib/muscleGroups.js#L196) | `#c792ea` |
| [213](frontend/src/features/exercises/lib/muscleGroups.js#L213) | `#f4a261` |

</details>

<details>
<summary>features/exercises/views/ExerciseGroupPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [99](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L99) | `#b56cff` |
| [109](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L109) | `#b56cff` |
| [224](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L224) | `#171817` |
| [225](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L225) | `#41433f`, `#212320` |
| [226](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L226) | `#f2f4ef` |
| [229](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L229) | `#a9afa7` |
| [233](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L233) | `#b56cff`, `#10110f` |
| [239](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L239) | `#41433f`, `#a9afa7`, `#f2f4ef` |
| [255](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L255) | `#171817` |
| [259](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L259) | `#a9afa7`, `#b56cff` |
| [264](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L264) | `#b56cff` |
| [267](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L267) | `#f2f4ef` |
| [270](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L270) | `#a9afa7` |
| [282](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L282) | `#41433f`, `#212320` |
| [283](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L283) | `#f2f4ef` |
| [288](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L288) | `#a9afa7` |
| [300](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L300) | `#41433f`, `#212320`, `#f2f4ef`, `#292b28` |
| [310](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L310) | `#41433f` |
| [312](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L312) | `#a9afa7` |
| [319](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L319) | `#a9afa7` |
| [320](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L320) | `#c8cbc5` |
| [337](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L337) | `#f2f4ef` |
| [343](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L343) | `#41433f`, `#1c1e1b` |
| [347](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L347) | `#41433f`, `#262822`, `#f2f4ef`, `#b56cff` |
| [361](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L361) | `#b56cff`, `#10110f` |
| [362](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L362) | `#262822`, `#a9afa7`, `#f2f4ef` |
| [372](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L372) | `#b56cff`, `#10110f` |
| [373](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L373) | `#262822`, `#a9afa7`, `#f2f4ef` |
| [388](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L388) | `#41433f`, `#151714` |
| [391](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L391) | `#41433f`, `#151714`, `#a9afa7` |
| [411](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L411) | `#f2f4ef` |
| [413](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L413) | `#151714` |
| [415](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L415) | `#a9afa7` |
| [418](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L418) | `#f2f4ef` |
| [421](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L421) | `#a9afa7` |
| [424](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L424) | `#f2f4ef` |
| [429](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L429) | `#a9afa7` |
| [432](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L432) | `#f2f4ef` |
| [438](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L438) | `#a9afa7` |
| [441](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L441) | `#f2f4ef` |
| [447](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L447) | `#a9afa7` |
| [450](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L450) | `#f2f4ef` |
| [453](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L453) | `#a9afa7` |
| [456](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L456) | `#f2f4ef` |
| [460](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L460) | `#c7ccc2` |
| [463](frontend/src/features/exercises/views/ExerciseGroupPage.jsx#L463) | `#b56cff`, `#321d47`, `#ddd7f5` |

</details>

<details>
<summary>features/exercises/views/ExercisesPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [23](frontend/src/features/exercises/views/ExercisesPage.jsx#L23) | `#171817` |
| [26](frontend/src/features/exercises/views/ExercisesPage.jsx#L26) | `#b56cff` |
| [29](frontend/src/features/exercises/views/ExercisesPage.jsx#L29) | `#f2f4ef` |
| [32](frontend/src/features/exercises/views/ExercisesPage.jsx#L32) | `#a9afa7` |
| [43](frontend/src/features/exercises/views/ExercisesPage.jsx#L43) | `#41433f`, `#212320`, `#f2f4ef`, `#b56cff`, `#292b28`, `#a9afa7` |

</details>

<details>
<summary>features/landing/intro.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [34](frontend/src/features/landing/intro.jsx#L34) | `width: 767` |
| [35](frontend/src/features/landing/intro.jsx#L35) | `width: 48` |

</details>

<details>
<summary>features/landing/product.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [36](frontend/src/features/landing/product.jsx#L36) | `width: 76`, `width: 40` |

</details>

<details>
<summary>features/nutrition/components/History.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [64](frontend/src/features/nutrition/components/History.jsx#L64) | `#b56cff` |

</details>

<details>
<summary>features/nutrition/components/ProgressNutrition.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [11](frontend/src/features/nutrition/components/ProgressNutrition.jsx#L11) | `#30332f`, `#1c1e1b` |
| [13](frontend/src/features/nutrition/components/ProgressNutrition.jsx#L13) | `#a9afa7` |
| [14](frontend/src/features/nutrition/components/ProgressNutrition.jsx#L14) | `#d7adff` |

</details>

<details>
<summary>features/particular/components/DailyTrackerWidget.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [7](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L7) | `#d7adff` |
| [43](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L43) | `#41433f`, `#212320`, `#f2f4ef` |
| [47](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L47) | `#b56cff` |
| [51](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L51) | `#30332f` |
| [52](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L52) | `#b56cff` |
| [55](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L55) | `#f2f4ef` |
| [58](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L58) | `#a9afa7` |
| [66](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L66) | `#171817`, `#30332f` |
| [68](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L68) | `#a9afa7` |
| [75](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L75) | `#c8cbc5` |
| [90](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L90) | `#212320`, `#41433f`, `#6f756b`, `#b56cff` |
| [92](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L92) | `#6f756b` |
| [100](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L100) | `#b56cff`, `#a24eed` |
| [107](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L107) | `#a9afa7` |
| [112](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L112) | `#75dfa2`, `#ff9898` |
| [119](frontend/src/features/particular/components/DailyTrackerWidget.jsx#L119) | `#f2f4ef` |

</details>

<details>
<summary>features/particular/views/ParticularDashboardPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [6](frontend/src/features/particular/views/ParticularDashboardPage.jsx#L6) | `#171817`, `#f2f4ef` |

</details>

<details>
<summary>features/payments/components/PaymentOptions.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [168](frontend/src/features/payments/components/PaymentOptions.jsx#L168) | `rgba(255,121,121,.42)`, `rgba(120,42,42,.18)`, `#ff9898` |
| [174](frontend/src/features/payments/components/PaymentOptions.jsx#L174) | `#a9afa7` |
| [179](frontend/src/features/payments/components/PaymentOptions.jsx#L179) | `#a9afa7` |
| [201](frontend/src/features/payments/components/PaymentOptions.jsx#L201) | `#b56cff` |
| [214](frontend/src/features/payments/components/PaymentOptions.jsx#L214) | `#a9afa7` |
| [217](frontend/src/features/payments/components/PaymentOptions.jsx#L217) | `#a9afa7` |
| [223](frontend/src/features/payments/components/PaymentOptions.jsx#L223) | `#a9afa7` |
| [224](frontend/src/features/payments/components/PaymentOptions.jsx#L224) | `#c8cbc5` |
| [225](frontend/src/features/payments/components/PaymentOptions.jsx#L225) | `#a9afa7` |
| [226](frontend/src/features/payments/components/PaymentOptions.jsx#L226) | `#c8cbc5` |
| [230](frontend/src/features/payments/components/PaymentOptions.jsx#L230) | `#a9afa7` |
| [231](frontend/src/features/payments/components/PaymentOptions.jsx#L231) | `#c8cbc5` |
| [236](frontend/src/features/payments/components/PaymentOptions.jsx#L236) | `#a9afa7` |
| [274](frontend/src/features/payments/components/PaymentOptions.jsx#L274) | `#a9afa7` |
| [281](frontend/src/features/payments/components/PaymentOptions.jsx#L281) | `#a9afa7` |
| [298](frontend/src/features/payments/components/PaymentOptions.jsx#L298) | `#b56cff` |
| [307](frontend/src/features/payments/components/PaymentOptions.jsx#L307) | `#a9afa7` |
| [312](frontend/src/features/payments/components/PaymentOptions.jsx#L312) | `#c8cbc5` |
| [317](frontend/src/features/payments/components/PaymentOptions.jsx#L317) | `#a9afa7` |
| [343](frontend/src/features/payments/components/PaymentOptions.jsx#L343) | `#a9afa7`, `#f2f4ef` |

</details>

<details>
<summary>features/payments/components/SubscriptionCard.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [37](frontend/src/features/payments/components/SubscriptionCard.jsx#L37) | `#41433f`, `#212320` |
| [41](frontend/src/features/payments/components/SubscriptionCard.jsx#L41) | `#b56cff` |
| [44](frontend/src/features/payments/components/SubscriptionCard.jsx#L44) | `#f2f4ef` |
| [47](frontend/src/features/payments/components/SubscriptionCard.jsx#L47) | `#a9afa7` |
| [52](frontend/src/features/payments/components/SubscriptionCard.jsx#L52) | `#f2f4ef` |
| [61](frontend/src/features/payments/components/SubscriptionCard.jsx#L61) | `#a9afa7` |

</details>

<details>
<summary>features/payments/lib/estilos.js</summary>

| Ancla | Literales |
| --- | --- |
| [3](frontend/src/features/payments/lib/estilos.js#L3) | `#d7adff` |
| [6](frontend/src/features/payments/lib/estilos.js#L6) | `#41433f`, `#212320`, `#f2f4ef` |
| [8](frontend/src/features/payments/lib/estilos.js#L8) | `#b56cff`, `#a457f2` |
| [10](frontend/src/features/payments/lib/estilos.js#L10) | `#41433f`, `#a9afa7`, `#f2f4ef`, `#6f756b` |

</details>

<details>
<summary>features/payments/views/PaymentResultPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [71](frontend/src/features/payments/views/PaymentResultPage.jsx#L71) | `rgba(255,196,87,.45)`, `rgba(120,86,20,.2)`, `#ffcf70` |
| [72](frontend/src/features/payments/views/PaymentResultPage.jsx#L72) | `rgba(91,212,143,.45)`, `rgba(38,112,69,.18)`, `#75dfa2` |
| [73](frontend/src/features/payments/views/PaymentResultPage.jsx#L73) | `rgba(255,121,121,.42)`, `rgba(120,42,42,.18)`, `#ff9898` |
| [241](frontend/src/features/payments/views/PaymentResultPage.jsx#L241) | `#171817`, `#f2f4ef` |
| [242](frontend/src/features/payments/views/PaymentResultPage.jsx#L242) | `#41433f`, `#212320` |
| [243](frontend/src/features/payments/views/PaymentResultPage.jsx#L243) | `#b56cff` |
| [251](frontend/src/features/payments/views/PaymentResultPage.jsx#L251) | `#a9afa7` |
| [258](frontend/src/features/payments/views/PaymentResultPage.jsx#L258) | `#a9afa7` |
| [269](frontend/src/features/payments/views/PaymentResultPage.jsx#L269) | `#a9afa7` |
| [281](frontend/src/features/payments/views/PaymentResultPage.jsx#L281) | `#ff9898` |
| [295](frontend/src/features/payments/views/PaymentResultPage.jsx#L295) | `#a9afa7` |
| [302](frontend/src/features/payments/views/PaymentResultPage.jsx#L302) | `#a9afa7` |
| [307](frontend/src/features/payments/views/PaymentResultPage.jsx#L307) | `#a9afa7` |
| [311](frontend/src/features/payments/views/PaymentResultPage.jsx#L311) | `#a9afa7` |
| [312](frontend/src/features/payments/views/PaymentResultPage.jsx#L312) | `#c8cbc5` |
| [313](frontend/src/features/payments/views/PaymentResultPage.jsx#L313) | `#a9afa7` |
| [314](frontend/src/features/payments/views/PaymentResultPage.jsx#L314) | `#c8cbc5` |
| [318](frontend/src/features/payments/views/PaymentResultPage.jsx#L318) | `#a9afa7` |
| [321](frontend/src/features/payments/views/PaymentResultPage.jsx#L321) | `#a9afa7` |
| [328](frontend/src/features/payments/views/PaymentResultPage.jsx#L328) | `#ff9898` |
| [334](frontend/src/features/payments/views/PaymentResultPage.jsx#L334) | `#a9afa7` |
| [342](frontend/src/features/payments/views/PaymentResultPage.jsx#L342) | `#b56cff`, `#a457f2`, `#d7adff` |
| [348](frontend/src/features/payments/views/PaymentResultPage.jsx#L348) | `#d7adff` |
| [355](frontend/src/features/payments/views/PaymentResultPage.jsx#L355) | `#d7adff`, `#f2f4ef` |

</details>

<details>
<summary>features/payments/views/PaymentsPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [7](frontend/src/features/payments/views/PaymentsPage.jsx#L7) | `#171817`, `#f2f4ef` |
| [10](frontend/src/features/payments/views/PaymentsPage.jsx#L10) | `#b56cff` |
| [16](frontend/src/features/payments/views/PaymentsPage.jsx#L16) | `#a9afa7` |

</details>

<details>
<summary>features/progress/BodyProgress.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [61](frontend/src/features/progress/BodyProgress.jsx#L61) | `height: "Altura del perfil"` |

</details>

<details>
<summary>features/progress/ProgressPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [82](frontend/src/features/progress/ProgressPage.jsx#L82) | `height: "Altura del perfil actualizada."` |

</details>

<details>
<summary>features/reports/CentroReportes.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [23](frontend/src/features/reports/CentroReportes.jsx#L23) | `#41433f` |
| [27](frontend/src/features/reports/CentroReportes.jsx#L27) | `#41463f`, `#151714` |
| [42](frontend/src/features/reports/CentroReportes.jsx#L42) | `#171817` |

</details>

<details>
<summary>features/reports/ReportActions.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [6](frontend/src/features/reports/ReportActions.jsx#L6) | `#10110f` |
| [7](frontend/src/features/reports/ReportActions.jsx#L7) | `#41463f`, `#151714` |

</details>

<details>
<summary>features/reviews/components/ColaModeracion.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [7](frontend/src/features/reviews/components/ColaModeracion.jsx#L7) | `#41463f` |
| [83](frontend/src/features/reviews/components/ColaModeracion.jsx#L83) | `#41433f`, `#212320` |
| [86](frontend/src/features/reviews/components/ColaModeracion.jsx#L86) | `#ffcf70` |
| [106](frontend/src/features/reviews/components/ColaModeracion.jsx#L106) | `#171817` |
| [120](frontend/src/features/reviews/components/ColaModeracion.jsx#L120) | `#41433f`, `#212320` |
| [130](frontend/src/features/reviews/components/ColaModeracion.jsx#L130) | `#171817` |
| [141](frontend/src/features/reviews/components/ColaModeracion.jsx#L141) | `#41433f`, `#212320` |

</details>

<details>
<summary>features/reviews/components/DenunciarResena.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [45](frontend/src/features/reviews/components/DenunciarResena.jsx#L45) | `#41433f` |
| [48](frontend/src/features/reviews/components/DenunciarResena.jsx#L48) | `#171817` |
| [57](frontend/src/features/reviews/components/DenunciarResena.jsx#L57) | `#171817` |

</details>

<details>
<summary>features/reviews/components/MisResenas.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [6](frontend/src/features/reviews/components/MisResenas.jsx#L6) | `#41463f` |
| [85](frontend/src/features/reviews/components/MisResenas.jsx#L85) | `#41433f`, `#212320` |
| [87](frontend/src/features/reviews/components/MisResenas.jsx#L87) | `#ffcf70` |
| [90](frontend/src/features/reviews/components/MisResenas.jsx#L90) | `#a9afa7` |
| [120](frontend/src/features/reviews/components/MisResenas.jsx#L120) | `#d5ad55` |

</details>

<details>
<summary>features/reviews/components/RespuestaOficial.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [5](frontend/src/features/reviews/components/RespuestaOficial.jsx#L5) | `#41463f` |
| [23](frontend/src/features/reviews/components/RespuestaOficial.jsx#L23) | `#b56cff` |
| [26](frontend/src/features/reviews/components/RespuestaOficial.jsx#L26) | `#d7adff` |
| [32](frontend/src/features/reviews/components/RespuestaOficial.jsx#L32) | `#ffcf70` |
| [41](frontend/src/features/reviews/components/RespuestaOficial.jsx#L41) | `#41463f`, `#171817` |

</details>

<details>
<summary>features/reviews/components/ResumenResenas.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [7](frontend/src/features/reviews/components/ResumenResenas.jsx#L7) | `#41433f`, `#212320` |
| [9](frontend/src/features/reviews/components/ResumenResenas.jsx#L9) | `#d5ad55` |
| [17](frontend/src/features/reviews/components/ResumenResenas.jsx#L17) | `#d5ad55` |

</details>

<details>
<summary>features/reviews/components/ReviewsReportTab.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [31](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L31) | `#41433f`, `#212320` |
| [32](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L32) | `#f2f4ef` |
| [33](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L33) | `#d7adff` |
| [37](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L37) | `#f2f4ef` |
| [40](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L40) | `#41463f`, `#151714` |
| [46](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L46) | `#a9afa7` |
| [52](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L52) | `#f2f4ef` |
| [54](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L54) | `#41463f`, `#151714` |
| [57](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L57) | `#f2f4ef` |
| [59](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L59) | `#41463f`, `#151714` |
| [64](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L64) | `#ffabab` |
| [66](frontend/src/features/reviews/components/ReviewsReportTab.jsx#L66) | `#d7adff` |

</details>

<details>
<summary>features/reviews/components/VotoUtil.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [8](frontend/src/features/reviews/components/VotoUtil.jsx#L8) | `#41463f`, `#b56cff`, `#d7adff` |
| [14](frontend/src/features/reviews/components/VotoUtil.jsx#L14) | `#a9afa7` |

</details>

<details>
<summary>features/reviews/views/ReviewsPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [19](frontend/src/features/reviews/views/ReviewsPage.jsx#L19) | `#41463f`, `#171817` |
| [243](frontend/src/features/reviews/views/ReviewsPage.jsx#L243) | `#171817`, `#a9afa7` |
| [251](frontend/src/features/reviews/views/ReviewsPage.jsx#L251) | `#171817`, `#f2f4ef` |
| [258](frontend/src/features/reviews/views/ReviewsPage.jsx#L258) | `#171817`, `#f2f4ef` |
| [262](frontend/src/features/reviews/views/ReviewsPage.jsx#L262) | `#d5ad55` |
| [268](frontend/src/features/reviews/views/ReviewsPage.jsx#L268) | `#a9afa7` |
| [285](frontend/src/features/reviews/views/ReviewsPage.jsx#L285) | `rgba(255,196,87,.45)`, `rgba(120,86,20,.2)`, `#ffcf70` |
| [296](frontend/src/features/reviews/views/ReviewsPage.jsx#L296) | `#41463f`, `#171817` |
| [315](frontend/src/features/reviews/views/ReviewsPage.jsx#L315) | `#41433f`, `#212320` |
| [335](frontend/src/features/reviews/views/ReviewsPage.jsx#L335) | `#b56cff`, `#321d47`, `#d7adff` |
| [336](frontend/src/features/reviews/views/ReviewsPage.jsx#L336) | `#41463f`, `#f2f4ef` |
| [358](frontend/src/features/reviews/views/ReviewsPage.jsx#L358) | `#41433f`, `#171817`, `#d5ad55` |
| [361](frontend/src/features/reviews/views/ReviewsPage.jsx#L361) | `#a9afa7` |
| [368](frontend/src/features/reviews/views/ReviewsPage.jsx#L368) | `#d5ad55`, `#171817`, `#e8c879` |
| [388](frontend/src/features/reviews/views/ReviewsPage.jsx#L388) | `#d5ad55` |
| [444](frontend/src/features/reviews/views/ReviewsPage.jsx#L444) | `#41433f`, `#212320`, `#a9afa7` |
| [452](frontend/src/features/reviews/views/ReviewsPage.jsx#L452) | `#41433f`, `#212320` |
| [455](frontend/src/features/reviews/views/ReviewsPage.jsx#L455) | `#d5ad55` |
| [459](frontend/src/features/reviews/views/ReviewsPage.jsx#L459) | `#a9afa7` |
| [464](frontend/src/features/reviews/views/ReviewsPage.jsx#L464) | `#f2f4ef` |
| [475](frontend/src/features/reviews/views/ReviewsPage.jsx#L475) | `#a9afa7` |

</details>

<details>
<summary>features/training/components/ReportesPersonales.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [17](frontend/src/features/training/components/ReportesPersonales.jsx#L17) | `#41433f` |
| [28](frontend/src/features/training/components/ReportesPersonales.jsx#L28) | `#212320` |
| [34](frontend/src/features/training/components/ReportesPersonales.jsx#L34) | `#212320` |
| [35](frontend/src/features/training/components/ReportesPersonales.jsx#L35) | `#212320` |
| [38](frontend/src/features/training/components/ReportesPersonales.jsx#L38) | `#d7adff` |

</details>

<details>
<summary>features/training/components/SetRow.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [5](frontend/src/features/training/components/SetRow.jsx#L5) | `#30332f`, `#171817` |
| [6](frontend/src/features/training/components/SetRow.jsx#L6) | `#f2f4ef` |
| [7](frontend/src/features/training/components/SetRow.jsx#L7) | `#c0c7bd` |
| [9](frontend/src/features/training/components/SetRow.jsx#L9) | `#151714`, `#41463f`, `#f2f4ef`, `#b56cff` |
| [11](frontend/src/features/training/components/SetRow.jsx#L11) | `#c0c7bd` |
| [13](frontend/src/features/training/components/SetRow.jsx#L13) | `#151714`, `#41463f`, `#f2f4ef`, `#b56cff` |
| [15](frontend/src/features/training/components/SetRow.jsx#L15) | `rgba(255,121,121,.4)`, `#ff7979`, `#351b1b`, `#b56cff` |
| [18](frontend/src/features/training/components/SetRow.jsx#L18) | `#ff7979` |

</details>

<details>
<summary>features/training/components/TrainingExercisePicker.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [3](frontend/src/features/training/components/TrainingExercisePicker.jsx#L3) | `#41463f`, `#151714`, `#f2f4ef`, `#b56cff` |
| [26](frontend/src/features/training/components/TrainingExercisePicker.jsx#L26) | `#41463f`, `#171817` |
| [27](frontend/src/features/training/components/TrainingExercisePicker.jsx#L27) | `#f2f4ef` |
| [29](frontend/src/features/training/components/TrainingExercisePicker.jsx#L29) | `#c0c7bd` |
| [42](frontend/src/features/training/components/TrainingExercisePicker.jsx#L42) | `#c0c7bd` |
| [52](frontend/src/features/training/components/TrainingExercisePicker.jsx#L52) | `#c0c7bd` |
| [66](frontend/src/features/training/components/TrainingExercisePicker.jsx#L66) | `#41463f`, `#f2f4ef`, `#b56cff` |
| [70](frontend/src/features/training/components/TrainingExercisePicker.jsx#L70) | `#a9afa7` |

</details>

<details>
<summary>features/training/views/TrainingProgressPage.jsx</summary>

| Ancla | Literales |
| --- | --- |
| [39](frontend/src/features/training/views/TrainingProgressPage.jsx#L39) | `width: "100%"`, `height: 260` |
| [41](frontend/src/features/training/views/TrainingProgressPage.jsx#L41) | `#b8c6ba` |
| [42](frontend/src/features/training/views/TrainingProgressPage.jsx#L42) | `#161b17`, `#444641` |
| [43](frontend/src/features/training/views/TrainingProgressPage.jsx#L43) | `#a8ea87` |

</details>

## 11. Navegación

```mermaid
flowchart TD
    V[Visitante] --> L[Landing e IMC]
    L --> A[Login, registro o verificación]
    A --> F[Recuperación y reset]
    A --> O[OAuth callback]
    A --> H[Dashboard]
    O --> H
    H --> P[Cliente o particular]
    H --> D[Admin o superadmin]
    P --> E[Ejercicios y rutinas]
    E --> T[Entrenamiento activo]
    T --> I[Historial y progreso]
    P --> N[Nutrición, reseñas y reportes]
    P -->|Particular| W[Suscripción personal]
    D --> S[Clientes de sede e imágenes]
    D --> R[Reseñas, moderación y reportes]
    D -->|Admin| W2[Suscripción de sede]
    D -->|Superadmin| G[Asignar administrador y consolidar]
    W --> C[Checkout y resultado]
    W2 --> C
    P --> X[Cerrar sesión]
    D --> X
    X --> A
```

El usuario anónimo entra por landing, inicio de sesión o registro. Con sesión, el dashboard selecciona la experiencia y la navegación oculta opciones según rol. El cliente conserva las pantallas de entrenamiento y las reseñas ligadas al ecosistema de sedes; el particular agrega su flujo de suscripción. La administración opera desde pestañas y módulos externos a ellas. Un enlace directo sigue sujeto a la sesión y a las validaciones del backend. En fallos recuperables, la UI ofrece reintento o conserva el contexto según el módulo. Al cerrar sesión se limpian cookies y se vuelve al acceso.

## 12. Reglas, requisitos y trazabilidad

Las tablas y fichas de esta sección constituyen una reconstrucción documental. Cada fila expresa una operación observable. La prioridad es sugerida (alta para integridad/recorridos principales, media para complementos). El estado se basa en lectura de código, con las ejecuciones independientes de la sección 14.

| RN | Condición y regla observable | Resultado / excepción | Evidencia |
| --- | --- | --- | --- |
| RN-001 | Cuenta registrada y correo pendiente requieren completar OTP antes del acceso por contraseña. | Rechazo por código inválido/caducado o intentos agotados. | [auth](backend/src/service/auth.service.ts), [OTP](backend/src/lib/otp.ts) |
| RN-002 | Refresh y reset se aplican a tokens válidos; los cambios se protegen frente a consumo concurrente. | Rotación, revocación o error; reset revoca sesiones según repositorio. | [auth](backend/src/service/auth.service.ts) |
| RN-003 | Scope de sede por asignación; vínculo y promoción confirman ID y correo de una cuenta verificada. El actor no cambia su propia cuenta desde esta operación. | Asociación o conflicto por cuenta incompatible, vínculo existente o falta de permiso. | [gestión](backend/src/service/gestion.service.ts) |
| RN-004 | El catálogo distingue grupo y modalidad y la modificación de imágenes exige rol admin o superadmin. | Lectura pública; escritura con rol. | [ejercicios](backend/src/routes/ejercicios.routes.ts) |
| RN-005 | Rutinas propias ordenan ejercicios y objetivos; no se inicia rutina archivada, ni vacía. | Sesión basada en rutina o 400/409 según caso. | [rutina](backend/src/service/rutinaSesion.ts), [validación](backend/src/validator/rutinas.validator.ts) |
| RN-006 | La sesión activa valida revisión y entradas por modalidad; historial usa entrenamientos del actor. | Guardado o conflicto, cierre en estado finalizado/cancelado y propiedad en acciones. | [sesión](backend/src/repositories/sesionEntrenamiento.repository.ts), [historial](backend/src/repositories/historial.repository.ts) |
| RN-007 | Progreso restringido a roles personales; rango de peso 20–300 kg; altura entera positiva de hasta 300 cm. | Datos propios, validación de entrada, modificación o 204. | [progreso](backend/src/routes/progreso.routes.ts), [perfil](backend/src/routes/perfil.routes.ts) |
| RN-008 | Catálogo nutricional verifica alimento y unidad; los datos y referencias pertenecen al actor. | Aporte calculado, registro válido o rechazo; favoritos idempotentes por clave. | [nutrición](backend/src/nutrition) |
| RN-009 | Los únicos pagadores son particular y admin; importe/moneda/ambiente deben coincidir con Wompi. | Vigencia de sede concedida ante aprobación válida; incompatibilidades fallan. | [pagos](backend/src/service/pagos.service.ts) |
| RN-010 | Una reseña vigente por usuario y sede; calificación de 1 a 5 y comentario válido. | Alta/edición/retiro, conflicto si existe reseña vigente. | [reseñas](backend/docs/resenas-propias.md), [validador](backend/src/validator/resenas.validator.ts) |
| RN-011 | Administración de respuestas/decisiones acotada por sede; supervisión global solo por superadmin. | Trazabilidad de respuesta/denuncia/decisión; rechazo de alcance. | [moderación](backend/src/repositories/moderacionResenas.repository.ts), [rutas](backend/src/routes/resenas.routes.ts) |
| RN-012 | Reportes restringen fechas, scope y límites de generación y registran auditoría. | Archivo o rechazo por permisos, volumen, cuota, auditoría o filtros. | [auditoría](backend/docs/auditoria-reportes.md), [reportes](backend/src/service/reportesMembresias.service.ts) |
| RN-013 | El IMC público valida rango y calcula kg dividido por estatura al cuadrado en metros. | Resultado aproximado o instrucción de rango. | [IMC](frontend/src/lib/bmi.js) |

### 12.1 Requisitos no funcionales

| ID | Requisito reconstruido | Clasificación y comprobación |
| --- | --- | --- |
| RNF-001 | Proteger credenciales con hashing, cookies HttpOnly, expiración y rotación. | Implementado por lectura; [sesión](backend/src/service/auth.service.ts). |
| RNF-002 | Limitar operaciones de riesgo y tamaño de payload; validar roles y alcance en servidor. | Implementado por lectura con políticas localizadas; [middleware](backend/src/middleware). |
| RNF-003 | Mantener integridad transaccional, unicidad y relaciones declaradas. | Implementado en esquema/código; despliegue no verificable; [Prisma](backend/prisma). |
| RNF-004 | Operar en móvil y escritorio mediante diseño adaptable. | Implementado en CSS; comprobación de todos los viewports pendiente; [landing](frontend/src/features/landing/landing.css). |
| RNF-005 | Facilitar teclado, anunciar estados y respetar movimiento reducido. | Parcial; [global](frontend/src/app/globals.css), evaluación integral pendiente. |
| RNF-006 | Interoperar por HTTP/JSON, multipart, CSV y PDF. | Implementado por lectura; [montaje](backend/src/app.ts). |
| RNF-007 | Limitar exposición de datos privados y responder con no-store donde aplica. | Parcial, controles específicos por dominio; [nutrición](backend/src/routes/nutrition.routes.ts), [progreso](backend/src/routes/progreso.routes.ts). |
| RNF-008 | Compilar y empaquetar web y API en procesos separados. | Implementado por configuración; [Docker](frontend/Dockerfile), [Docker API](backend/Dockerfile). |
| RNF-009 | Mantener objetivos de latencia, disponibilidad y escalabilidad verificables. | Objetivo propuesto, no verificable; no hay SLO ni pruebas de carga demostradas. |
| RNF-010 | Mantener dominios trazables y verificables. | Parcial por organización y suites; se carece de puerta de cobertura observada. |

### 12.2 Épicas reconstruidas

| Épica | Objetivo | Actores | Módulos | Intervalo HU, RF y CU | Estado |
| --- | --- | --- | --- | --- | --- |
| EP-001 | Descubrimiento y acceso | Visitante y titular de cuenta | MOD 01,02,03 | 01–07 | Implementado en el alcance descrito |
| EP-002 | Entrenamiento personal | Cliente y particular; admin para imágenes | MOD 04–09 | 08–18 | Implementado en el alcance descrito |
| EP-003 | Nutrición y suscripciones | Personal y admin pagador según plan | MOD 10–11 | 19–21 | Implementado en el alcance descrito |
| EP-004 | Comunidad y moderación | Cuentas autenticadas y administración | MOD 12–13 | 22–25 | Parcialmente implementado; moderación acotada por entorno |
| EP-005 | Operación de sedes y reportes | Administración y titulares de datos | MOD 14–15 | 26–29 | Implementado en el alcance descrito |

### 12.3 Matriz de trazabilidad

El prefijo API es `/api/`. En cada fila, RF, HU y CU comparten número. Una referencia de prueba indica cobertura relacionada y puede abarcar solo una parte del flujo.

| Épica | RF / HU / CU | Módulo y actor | Pantalla | API | Tablas y recursos | RN / RNF | Código | Prueba | Estado |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EP-001 | RF-001 / HU-001 / CU-001 | MOD-01, visitante | `/` | — | — | RN-013 / RNF-004, RNF-005 | [bmi.js](frontend/src/lib/bmi.js) | landingContent.test.mjs | Implementado |
| EP-001 | RF-002 / HU-002 / CU-002 | MOD-02, visitante | `/register` | POST auth/register | usuarios, verification_codes | RN-001 / RNF-001, RNF-002 | [auth.validator.ts](backend/src/validator/auth.validator.ts) | session.test.ts | Implementado |
| EP-001 | RF-003 / HU-003 / CU-003 | MOD-02, cuenta pendiente | `/verify-otp` | POST auth/verify-email, resend-code | verification_codes, refresh_tokens, usuarios | RN-001 / RNF-001, RNF-002 | [auth.service.ts](backend/src/service/auth.service.ts) | session.test.ts | Implementado |
| EP-001 | RF-004 / HU-004 / CU-004 | MOD-02, cuenta verificada | `/login` | POST auth/login | usuarios, refresh_tokens | RN-001 / RNF-001, RNF-002 | [auth.controller.ts](backend/src/controller/auth.controller.ts) | session.test.ts | Implementado |
| EP-001 | RF-005 / HU-005 / CU-005 | MOD-02, visitante | `/login y /auth/callback` | GET auth/oauth/google, auth/oauth/google/callback | usuarios, refresh_tokens | RN-001 / RNF-001 | [oauth.service.ts](backend/src/service/oauth.service.ts) | — | Implementado |
| EP-001 | RF-006 / HU-006 / CU-006 | MOD-02, usuario autenticado | `/dashboard y /login` | POST auth/refresh, auth/logout | refresh_tokens | RN-002 / RNF-001 | [sessionFetch.js](frontend/src/lib/api/sessionFetch.js) | sessionFetch.test.mjs | Implementado |
| EP-001 | RF-007 / HU-007 / CU-007 | MOD-03, titular de cuenta | `/forgot-password y /reset-password` | POST auth/forgot-password, auth/reset-password | password_reset_tokens, usuarios, refresh_tokens | RN-002 / RNF-001, RNF-007 | [passwordReset.repository.ts](backend/src/repositories/passwordReset.repository.ts) | passwordReset.test.ts | Parcialmente implementado (retorno de correo depende de entorno) |
| EP-002 | RF-008 / HU-008 / CU-008 | MOD-04, cliente o particular | `/dashboard` | GET perfil y resúmenes de entrenamiento, nutrición y planificación | usuarios, entrenamientos, rutinas, nutrición | RN-006, RN-008 / RNF-004, RNF-005 | [DashboardPage.jsx](frontend/src/features/dashboard/views/DashboardPage.jsx) | homeModel.test.mjs | Implementado |
| EP-002 | RF-009 / HU-009 / CU-009 | MOD-05, cliente o particular | `/dashboard/ejercicios[/grupo]` | GET ejercicios, ejercicios/grupo/:grupo | ejercicios | RN-004 / RNF-004, RNF-006 | [ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx) | — | Implementado |
| EP-002 | RF-010 / HU-010 / CU-010 | MOD-05, admin o superadmin | `/dashboard` | POST imagenes/subir y PATCH ejercicios/:id/imagen | ejercicios, Cloudinary | RN-004 / RNF-002, RNF-006 | [useImageAssignment.js](frontend/src/features/admin/hooks/useImageAssignment.js) | useImageAssignment.test.mjs | Implementado |
| EP-002 | RF-011 / HU-011 / CU-011 | MOD-06, cliente o particular | `/dashboard/rutinas, nueva, detalle y editar` | GET/POST/PUT/PATCH/DELETE rutinas | rutinas, rutina_ejercicios | RN-005 / RNF-003 | [rutinas.validator.ts](backend/src/validator/rutinas.validator.ts) | — | Implementado |
| EP-002 | RF-012 / HU-012 / CU-012 | MOD-06, cliente o particular | `/dashboard/rutinas/[id]` | POST rutinas/:id/iniciar | rutinas, entrenamientos | RN-005, RN-006 / RNF-003 | [rutinaSesion.ts](backend/src/service/rutinaSesion.ts) | entrenamientos.integration.ts | Implementado |
| EP-002 | RF-013 / HU-013 / CU-013 | MOD-07, cliente o particular | `/dashboard/entrenamientos` | GET/POST/PUT entrenamientos/activa y POST de cierre | entrenamientos, series_entrenamiento | RN-006 / RNF-003 | [sesionEntrenamiento.repository.ts](backend/src/repositories/sesionEntrenamiento.repository.ts) | trainingSessionModel.test.mjs | Implementado |
| EP-002 | RF-014 / HU-014 / CU-014 | MOD-08, cliente o particular | `/dashboard/entrenamientos/historial` | GET entrenamientos/historial, actividad, comparar, :id | entrenamientos, series_entrenamiento | RN-006 / RNF-004, RNF-007 | [TrainingHistoryPage.jsx](frontend/src/features/training/views/TrainingHistoryPage.jsx) | historial.test.ts | Implementado |
| EP-002 | RF-015 / HU-015 / CU-015 | MOD-08, cliente o particular | `/dashboard/entrenamientos/historial` | POST entrenamientos/:id/repetir y PATCH/DELETE entrenamientos/:id | entrenamientos, series_entrenamiento | RN-006 / RNF-003, RNF-007 | [historial.repository.ts](backend/src/repositories/historial.repository.ts) | historial.test.ts | Implementado |
| EP-002 | RF-016 / HU-016 / CU-016 | MOD-09, cliente o particular | `/dashboard/entrenamientos/progreso` | GET/PATCH perfil/altura y GET/POST/PATCH/DELETE progreso/peso | usuarios, metricas_diarias | RN-007 / RNF-003, RNF-007 | [BodyProgress.jsx](frontend/src/features/progress/BodyProgress.jsx) | particular.metrics.test.ts | Implementado |
| EP-002 | RF-017 / HU-017 / CU-017 | MOD-09, cliente o particular | `/dashboard/entrenamientos/progreso` | GET progreso/deporte, progreso/ejercicios/:id | entrenamientos, series_entrenamiento | RN-006, RN-007 / RNF-004, RNF-007 | [SportProgress.jsx](frontend/src/features/progress/SportProgress.jsx) | — | Implementado |
| EP-002 | RF-018 / HU-018 / CU-018 | MOD-09, sesión | Sin pantalla montada para el widget anterior | POST particular/metrics; GET particular/metrics/hoy | metricas_diarias | RN-007 / RNF-003 | [useDailyMetrics.js](frontend/src/features/particular/hooks/useDailyMetrics.js) | useDailyMetrics.test.mjs | Parcialmente implementado; API vigente y widget anterior sin montaje |
| EP-003 | RF-019 / HU-019 / CU-019 | MOD-10, cliente o particular | `/dashboard/nutricion` | GET/PATCH nutricion/perfil; GET nutricion/recomendaciones | nutricion_perfiles, nutricion_referencias | RN-008 / RNF-007 | [service.ts](backend/src/nutrition/service.ts) | nutrition.test.ts | Implementado |
| EP-003 | RF-020 / HU-020 / CU-020 | MOD-10, cliente o particular | `/dashboard/nutricion` | nutricion/alimentos, aporte, registros y favoritos | nutricion_registros, nutricion_favoritos | RN-008 / RNF-003, RNF-007 | [nutritionApi.js](frontend/src/features/nutrition/api/nutritionApi.js) | nutrition.integration.ts | Implementado |
| EP-003 | RF-021 / HU-021 / CU-021 | MOD-11, particular o admin | `/dashboard/pagos y /dashboard/pagos/resultado` | pagos/opciones, wompi/checkout, estado, conciliar y wompi/webhook | pagos_intentos, admin_sedes, usuarios | RN-009 / RNF-002, RNF-003, RNF-006 | [pagos.service.ts](backend/src/service/pagos.service.ts) | — | Implementado |
| EP-004 | RF-022 / HU-022 / CU-022 | MOD-12, cliente o particular | `/dashboard/resenas` | POST resenas; GET/PATCH/DELETE resenas/mias | resenas | RN-010 / RNF-003 | [MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx) | resenas.visibilidad.test.ts | Implementado |
| EP-004 | RF-023 / HU-023 / CU-023 | MOD-12, cliente o particular para voto; todos los roles para lectura | `/dashboard/resenas` | GET resenas/gimnasio/:gymSlug; PUT/DELETE resenas/:id/voto-util | resenas, votos_utiles_resenas | RN-010 / RNF-003, RNF-004 | [VotoUtil.jsx](frontend/src/features/reviews/components/VotoUtil.jsx) | ReviewsPage.test.mjs | Implementado |
| EP-004 | RF-024 / HU-024 / CU-024 | MOD-12, admin | `/dashboard/resenas` | POST/PATCH/DELETE resenas/gestion/:id/respuesta | respuestas_resenas, admin_sedes | RN-011 / RNF-002, RNF-003 | [RespuestaOficial.jsx](frontend/src/features/reviews/components/RespuestaOficial.jsx) | resenas.visibilidad.test.ts | Implementado |
| EP-004 | RF-025 / HU-025 / CU-025 | MOD-13, personal o administrador según acción | `/dashboard/resenas` | POST resenas/:id/denuncias; resenas/moderacion | denuncias_resenas, denuncias_resenas_privadas, decisiones_moderacion_resenas | RN-011 / RNF-002, RNF-007 | [moderacionResenas.controller.ts](backend/src/controller/moderacionResenas.controller.ts) | moderacionResenas.test.ts | Parcialmente implementado (403 en producción) |
| EP-005 | RF-026 / HU-026 / CU-026 | MOD-14, admin o superadmin | `/dashboard` | GET gestion/cuentas; GET/POST/DELETE sedes/:slug/clientes | miembros_sede, usuarios, auditoria_roles | RN-003 / RNF-002, RNF-003 | [gestion.service.ts](backend/src/service/gestion.service.ts) | — | Implementado |
| EP-005 | RF-027 / HU-027 / CU-027 | MOD-14, superadmin | `/dashboard` | POST auth/create-admin | admin_sedes, usuarios, auditoria_roles | RN-003 / RNF-002, RNF-003 | [CreateAdminTab.jsx](frontend/src/features/admin/components/CreateAdminTab.jsx) | — | Implementado |
| EP-005 | RF-028 / HU-028 / CU-028 | MOD-15, cliente o particular en UI | `/dashboard/reportes` | GET reportes/personales/{progreso,rutinas,ejercicios}.{csv,pdf} | entrenamientos, rutinas, ejercicios, auditoria_reportes | RN-012 / RNF-006, RNF-007 | [reportesPersonales.service.ts](backend/src/service/reportesPersonales.service.ts) | reportesPersonales.test.ts | Implementado |
| EP-005 | RF-029 / HU-029 / CU-029 | MOD-15, admin o superadmin | `/dashboard/reportes` | GET reportes/membresias y resenas/reporte según alcance | resenas, miembros_sede, auditoria_reportes | RN-012 / RNF-002, RNF-006, RNF-007 | [reportesMembresias.service.ts](backend/src/service/reportesMembresias.service.ts) | reportesMembresias.test.ts | Implementado |

### 12.4 Fichas de requisitos, historias y casos de uso

Las fichas usan la matriz para identificar dependencias de API, datos, evidencia y reglas. El actor indicado es el primario; servicios externos y administración intervienen como secundarios según el contrato.

#### RF-001 · HU-001 · CU-001 · IMC público

- **RF**. Permitir a visitante estimar mi IMC. Prioridad media. Precondición y entrada de control: Peso y altura válidos. Procesamiento: Editar medidas. Salida: IMC a un decimal y rango. Fuera del intervalo se muestra guía.
- **HU (EP-001)**. Como visitante, quiero estimar mi IMC, para consultar una referencia antes de registrarme. Dado el contexto «Peso y altura válidos», cuando el actor realiza «Editar medidas», entonces se observa «IMC a un decimal y rango. Fuera del intervalo se muestra guía.».
- **CU**. El actor abre `/` y solicita la operación. Flujo principal: Editar medidas. Postcondición: IMC a un decimal y rango. Fuera del intervalo se muestra guía. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-013.
- **Estado y evidencia**. Implementado por lectura. [bmi.js](frontend/src/lib/bmi.js)

#### RF-002 · HU-002 · CU-002 · Registrar cuenta

- **RF**. Permitir a visitante crear mi cuenta. Prioridad alta. Precondición y entrada de control: Correo y formulario válidos. Procesamiento: Enviar formulario. Salida: Cuenta pendiente y acceso al paso OTP. Duplicado o validación rechazan.
- **HU (EP-001)**. Como visitante, quiero crear mi cuenta, para empezar a usar la plataforma. Dado el contexto «Correo y formulario válidos», cuando el actor realiza «Enviar formulario», entonces se observa «Cuenta pendiente y acceso al paso OTP. Duplicado o validación rechazan.».
- **CU**. El actor abre `/register` y solicita la operación. Flujo principal: Enviar formulario. Postcondición: Cuenta pendiente y acceso al paso OTP. Duplicado o validación rechazan. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-001.
- **Estado y evidencia**. Implementado por lectura. [auth.validator.ts](backend/src/validator/auth.validator.ts)

#### RF-003 · HU-003 · CU-003 · Verificar correo

- **RF**. Permitir a cuenta pendiente confirmar mi correo. Prioridad alta. Precondición y entrada de control: Registro pendiente. Procesamiento: Confirmar código o pedir reenvío. Salida: Sesión válida; error o cuota al agotar intentos.
- **HU (EP-001)**. Como cuenta pendiente, quiero confirmar mi correo, para activar el acceso. Dado el contexto «Registro pendiente», cuando el actor realiza «Confirmar código o pedir reenvío», entonces se observa «Sesión válida; error o cuota al agotar intentos.».
- **CU**. El actor abre `/verify-otp` y solicita la operación. Flujo principal: Confirmar código o pedir reenvío. Postcondición: Sesión válida; error o cuota al agotar intentos. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-001.
- **Estado y evidencia**. Implementado por lectura. [auth.service.ts](backend/src/service/auth.service.ts)

#### RF-004 · HU-004 · CU-004 · Iniciar sesión

- **RF**. Permitir a cuenta verificada entrar al panel. Prioridad alta. Precondición y entrada de control: Credenciales válidas. Procesamiento: Enviar credenciales. Salida: Cookies y panel según rol; error si no coinciden.
- **HU (EP-001)**. Como cuenta verificada, quiero entrar al panel, para usar mi espacio. Dado el contexto «Credenciales válidas», cuando el actor realiza «Enviar credenciales», entonces se observa «Cookies y panel según rol; error si no coinciden.».
- **CU**. El actor abre `/login` y solicita la operación. Flujo principal: Enviar credenciales. Postcondición: Cookies y panel según rol; error si no coinciden. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-001.
- **Estado y evidencia**. Implementado por lectura. [auth.controller.ts](backend/src/controller/auth.controller.ts)

#### RF-005 · HU-005 · CU-005 · Acceso Google

- **RF**. Permitir a visitante entrar con Google. Prioridad media. Precondición y entrada de control: OAuth habilitado. Procesamiento: Aceptar autorización. Salida: Sesión tras validar identidad, o retorno con error.
- **HU (EP-001)**. Como visitante, quiero entrar con Google, para usar una identidad verificada. Dado el contexto «OAuth habilitado», cuando el actor realiza «Aceptar autorización», entonces se observa «Sesión tras validar identidad, o retorno con error.».
- **CU**. El actor abre `/login y /auth/callback` y solicita la operación. Flujo principal: Aceptar autorización. Postcondición: Sesión tras validar identidad, o retorno con error. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-001.
- **Estado y evidencia**. Implementado por lectura. [oauth.service.ts](backend/src/service/oauth.service.ts)

#### RF-006 · HU-006 · CU-006 · Renovar o finalizar sesión

- **RF**. Permitir a usuario autenticado mantener o cerrar mi sesión. Prioridad alta. Precondición y entrada de control: Sesión con refresh válido para renovar. Procesamiento: Renovar tras 401 o cerrar desde el menú. Salida: Rotación y reintento, o revocación y retorno a acceso.
- **HU (EP-001)**. Como usuario autenticado, quiero mantener o cerrar mi sesión, para controlar el acceso. Dado el contexto «Sesión con refresh válido para renovar», cuando el actor realiza «Renovar tras 401 o cerrar desde el menú», entonces se observa «Rotación y reintento, o revocación y retorno a acceso.».
- **CU**. El actor abre `/dashboard y /login` y solicita la operación. Flujo principal: Renovar tras 401 o cerrar desde el menú. Postcondición: Rotación y reintento, o revocación y retorno a acceso. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-002.
- **Estado y evidencia**. Implementado por lectura. [sessionFetch.js](frontend/src/lib/api/sessionFetch.js)

#### RF-007 · HU-007 · CU-007 · Restablecer contraseña

- **RF**. Permitir a titular de cuenta restablecer mi contraseña. Prioridad alta. Precondición y entrada de control: Solicitud por correo y token válido para reset. Procesamiento: Pedir vínculo y guardar nueva contraseña. Salida: Respuesta inicial genérica; sesión previa revocada al completar.
- **HU (EP-001)**. Como titular de cuenta, quiero restablecer mi contraseña, para recuperar acceso. Dado el contexto «Solicitud por correo y token válido para reset», cuando el actor realiza «Pedir vínculo y guardar nueva contraseña», entonces se observa «Respuesta inicial genérica; sesión previa revocada al completar.».
- **CU**. El actor abre `/forgot-password y /reset-password` y solicita la operación. Flujo principal: Pedir vínculo y guardar nueva contraseña. Postcondición: Respuesta inicial genérica; sesión previa revocada al completar. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-002.
- **Estado y evidencia**. Parcialmente implementado en el modo de ensayo, con envío operativo sujeto a configuración. [passwordReset.repository.ts](backend/src/repositories/passwordReset.repository.ts)

#### RF-008 · HU-008 · CU-008 · Consultar inicio personal

- **RF**. Permitir a cliente o particular ver el resumen de mi actividad. Prioridad alta. Precondición y entrada de control: Sesión personal. Procesamiento: Abrir inicio. Salida: Carga y vista agregada o estados vacíos/fallo según fuente.
- **HU (EP-002)**. Como cliente o particular, quiero ver el resumen de mi actividad, para retomar el entrenamiento. Dado el contexto «Sesión personal», cuando el actor realiza «Abrir inicio», entonces se observa «Carga y vista agregada o estados vacíos/fallo según fuente.».
- **CU**. El actor abre `/dashboard` y solicita la operación. Flujo principal: Abrir inicio. Postcondición: Carga y vista agregada o estados vacíos/fallo según fuente. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-006, RN-008.
- **Estado y evidencia**. Implementado por lectura. [DashboardPage.jsx](frontend/src/features/dashboard/views/DashboardPage.jsx)

#### RF-009 · HU-009 · CU-009 · Explorar ejercicios

- **RF**. Permitir a cliente o particular explorar ejercicios y grupos. Prioridad media. Precondición y entrada de control: Sesión para UI; API pública. Procesamiento: Cambiar modalidad o grupo. Salida: Ejercicios e imágenes de la categoría, o estado vacío/error.
- **HU (EP-002)**. Como cliente o particular, quiero explorar ejercicios y grupos, para elegir movimientos. Dado el contexto «Sesión para UI; API pública», cuando el actor realiza «Cambiar modalidad o grupo», entonces se observa «Ejercicios e imágenes de la categoría, o estado vacío/error.».
- **CU**. El actor abre `/dashboard/ejercicios[/grupo]` y solicita la operación. Flujo principal: Cambiar modalidad o grupo. Postcondición: Ejercicios e imágenes de la categoría, o estado vacío/error. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-004.
- **Estado y evidencia**. Implementado por lectura. [ExercisesPage.jsx](frontend/src/features/exercises/views/ExercisesPage.jsx)

#### RF-010 · HU-010 · CU-010 · Asignar imagen

- **RF**. Permitir a admin o superadmin asignar imágenes del catálogo global. Prioridad media. Precondición y entrada de control: Ejercicio y archivo seleccionado. Procesamiento: Subir imagen y guardar URL. Salida: Imagen asociada o error del proveedor/asignación.
- **HU (EP-002)**. Como admin o superadmin, quiero asignar imágenes del catálogo global, para identificar ejercicios. Dado el contexto «Ejercicio y archivo seleccionado», cuando el actor realiza «Subir imagen y guardar URL», entonces se observa «Imagen asociada o error del proveedor/asignación.».
- **CU**. El actor abre `/dashboard` y solicita la operación. Flujo principal: Subir imagen y guardar URL. Postcondición: Imagen asociada o error del proveedor/asignación. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-004.
- **Estado y evidencia**. Implementado por lectura. [useImageAssignment.js](frontend/src/features/admin/hooks/useImageAssignment.js)

#### RF-011 · HU-011 · CU-011 · Mantener rutinas

- **RF**. Permitir a cliente o particular planificar y actualizar rutinas. Prioridad alta. Precondición y entrada de control: Sesión y rutina propia cuando existe. Procesamiento: Configurar objetivos y guardar o cambiar estado. Salida: Rutina disponible, archivada o eliminada; validación rechaza entradas fuera de límites.
- **HU (EP-002)**. Como cliente o particular, quiero planificar y actualizar rutinas, para organizar sesiones futuras. Dado el contexto «Sesión y rutina propia cuando existe», cuando el actor realiza «Configurar objetivos y guardar o cambiar estado», entonces se observa «Rutina disponible, archivada o eliminada; validación rechaza entradas fuera de límites.».
- **CU**. El actor abre `/dashboard/rutinas, nueva, detalle y editar` y solicita la operación. Flujo principal: Configurar objetivos y guardar o cambiar estado. Postcondición: Rutina disponible, archivada o eliminada; validación rechaza entradas fuera de límites. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-005.
- **Estado y evidencia**. Implementado por lectura. [rutinas.validator.ts](backend/src/validator/rutinas.validator.ts)

#### RF-012 · HU-012 · CU-012 · Iniciar rutina

- **RF**. Permitir a cliente o particular iniciar una rutina guardada. Prioridad alta. Precondición y entrada de control: Rutina propia y habilitada. Procesamiento: Iniciar. Salida: Se abre sesión activa; si está archivada o hay conflicto, se muestra error.
- **HU (EP-002)**. Como cliente o particular, quiero iniciar una rutina guardada, para evitar introducir el plan nuevamente. Dado el contexto «Rutina propia y habilitada», cuando el actor realiza «Iniciar», entonces se observa «Se abre sesión activa; si está archivada o hay conflicto, se muestra error.».
- **CU**. El actor abre `/dashboard/rutinas/[id]` y solicita la operación. Flujo principal: Iniciar. Postcondición: Se abre sesión activa; si está archivada o hay conflicto, se muestra error. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-005, RN-006.
- **Estado y evidencia**. Implementado por lectura. [rutinaSesion.ts](backend/src/service/rutinaSesion.ts)

#### RF-013 · HU-013 · CU-013 · Registrar sesión

- **RF**. Permitir a cliente o particular guardar mis series y cerrar la sesión. Prioridad alta. Precondición y entrada de control: Sesión y revisión vigente. Procesamiento: Editar, guardar, finalizar o cancelar. Salida: Borrador recuperable o cierre; discrepancia de revisión genera conflicto.
- **HU (EP-002)**. Como cliente o particular, quiero guardar mis series y cerrar la sesión, para mantener un historial fiable. Dado el contexto «Sesión y revisión vigente», cuando el actor realiza «Editar, guardar, finalizar o cancelar», entonces se observa «Borrador recuperable o cierre; discrepancia de revisión genera conflicto.».
- **CU**. El actor abre `/dashboard/entrenamientos` y solicita la operación. Flujo principal: Editar, guardar, finalizar o cancelar. Postcondición: Borrador recuperable o cierre; discrepancia de revisión genera conflicto. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-006.
- **Estado y evidencia**. Implementado por lectura. [sesionEntrenamiento.repository.ts](backend/src/repositories/sesionEntrenamiento.repository.ts)

#### RF-014 · HU-014 · CU-014 · Consultar y comparar historial

- **RF**. Permitir a cliente o particular filtrar y comparar entrenamientos. Prioridad alta. Precondición y entrada de control: Sesiones propias disponibles para comparar. Procesamiento: Filtrar y seleccionar registros. Salida: Resultado de calendario/lista/detalle/comparación o explicación de ausencia.
- **HU (EP-002)**. Como cliente o particular, quiero filtrar y comparar entrenamientos, para evaluar mi evolución. Dado el contexto «Sesiones propias disponibles para comparar», cuando el actor realiza «Filtrar y seleccionar registros», entonces se observa «Resultado de calendario/lista/detalle/comparación o explicación de ausencia.».
- **CU**. El actor abre `/dashboard/entrenamientos/historial` y solicita la operación. Flujo principal: Filtrar y seleccionar registros. Postcondición: Resultado de calendario/lista/detalle/comparación o explicación de ausencia. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-006.
- **Estado y evidencia**. Implementado por lectura. [TrainingHistoryPage.jsx](frontend/src/features/training/views/TrainingHistoryPage.jsx)

#### RF-015 · HU-015 · CU-015 · Repetir, corregir o eliminar

- **RF**. Permitir a cliente o particular reutilizar y corregir sesiones. Prioridad alta. Precondición y entrada de control: Entrenamiento propio. Procesamiento: Abrir detalle y elegir operación. Salida: Nuevo borrador, cambio o baja según acción.
- **HU (EP-002)**. Como cliente o particular, quiero reutilizar y corregir sesiones, para mantener el registro personal. Dado el contexto «Entrenamiento propio», cuando el actor realiza «Abrir detalle y elegir operación», entonces se observa «Nuevo borrador, cambio o baja según acción.».
- **CU**. El actor abre `/dashboard/entrenamientos/historial` y solicita la operación. Flujo principal: Abrir detalle y elegir operación. Postcondición: Nuevo borrador, cambio o baja según acción. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-006.
- **Estado y evidencia**. Implementado por lectura. [historial.repository.ts](backend/src/repositories/historial.repository.ts)

#### RF-016 · HU-016 · CU-016 · Registrar peso y altura

- **RF**. Permitir a cliente o particular registrar mis medidas. Prioridad alta. Precondición y entrada de control: Sesión personal. Procesamiento: Guardar, corregir o quitar peso y actualizar altura. Salida: Tendencia e IMC cuando hay datos o validación/error.
- **HU (EP-002)**. Como cliente o particular, quiero registrar mis medidas, para seguir mi progreso corporal. Dado el contexto «Sesión personal», cuando el actor realiza «Guardar, corregir o quitar peso y actualizar altura», entonces se observa «Tendencia e IMC cuando hay datos o validación/error.».
- **CU**. El actor abre `/dashboard/entrenamientos/progreso` y solicita la operación. Flujo principal: Guardar, corregir o quitar peso y actualizar altura. Postcondición: Tendencia e IMC cuando hay datos o validación/error. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-007.
- **Estado y evidencia**. Implementado por lectura. [BodyProgress.jsx](frontend/src/features/progress/BodyProgress.jsx)

#### RF-017 · HU-017 · CU-017 · Consultar rendimiento

- **RF**. Permitir a cliente o particular ver avances por ejercicio. Prioridad media. Precondición y entrada de control: Intervalo válido. Procesamiento: Seleccionar período y ejercicio. Salida: Gráfico y resultados o datos insuficientes.
- **HU (EP-002)**. Como cliente o particular, quiero ver avances por ejercicio, para evaluar mi actividad deportiva. Dado el contexto «Intervalo válido», cuando el actor realiza «Seleccionar período y ejercicio», entonces se observa «Gráfico y resultados o datos insuficientes.».
- **CU**. El actor abre `/dashboard/entrenamientos/progreso` y solicita la operación. Flujo principal: Seleccionar período y ejercicio. Postcondición: Gráfico y resultados o datos insuficientes. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-006, RN-007.
- **Estado y evidencia**. Implementado por lectura. [SportProgress.jsx](frontend/src/features/progress/SportProgress.jsx)

#### RF-018 · HU-018 · CU-018 · Registrar métricas diarias

- **RF**. Permitir a una cuenta autenticada consultar y registrar métricas de seguimiento en la API. Prioridad media. El cuerpo sigue el esquema del modo configurado.
- **HU (EP-002)**. Como usuario particular, quiero registrar las métricas del día, para consolidar mi seguimiento. Dada una sesión y valores válidos, cuando se envían al endpoint de métricas, entonces la API devuelve el registro o el conflicto del modo diario.
- **CU**. Un cliente HTTP autenticado consulta las métricas y solicita su registro. La API valida los campos y aplica el modo activo. En modo diario, una divergencia del día devuelve 409. En la ruta web actual, el registro corporal usa el módulo de progreso.
- **Estado y evidencia**. Parcialmente implementado. Contrato API vigente y probado; el widget anterior no se monta en la ruta. [Métricas](backend/src/controller/particular.controller.ts), [entrada web](frontend/src/app/dashboard/particular/page.jsx).

#### RF-019 · HU-019 · CU-019 · Configurar nutrición

- **RF**. Permitir a cliente o particular configurar mis datos nutricionales. Prioridad alta. Precondición y entrada de control: Sesión y perfil válido. Procesamiento: Guardar perfil. Salida: Perfil y referencia cuando se cumplen condiciones del método.
- **HU (EP-003)**. Como cliente o particular, quiero configurar mis datos nutricionales, para obtener una referencia contextual. Dado el contexto «Sesión y perfil válido», cuando el actor realiza «Guardar perfil», entonces se observa «Perfil y referencia cuando se cumplen condiciones del método.».
- **CU**. El actor abre `/dashboard/nutricion` y solicita la operación. Flujo principal: Guardar perfil. Postcondición: Perfil y referencia cuando se cumplen condiciones del método. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-008.
- **Estado y evidencia**. Implementado por lectura. [service.ts](backend/src/nutrition/service.ts)

#### RF-020 · HU-020 · CU-020 · Registrar comidas y favoritos

- **RF**. Permitir a cliente o particular registrar porciones y guardar favoritos. Prioridad alta. Precondición y entrada de control: Alimento y unidad válidos. Procesamiento: Cotizar aporte y guardar o modificar registro. Salida: Historial actualizado, error de datos o preferencia guardada.
- **HU (EP-003)**. Como cliente o particular, quiero registrar porciones y guardar favoritos, para consultar mi consumo. Dado el contexto «Alimento y unidad válidos», cuando el actor realiza «Cotizar aporte y guardar o modificar registro», entonces se observa «Historial actualizado, error de datos o preferencia guardada.».
- **CU**. El actor abre `/dashboard/nutricion` y solicita la operación. Flujo principal: Cotizar aporte y guardar o modificar registro. Postcondición: Historial actualizado, error de datos o preferencia guardada. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-008.
- **Estado y evidencia**. Implementado por lectura. [nutritionApi.js](frontend/src/features/nutrition/api/nutritionApi.js)

#### RF-021 · HU-021 · CU-021 · Pagar suscripción

- **RF**. Permitir a particular o admin pagar la suscripción que me corresponde. Prioridad alta. Precondición y entrada de control: Rol pagador y configuración Wompi. Procesamiento: Elegir opción e ir al checkout. Salida: Resultado confirmado por Wompi, pendiente o rechazado.
- **HU (EP-003)**. Como particular o admin, quiero pagar la suscripción que me corresponde, para activar o extender el servicio. Dado el contexto «Rol pagador y configuración Wompi», cuando el actor realiza «Elegir opción e ir al checkout», entonces se observa «Resultado confirmado por Wompi, pendiente o rechazado.».
- **CU**. El actor abre `/dashboard/pagos y /dashboard/pagos/resultado` y solicita la operación. Flujo principal: Elegir opción e ir al checkout. Postcondición: Resultado confirmado por Wompi, pendiente o rechazado. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-009.
- **Estado y evidencia**. Implementado por lectura. [pagos.service.ts](backend/src/service/pagos.service.ts)

#### RF-022 · HU-022 · CU-022 · Publicar, editar y retirar reseña

- **RF**. Permitir a cliente o particular compartir mi experiencia. Prioridad media. Precondición y entrada de control: Sede válida. Procesamiento: Escribir comentario y calificar. Salida: Reseña visible conforme a estado y unicidad, o error.
- **HU (EP-004)**. Como cliente o particular, quiero compartir mi experiencia, para informar a la comunidad. Dado el contexto «Sede válida», cuando el actor realiza «Escribir comentario y calificar», entonces se observa «Reseña visible conforme a estado y unicidad, o error.».
- **CU**. El actor abre `/dashboard/resenas` y solicita la operación. Flujo principal: Escribir comentario y calificar. Postcondición: Reseña visible conforme a estado y unicidad, o error. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-010.
- **Estado y evidencia**. Implementado por lectura. [MisResenas.jsx](frontend/src/features/reviews/components/MisResenas.jsx)

#### RF-023 · HU-023 · CU-023 · Consultar reseñas y votar

- **RF**. Permitir a una cuenta autenticada consultar reseñas de sede y a un cliente o particular elegible marcar utilidad. Prioridad media. Precondición y entrada de control: Sesión y reseña visible para la operación. Procesamiento: Filtrar o cambiar voto. Salida: Listado y estado del voto aplicados al actor.
- **HU (EP-004)**. Como cliente o particular, quiero consultar reseñas y marcar utilidad, para identificar experiencias útiles. Dado el contexto «Sesión y reseña visible para la operación», cuando el actor realiza «Filtrar o cambiar voto», entonces se observa «Listado y estado del voto aplicados al actor.».
- **CU**. El actor abre `/dashboard/resenas` y solicita la operación. Flujo principal: Filtrar o cambiar voto. Postcondición: Listado y estado del voto aplicados al actor. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-010.
- **Estado y evidencia**. Implementado por lectura. [VotoUtil.jsx](frontend/src/features/reviews/components/VotoUtil.jsx)

#### RF-024 · HU-024 · CU-024 · Responder oficialmente

- **RF**. Permitir a admin responder reseñas de mi sede. Prioridad media. Precondición y entrada de control: Reseña en sede administrada. Procesamiento: Publicar, editar o retirar respuesta. Salida: Respuesta asociada o denegación de alcance.
- **HU (EP-004)**. Como admin, quiero responder reseñas de mi sede, para dar seguimiento a los comentarios. Dado el contexto «Reseña en sede administrada», cuando el actor realiza «Publicar, editar o retirar respuesta», entonces se observa «Respuesta asociada o denegación de alcance.».
- **CU**. El actor abre `/dashboard/resenas` y solicita la operación. Flujo principal: Publicar, editar o retirar respuesta. Postcondición: Respuesta asociada o denegación de alcance. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-011.
- **Estado y evidencia**. Implementado por lectura. [RespuestaOficial.jsx](frontend/src/features/reviews/components/RespuestaOficial.jsx)

#### RF-025 · HU-025 · CU-025 · Denunciar y moderar

- **RF**. Permitir a personal o administrador según acción tramitar contenido denunciado. Prioridad alta. Precondición y entrada de control: Sesión y rol de la acción. Procesamiento: Denunciar, filtrar cola o decidir. Salida: Estado auditado; supervisión global, restauración y depuración acotadas.
- **HU (EP-004)**. Como personal o administrador según acción, quiero tramitar contenido denunciado, para mantener reseñas revisables. Dado el contexto «Sesión y rol de la acción», cuando el actor realiza «Denunciar, filtrar cola o decidir», entonces se observa «Estado auditado; supervisión global, restauración y depuración acotadas.».
- **CU**. El actor abre `/dashboard/resenas` y solicita la operación. Flujo principal: Denunciar, filtrar cola o decidir. Postcondición: Estado auditado; supervisión global, restauración y depuración acotadas. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-011.
- **Estado y evidencia**. Parcialmente implementado; habilitado fuera de producción. [moderacionResenas.controller.ts](backend/src/controller/moderacionResenas.controller.ts)

#### RF-026 · HU-026 · CU-026 · Vincular clientes

- **RF**. Permitir a admin o superadmin gestionar los vínculos de sede. Prioridad alta. Precondición y entrada de control: Sede dentro del alcance. Procesamiento: Buscar correo y confirmar vínculo o retirar. Salida: Listado actualizado, o conflicto de membresía/permisos.
- **HU (EP-005)**. Como admin o superadmin, quiero gestionar los vínculos de sede, para mantener el listado de clientes. Dado el contexto «Sede dentro del alcance», cuando el actor realiza «Buscar correo y confirmar vínculo o retirar», entonces se observa «Listado actualizado, o conflicto de membresía/permisos.».
- **CU**. El actor abre `/dashboard` y solicita la operación. Flujo principal: Buscar correo y confirmar vínculo o retirar. Postcondición: Listado actualizado, o conflicto de membresía/permisos. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-003.
- **Estado y evidencia**. Implementado por lectura. [gestion.service.ts](backend/src/service/gestion.service.ts)

#### RF-027 · HU-027 · CU-027 · Asignar administración

- **RF**. Permitir a superadmin asignar una cuenta verificada a sedes. Prioridad alta. Precondición y entrada de control: Cuenta objetivo y sedes válidas. Procesamiento: Buscar, marcar sedes y confirmar. Salida: Rol y asignaciones auditadas o error.
- **HU (EP-005)**. Como superadmin, quiero asignar una cuenta verificada a sedes, para delegar su administración. Dado el contexto «Cuenta objetivo y sedes válidas», cuando el actor realiza «Buscar, marcar sedes y confirmar», entonces se observa «Rol y asignaciones auditadas o error.».
- **CU**. El actor abre `/dashboard` y solicita la operación. Flujo principal: Buscar, marcar sedes y confirmar. Postcondición: Rol y asignaciones auditadas o error. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-003.
- **Estado y evidencia**. Implementado por lectura. [CreateAdminTab.jsx](frontend/src/features/admin/components/CreateAdminTab.jsx)

#### RF-028 · HU-028 · CU-028 · Descargar reportes personales

- **RF**. Permitir a cliente o particular en UI exportar mis registros. Prioridad media. Precondición y entrada de control: Sesión e intervalo válido. Procesamiento: Elegir tipo y formato. Salida: Archivo auditado o error por cuotas/límites.
- **HU (EP-005)**. Como cliente o particular en UI, quiero exportar mis registros, para conservar evidencia de actividad. Dado el contexto «Sesión e intervalo válido», cuando el actor realiza «Elegir tipo y formato», entonces se observa «Archivo auditado o error por cuotas/límites.».
- **CU**. El actor abre `/dashboard/reportes` y solicita la operación. Flujo principal: Elegir tipo y formato. Postcondición: Archivo auditado o error por cuotas/límites. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-012.
- **Estado y evidencia**. Implementado por lectura. [reportesPersonales.service.ts](backend/src/service/reportesPersonales.service.ts)

#### RF-029 · HU-029 · CU-029 · Descargar reportes de sede o consolidados

- **RF**. Permitir a admin o superadmin descargar reportes operativos. Prioridad media. Precondición y entrada de control: Alcance autorizado, filtros válidos. Procesamiento: Elegir sede o consolidado y formato. Salida: Archivo auditado o error.
- **HU (EP-005)**. Como admin o superadmin, quiero descargar reportes operativos, para supervisar reseñas y membresías. Dado el contexto «Alcance autorizado, filtros válidos», cuando el actor realiza «Elegir sede o consolidado y formato», entonces se observa «Archivo auditado o error.».
- **CU**. El actor abre `/dashboard/reportes` y solicita la operación. Flujo principal: Elegir sede o consolidado y formato. Postcondición: Archivo auditado o error. En la alternativa o excepción descrita se conserva el alcance autorizado y se informa el estado. Se aplican RN-012.
- **Estado y evidencia**. Implementado por lectura. [reportesMembresias.service.ts](backend/src/service/reportesMembresias.service.ts)

## 13. Integraciones y operación

| Integración | Intercambio y manejo de fallos |
| --- | --- |
| Neon | Prisma usa URL de ejecución y configuración directa para CLI. Ensayo comprueba que ambos destinos correspondan al entorno de pruebas antes de escuchar. Requiere PostgreSQL provisionado y esquema compatible. |
| Google OAuth | Navegador inicia autorización; callback procesa estado/código, identidad y correo, y establece sesión. Redirección depende de URI registrada y frontend configurado. |
| reCAPTCHA | El frontend obtiene token y el backend verifica acción y score si se configura. Ausencia de claves cambia disponibilidad del control según entorno. |
| Resend | Envía códigos y enlaces de recuperación; modo ensayo inhabilita correo. El éxito HTTP de solicitud no acredita entrega. |
| Cloudinary | Multer procesa multipart en memoria; backend sube con credenciales y devuelve datos de imagen. La asociación al ejercicio es otra operación. |
| Wompi | Backend firma parámetros de checkout, navegador sale a Wompi y vuelve a resultado. Webhook valida firma y ambiente y consulta transacción; conciliación permite verificar resultado desde sesión. Rechazos por fuente, transacción, importe o moneda. |
| Google Fonts | CSS global solicita familias Barlow; el navegador puede recurrir a fuentes alternativas. Landing incluye WOFF2 local. |
| Vercel / Docker | Next ajusta `output` según `VERCEL`; Docker ejecuta standalone. Docker API compila y ejecuta `dist/server.js`. Metadatos y documentación referencian Vercel; plataforma y estado de despliegue actuales pendientes de comprobación. |

### 13.1 Requisitos y comandos

Usar Node que satisfaga el lockfile de ambos paquetes, npm y acceso a un PostgreSQL de desarrollo compatible. La versión de Node 24 usada en la validación se indica arriba. Utilizar dos terminales y variables locales siguiendo los ejemplos. La generación Prisma, el build y las pruebas locales no requieren aplicar migraciones. El estado de la base es un prerrequisito para el recorrido integral.

```bash
cd backend
npm ci
npx prisma generate --config prisma7.config.ts
npm run typecheck
npm run dev
```

```bash
cd frontend
npm ci
npm run dev
```

En producción, backend `npm run build` y `npm start`; frontend `npm run build` y `npm start` o servidor standalone del Dockerfile. Los puertos predeterminados son 4000 API y 3000 web. Prisma usa `prisma7.config.ts`. El comando de aplicación de migraciones para un despliegue autorizado es `npx prisma migrate deploy --config prisma7.config.ts` desde backend. Su efecto es persistente. Esta revisión no ejecutó migraciones.

| Variables | Propósito |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` | Obligatorias en configuración Express; BD de ejecución, conexión directa y firma. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Obligatorias por configuración de inicio. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Obligatorias por configuración de inicio. |
| `CLIENT_ORIGIN`, `FRONTEND_URL`, `PORT`, `TRUST_PROXY`, `NODE_ENV` | CORS, retorno, puerto y comportamiento por entorno; origen exigido en producción. |
| `JWT_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN` | Tiempos de vida; 15m y 7d por defecto. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Correo transaccional. |
| `RECAPTCHA_SECRET_KEY`, `RECAPTCHA_MIN_SCORE`, `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | Control antiabuso; umbral backend 0.5 por defecto. |
| `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_EVENTS_SECRET`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_API_URL`, `WOMPI_CHECKOUT_URL`, `WOMPI_REDIRECT_URL`, `USD_COP_TASA` | Checkout, conciliación, validación de eventos y cotización. |
| `BACKEND_URL`, `NEXT_PUBLIC_API_URL`, `VERCEL` | Backend del rewrite/proxy y modo de empaquetado. |
| `PARTICULAR_METRICAS_DIARIAS`, `MODERACION_DEPURACION`, `NUTRITION_METHOD_REVIEWED` | Funciones y políticas por entorno. |
| `JJGYM_DEV_API_PORT`, `JJGYM_DEV_WEB_PORT` | Puertos de lanzadores de ensayo. |

`backend/.env.ensayo-path.local` contiene una referencia local independiente. El lanzador arranca en loopback, valida entorno y fuerza la bandera de métricas diarias a falso en ese proceso; el frontend usa Webpack y apunta al puerto del ensayo. Véase [desarrollo de ensayo](backend/docs/desarrollo-ensayo.md). Los DDL y scripts operativos de importación, diagnóstico, limpieza o promoción quedan fuera de los comandos ordinarios de arranque.

## 14. Pruebas y hallazgos

**Verificado por ejecución.** `npm --prefix backend run typecheck` terminó correctamente. Las 87 pruebas de backend seleccionadas pasaron tras habilitar escucha en loopback. Los 14 archivos de prueba de frontend seleccionados pasaron con tsx, configuración de alias y mocks experimentales. Los intentos iniciales sin esos ajustes fallaron al cargar JSX/mocks o al abrir loopback, antes de verificar los flujos afectados.

Comandos reproducibles (los mismos de la CI en GitHub Actions; detalle, versiones y requisitos en [docs/pruebas.md](docs/pruebas.md)):

```bash
# Desde backend
npm ci && npx prisma generate --config prisma7.config.ts
npm run typecheck && npm run test:unit
npm run test:integration   # requiere Docker: levanta y elimina su propio PostgreSQL desechable
```

```bash
# Desde frontend
npm ci && npm test
```

No se ejecutaron pruebas PostgreSQL de integración, llamadas reales a proveedores ni pruebas de navegador en esta revisión. No se localizaron Chromium, Google Chrome ni ChromeDriver en el PATH. Las capturas históricas están enlazadas en [landing pública](docs/landing-publica.md#capturas) y las métricas de esa entrega tienen su propio contexto. Los valores visuales de este README se derivan del código. No se obtuvo cobertura ni se midieron carga, latencia, disponibilidad o conformidad de accesibilidad.

### 14.1 Hallazgos

| Severidad sugerida | Hallazgo o límite | Evidencia |
| --- | --- | --- |
| Alta | Moderación y denuncias responden 403 en producción. Su evidencia funcional corresponde a código y pruebas con mocks. | [controlador](backend/src/controller/moderacionResenas.controller.ts) |
| Media | Documentación de Supabase y registro con clave admin describe una versión previa. El registro actual es particular y la asignación de admin exige sesión global, cuenta ya verificada y sedes. | [documento previo](DOCUMENTACION-PROYECTO.md), [auth](backend/src/routes/auth.routes.ts), [gestión](backend/src/service/gestion.service.ts) |
| Media | La guía backend conserva temas de etapas intermedias. Se deben interpretar junto con los routers montados, datos y checkout actuales. | [guía](BACKEND.md), [routers](backend/src/routes/index.ts) |

| Alta | Algunos endpoints generales de rutinas, entrenamiento, métricas y nutrición exigen sesión sin restringir el rol a la audiencia habitual de la UI. El alcance real depende de propiedad y de filtros específicos, que deben constar en cualquier matriz de requisitos. | [rutinas](backend/src/routes/rutinas.routes.ts), [actividad](backend/src/routes/entrenamientos.routes.ts), [nutrición](backend/src/routes/nutrition.routes.ts) |
| Media | Los slugs públicos y backend divergen para Belén; el público conserva `fit-belén` mientras backend usa `fit-belen`. El comportamiento depende de la normalización en la ruta receptora. | [contenido público](frontend/src/features/landing/content.mjs), [sedes](backend/src/lib/sedes.ts) |
| Media | Los planes públicos son snapshot y el resultado financiero depende de tasa, permisos y cotización en backend. Existe riesgo de deriva entre catálogo y precio visible. | [planes](frontend/src/features/landing/content.mjs), [cotización](backend/src/lib/pagosPrecios.ts) |
| Media | Límite de JSON general distinto de sesión activa y cuotas/memoria por instancia; en despliegue distribuido el comportamiento agregado requiere evidencia adicional. | [app](backend/src/app.ts), [rate-limit](backend/src/middleware/rateLimit.middleware.ts) |
| Media | Configuración de inicio exige OAuth y Cloudinary incluso para levantar la API con alcance funcional básico. | [env](backend/src/config/env.ts) |
| Media | Los nombres de plataforma en comentarios y configuración no acreditan hosting o cobertura de producción. Los documentos previos describen etapas de entrega y deben cotejarse por módulo. | [Next](frontend/next.config.js), [documentación general](DOCUMENTACION-PROYECTO.md) |
| Media | La landing y el dashboard tienen tokens y patrones locales. La accesibilidad efectiva exige pruebas de diálogos, cambios de layout y controles de bajo contraste por estado. | [CSS](frontend/src/app/globals.css), [historial](frontend/src/features/training/views/history.css) |
| Baja | Supabase permanece en descripción del paquete y SQL histórico. La conexión actual usa Prisma y adaptador Neon. | [manifiesto](backend/package.json), [legacy](docs/legacy), [adaptador](backend/src/lib/prisma.ts) |
| Baja | Archivos de compatibilidad y componentes sin entrada directa pueden inducir a inventariar capacidades inexistentes. El mapa de navegación se obtuvo del montaje y sus imports. | [pestañas](frontend/src/features/admin/lib/adminTabs.js), [rutas web](frontend/src/app) |

### 14.2 Inventario de pruebas

| Archivo | Tipo |
| --- | --- |
| [auditoriaReportes.test.ts](backend/tests/auditoriaReportes.test.ts) | Node, unidad o contrato |
| [ensayoYDisenoResenas.test.ts](backend/tests/ensayoYDisenoResenas.test.ts) | Node, unidad o contrato |
| [entrenamientos.integration.ts](backend/tests/entrenamientos.integration.ts) | Integración |
| [historial.test.ts](backend/tests/historial.test.ts) | Node, unidad o contrato |
| [moderacionResenas.test.ts](backend/tests/moderacionResenas.test.ts) | Node, unidad o contrato |
| [nutrition.integration.ts](backend/tests/nutrition.integration.ts) | Integración |
| [nutrition.test.ts](backend/tests/nutrition.test.ts) | Node, unidad o contrato |
| [particular.expansion.integration.ts](backend/tests/particular.expansion.integration.ts) | Integración |
| [particular.metrics.test.ts](backend/tests/particular.metrics.test.ts) | Node, unidad o contrato |
| [particular.postgres.integration.ts](backend/tests/particular.postgres.integration.ts) | Integración |
| [passwordReset.test.ts](backend/tests/passwordReset.test.ts) | Node, unidad o contrato |
| [reportesMembresias.test.ts](backend/tests/reportesMembresias.test.ts) | Node, unidad o contrato |
| [reportesPersonales.test.ts](backend/tests/reportesPersonales.test.ts) | Node, unidad o contrato |
| [resenas.reporte.test.ts](backend/tests/resenas.reporte.test.ts) | Node, unidad o contrato |
| [resenas.visibilidad.test.ts](backend/tests/resenas.visibilidad.test.ts) | Node, unidad o contrato |
| [session.postgres.integration.ts](backend/tests/session.postgres.integration.ts) | Integración |
| [session.test.ts](backend/tests/session.test.ts) | Node, unidad o contrato |
| [useImageAssignment.test.mjs](frontend/src/features/admin/hooks/useImageAssignment.test.mjs) | Node, unidad o contrato |
| [homeModel.test.mjs](frontend/src/features/dashboard/homeModel.test.mjs) | Node, unidad o contrato |
| [landingContent.test.mjs](frontend/src/features/landing/landingContent.test.mjs) | Node, unidad o contrato |
| [useDailyMetrics.test.mjs](frontend/src/features/particular/hooks/useDailyMetrics.test.mjs) | Node, unidad o contrato |
| [reportCenter.test.mjs](frontend/src/features/reports/reportCenter.test.mjs) | Node, unidad o contrato |
| [reviewsReportApi.test.mjs](frontend/src/features/reviews/api/reviewsReportApi.test.mjs) | Node, unidad o contrato |
| [ReviewsReportTab.test.mjs](frontend/src/features/reviews/components/ReviewsReportTab.test.mjs) | Node, unidad o contrato |
| [ReviewsPage.test.mjs](frontend/src/features/reviews/views/ReviewsPage.test.mjs) | Node, unidad o contrato |
| [reportesPersonalesApi.test.mjs](frontend/src/features/training/api/reportesPersonalesApi.test.mjs) | Node, unidad o contrato |
| [historyDates.test.mjs](frontend/src/features/training/hooks/historyDates.test.mjs) | Node, unidad o contrato |
| [trainingSessionModel.test.mjs](frontend/src/features/training/hooks/trainingSessionModel.test.mjs) | Node, unidad o contrato |
| [useTrainingHistory.test.mjs](frontend/src/features/training/hooks/useTrainingHistory.test.mjs) | Node, unidad o contrato |
| [validarSeries.test.mjs](frontend/src/features/training/hooks/validarSeries.test.mjs) | Node, unidad o contrato |
| [sessionFetch.test.mjs](frontend/src/lib/api/sessionFetch.test.mjs) | Node, unidad o contrato |
| [home_browser.py](frontend/tests/home_browser.py) | Navegador |
| [landing_browser.py](frontend/tests/landing_browser.py) | Navegador |
| [nutrition_browser.py](frontend/tests/nutrition_browser.py) | Navegador |
| [training_browser.py](frontend/tests/training_browser.py) | Navegador |

## 15. Glosario

| Término | Significado en el proyecto |
| --- | --- |
| Sede | Unidad identificada por slug del catálogo, usada para membresías, roles, pagos y reseñas. |
| OTP | Código temporal de verificación de correo. |
| JWT | Credencial firmada de acceso usada por el middleware. |
| Refresh | Credencial de renovación almacenada como huella y rotada por el backend. |
| Sesión activa | Borrador de entrenamiento persistido con revisión y ciclo de cierre. |
| Serie | Unidad de esfuerzo con datos según modalidad de ejercicio. |
| Conciliación | Consulta a Wompi para verificar y aplicar el estado de un pago identificado. |
| Reporte consolidado | Exportación que reúne sedes, reservada al contexto global. |
| DAT-15 | Identificador ya documentado para auditoría de reportes. |
