# Suscripción SaaS por sede (RF-013 / RN-012)

El administrador de un gimnasio paga a JJ GYM, mes a mes, el software de cada sede que administra. El pago se hace con Wompi Checkout Web y la renovación es manual. **La sede solo se activa o se renueva cuando Wompi confirma el pago** y el backend lo verifica. Las membresías que los clientes pagan a su gimnasio no pasan por este flujo, y el plan del usuario particular no cambia.

## Precio

150 USD al mes por sede (`CATALOGO_PLANES` en `lib/pagosPrecios.ts`), convertidos a COP con `USD_COP_TASA` al crear cada intento. Con la tasa de prueba `4000`, el checkout cobra **$600.000 COP** (60.000.000 centavos). Cada intento guarda el precio en USD, la tasa y el importe final, y ese importe no se recalcula aunque la tasa cambie después.

## Flujo

1. El panel (`GET /api/pagos/opciones`) lista una opción por cada sede de `admin_sedes`, con el importe en COP y `suscripcion: { estado, vigente_hasta }`. El botón dice «Renovar» si la sede está activa y «Pagar» si nunca se pagó o ya venció.
2. `POST /api/pagos/wompi/checkout` comprueba que el admin administra la sede, crea el intento con `gym_slug` y `ambiente` y devuelve la URL firmada. **La sede beneficiaria es la de este intento**: el webhook, la conciliación y la URL de retorno nunca la deciden.
3. Wompi notifica el resultado por el webhook (`POST /api/pagos/wompi/webhook`). Si el aviso no llega, la página de resultado pide la conciliación (`POST /api/pagos/conciliar`). Los dos caminos usan la misma verificación (`verificarYAplicarTransaccion`):
   - firma del evento y ambiente (`environment` igual al de la configuración y al del intento);
   - consulta de la transacción a la API de Wompi con la llave privada;
   - referencia, importe y moneda de la transacción verificada iguales a los del intento.
4. Si el intento pasa a `APROBADO`, en la misma transacción de PostgreSQL se concede el período de la sede (ver «Garantías»).
5. La página de resultado (`GET /api/pagos/estado`) muestra qué sede se pagó y, cuando el backend lo confirma, la vigencia nueva. Un admin solo ve pagos de sedes que administra hoy; para cualquier otra responde 404.

### Página de resultado

Consulta y concilia siempre el mismo intento: `GET /api/pagos/estado` y `POST /api/pagos/conciliar`, de forma automática durante 15 minutos desde la creación del intento y después con «Consultar de nuevo». Ninguna de las dos crea pagos. El intento incluye `transaccion_registrada` (si Wompi ya registró una transacción, sin exponer su id), que permite distinguir:

`transaccion_registrada: false` no basta para saber que no hubo pago: Wompi puede haberlo aprobado con el webhook aún en camino. Por eso la conciliación responde `puede_reintentar`, que solo es `true` cuando acaba de consultar a Wompi por la referencia y comprobó que no hay transacciones `PENDING` ni `APPROVED` y que el intento quedó cerrado (`RECHAZADO`, `ERROR` o `PENDIENTE` sin transacción). Es `false` si la conciliación no consultó a Wompi (`en_espera`, `no_necesaria`). Si Wompi falla, la ruta responde 502 y la referencia se puede volver a consultar de inmediato.

Si la conciliación encuentra una transacción `PENDING` para un intento sin transacción, la registra, y el intento pasa a «Pago pendiente».

| Caso | Qué muestra | Acción principal | Otra acción |
|---|---|---|---|
| `PENDIENTE` sin transacción, sin confirmar con Wompi (aún no se concilia, `en_espera` o Wompi falló) | «Aún no pudimos confirmar el estado del pago»; si Wompi falló, lo indica | Consultar de nuevo | Volver al panel |
| `PENDIENTE` sin transacción y `puede_reintentar` | «Pago sin completar»: no se hizo ningún cobro | Intentar el pago de nuevo | Consultar de nuevo |
| Pago pendiente en Wompi (`PENDIENTE` con transacción) | «Pago pendiente», con el aviso de no iniciar otro pago para no pagar dos veces | Consultar de nuevo | Volver al panel |
| Rechazado o error, sin confirmar el cierre | Sin cobro; se comprueba si se reintentó en la misma ventana de Wompi | Consultar de nuevo | Volver al panel |
| Rechazado o error y `puede_reintentar` | Sin cobro y sin otro pago en curso | Intentar el pago de nuevo | Consultar de nuevo |
| Aprobado o anulado | Estado final y, en sedes, la vigencia | Volver al panel | — |

Mientras el resultado sea incierto, la página nunca ofrece iniciar otro pago. «Intentar el pago de nuevo» lleva al panel de suscripciones de sedes (admin) o a la página de pagos (particular). El intento nuevo solo se crea cuando el usuario confirma «Pagar con Wompi».

## Regla de vigencia

- **Un mes calendario por pago aprobado.** El momento de aprobación es `finalized_at` de la transacción verificada con Wompi.
- **Primer pago, o sede vencida en el momento de la aprobación:** el período empieza en la aprobación (tipo `activacion` o `reactivacion`).
- **Sede vigente:** el período empieza en su vencimiento actual (tipo `renovacion`), así que pagar antes no hace perder días. Un pago aprobado antes del vencimiento, aunque se procese después, también renueva desde el vencimiento.
- **Zona horaria:** America/Bogota (UTC−5, sin horario de verano). Día y hora de vencimiento se calculan en hora de Colombia, y el panel los muestra en esa zona.
- **Finales de mes:** el vencimiento cae en el «día de corte», el día del mes de la activación o reactivación, con su misma hora. Si el mes no tiene ese día, vence el último día del mes, y el día de corte se mantiene en las renovaciones: 31 ene → 28 feb (29 en bisiesto) → 31 mar → 30 abr → 31 may. Un pago aprobado el 31 de enero a las 23:30 de Colombia (1 de febrero en UTC) vence el 28 de febrero a las 23:30.
- **Estado mostrado:** `activa` si `vigente_hasta` es posterior a ahora, `vencida` si ya pasó y `sin_suscripcion` si la sede no tiene períodos.

El código está en `lib/suscripcionSede.ts` y las pruebas en `tests/suscripcionSede.test.ts`.

## Garantías

| Situación | Cómo se garantiza |
|---|---|
| El mismo pago llega varias veces (webhook repetido, webhook y conciliación a la vez) | Solo el `UPDATE` condicional que pasa el intento a `APROBADO` concede el período, en la misma transacción. Además, `suscripciones_sede_periodos.pago_id` es único: aunque la aplicación lo intentara, la base rechaza un segundo período (probado quitando las dos protecciones de la aplicación). |
| Dos pagos válidos distintos de la misma sede a la vez | Cada concesión bloquea la fila de la sede en `suscripciones_sede` (`SELECT … FOR UPDATE`), así que los períodos se encadenan. Como respaldo, `(gym_slug, desde)` es único: dos períodos calculados sobre el mismo vencimiento no pueden guardarse los dos (probado quitando el cerrojo). |
| Wompi reporta dos transacciones aprobadas para una referencia | El intento conserva la primera, no se concede un segundo período y la otra queda en `pagos_transacciones_revision` (motivo `segunda_aprobacion`), con alerta en el log. El webhook responde 409, como antes. |
| El período usa la sede o el plan de otro intento | Clave foránea compuesta `(pago_id, gym_slug, plan)` hacia `pagos_intentos(id, gym_slug, plan)`, con `plan = 'suscripcion_sede'`. |
| Pago pendiente, rechazado o con error | No concede nada; la vigencia anterior no cambia. |
| Datos que no coinciden (importe, moneda, referencia o ambiente) | 409 o 422 sin cambios. |

## Migración `20261202120000_suscripciones_sede`

Es aditiva: no modifica ni borra datos.

- `pagos_intentos.ambiente` (`'test'` por defecto; los intentos existentes son de Sandbox) e índice único `(id, gym_slug, plan)` para las claves compuestas.
- `suscripciones_sede`: una fila por sede con `vigente_hasta`, `dia_corte` y `ultimo_pago_id`. También es el cerrojo de cada sede.
- `suscripciones_sede_periodos`: un período por pago aprobado (`activacion`, `renovacion` o `reactivacion`), con la transacción de Wompi, la aprobación y el rango. Es el historial de la sede.
- `pagos_transacciones_revision`: transacciones aprobadas que no concedieron vigencia.

**Pagos históricos:** se dejan como están. Ningún pago aprobado anterior a esta migración concede vigencia automáticamente. Si una base tiene pagos de sede ya `APROBADO`, su activación inicial debe decidirse y hacerse aparte. Al 28-11-2026: la rama Neon del backend no tiene pagos; la base local `jjgym_pagos` tiene 6 pagos de sede, todos `PENDIENTE`, y ninguno aprobado.

## Fuera de esta fase

- **Bloqueos de acceso:** el estado se muestra, pero una sede vencida no bloquea nada.
- **Anulaciones y reembolsos:** un pago aprobado que después pasa a `ANULADO` (VOIDED) conserva el período concedido. Falta definir si se revoca, se acorta o se revisa a mano.
- **Segunda aprobación de una referencia:** queda para revisión manual. No hay pantalla para resolverla ni reembolso automático.
- **Producción:** solo se admiten llaves de Sandbox (`ambiente = 'test'`). La tasa de conversión de producción está pendiente.
- **Renovación automática** (tokenización o cobros recurrentes).

## Pruebas

Las pruebas unitarias de la regla no necesitan base. Desde `backend`:

```bash
node --import tsx --test tests/suscripcionSede.test.ts
```

La integración usa una base PostgreSQL desechable en `127.0.0.1` llamada `jjgym_suscripciones_test`, con todas las migraciones aplicadas y **la zona horaria en GMT, como Neon**. El adaptador de Neon envía y lee las fechas sin zona, así que con otra zona se guardarían desplazadas. La prueba lo comprueba al empezar. Wompi se simula con un servidor HTTP local y el webhook se firma con un secreto de prueba.

```bash
psql -c "ALTER DATABASE jjgym_suscripciones_test SET timezone TO 'GMT'"
JJGYM_SUSCRIPCIONES_TEST_DATABASE=postgresql://usuario@127.0.0.1:5432/jjgym_suscripciones_test?sslmode=disable \
  node --experimental-test-module-mocks --import tsx --test --test-concurrency=1 tests/suscripcionSede.integration.ts
```

Desde `frontend`: `node --test src/features/payments/lib/payments.test.mjs`.

## Pago de una sede por el super administrador (Reportes → Membresías)

El super administrador paga la suscripción de cualquier sede desde Reportes → Membresías, en el bloque «Pago de la sede», debajo de «Descargar CSV» y «Descargar PDF». El bloque usa la sede elegida en «Sede del reporte» y muestra su nombre, su estado, su vencimiento actual, el plan (150 USD/mes) y el importe exacto en COP que devuelve `GET /api/pagos/opciones` ($600.000 COP con la tasa de prueba 4000). Con el alcance «Consolidado» (todas las sedes) pide elegir un gimnasio específico y deshabilita «Pagar con Wompi». Capturas: [sede específica](../../docs/reportes/membresias-pago-wompi.png) y [alcance «Consolidado»](../../docs/reportes/membresias-pago-consolidado.png).

- **Mismo checkout firmado:** «Pagar con Wompi» llama a `POST /api/pagos/wompi/checkout` con la sede y el importe confirmado, igual que el panel del admin. El backend crea un intento `PENDIENTE` (pagador: el super_admin) y devuelve la URL firmada del checkout. La vigencia solo cambia cuando el webhook o la conciliación verifican con Wompi una transacción aprobada, y cada pago concede un único período.
- **Permisos acotados:** `super_admin` entra en `/opciones`, `/wompi/checkout`, `/estado` y `/conciliar` (`ROLES_CHECKOUT`), pero el plan lo fija el backend: siempre `suscripcion_sede` y solo para una sede del catálogo (`lib/sedes.ts`). Sin sede responde 400 y con una sede inexistente, 404. No puede iniciar pagos de `suscripcion_particular` ni de otros planes. Consulta y concilia los pagos de sede de cualquier sede del catálogo.
- **Admin y usuario particular sin cambios:** el admin sigue pagando solo las sedes que tiene asignadas (403 en las demás) y ve en su panel la vigencia que deja un pago del super_admin.
- **Retorno:** la página de resultado lleva al super_admin de vuelta a `/dashboard/reportes?categoria=membresias&gym=<sede>`.
- **Último pago de la sede:** `GET /api/pagos/opciones` incluye en cada opción de sede `ultimo_pago` (referencia, estado, fecha y si Wompi registró una transacción; nunca el id), que corresponde al último intento de Wompi de esa sede. Los simulados no cuentan. En Membresías, «Consultar último pago» concilia ese mismo intento con `POST /api/pagos/conciliar` y recarga la vigencia, sin crear otro pago. Sirve cuando el webhook no llega o Wompi no devuelve a JJ GYM, por ejemplo en local (`localhost` no admite `redirect-url`). Si la consulta responde pero Wompi aún no tiene una transacción, el bloque avisa «Wompi aún no registra una transacción para este intento. Si completaste el pago, consulta de nuevo antes de pagar otra vez». Si la consulta falla, el error se muestra aparte y se conservan el último aviso, el estado y la vigencia. Cuando la transacción aparece en una consulta posterior, la vigencia se extiende una sola vez: más consultas responden `no_necesaria` y el webhook tardío, `duplicado`. El admin ve el mismo dato en sus opciones.
- **Pagos de prueba y bases compartidas:** las vigencias de sede no distinguen ambiente, así que un pago de Sandbox aprobado renueva la sede igual que uno real. Para no cambiar la vigencia que ve todo el equipo, con una base compartida (Neon) solo admite pagos de prueba la sede designada en `WOMPI_SEDE_PRUEBAS`. Si no hay sede designada, ninguna sede los admite. Con una base local o la rama de ensayo autorizada, todas los admiten. La política se aplica en `/opciones` (las demás sedes salen no disponibles, con el motivo), en `POST /wompi/checkout` (403) y al aplicar una aprobación por webhook o conciliación (409, sin conceder vigencia). El backend registra la política al arrancar: `[pagos] Pagos de prueba de sede: …`.
- **Llaves de producción:** el arranque falla si alguna llave de Wompi no tiene el prefijo de Sandbox (`pub_test_`, `prv_test_`, `test_integrity_`, `test_events_`) o si `WOMPI_API_URL` apunta a `production.wompi.co`. Cada opción indica `ambiente: "test"`, y Membresías muestra «Pago de prueba · Sin cobro real» antes del botón «Pagar con Wompi».

## Simulación de pagos (solo backend, desarrollo o ensayo)

La interfaz ya no ofrece «Simular pago aprobado»: Reportes → Membresías paga con Wompi Sandbox. Los endpoints de simulación se conservan para pruebas automáticas y scripts de ensayo, con las mismas guardas.

- **Activación explícita:** `PAGOS_SIMULACION=true` en el backend. Sin esa variable `GET /api/pagos/simulacion` y `POST /api/pagos/simulacion/aprobar` responden 404. Con `NODE_ENV=production` y la variable activada, **el backend no arranca**.
- **Nunca contra una base compartida:** `DATABASE_URL` y `DIRECT_URL` deben ser una base local (`127.0.0.1`, `localhost` o `::1`) o la rama Neon de ensayo autorizada en `src/dev/ensayo.ts`. Con cualquier otra base, como las ramas compartidas de Neon, la simulación queda deshabilitada aunque la variable esté activada, y el backend lo avisa al arrancar: `PAGOS_SIMULACION=true ignorado: la base <host> es compartida`. Se comprobó arrancando contra la rama Neon del backend en modo solo lectura: el endpoint respondió 404 y no se escribió nada.
- **Permisos:** solo `super_admin`, en la ruta (`requireRole`) y en el servicio. `admin`, `usuario_particular` y `cliente` reciben 403 aunque llamen directamente al endpoint. La sede debe existir en el catálogo de sedes (`lib/sedes.ts`); si no, responde 404 «La sede no existe.».
- **Qué hace:** crea un intento de prueba con `proveedor = 'simulacion'`, referencia `sim-…`, el importe del catálogo, ambiente `test` y como pagador el super_admin. Lo aprueba con `aplicarTransaccionVerificada`, la misma lógica del webhook y la conciliación: `UPDATE` condicional y período de la sede en la misma transacción. Solo cambia la vigencia de la sede elegida.
- **Reprocesar:** `{ "referencia": "sim-…" }` vuelve a aprobar el mismo intento. Como ya está aprobado, responde `resultado: "duplicado"` y no suma otro mes.
- **Aislamiento:** un intento simulado no acepta transacciones de Wompi (el webhook responde 409) y no se concilia. Un intento real de Wompi no se puede reprocesar como simulación.

## Verificado en Sandbox (local) y pendiente con URL pública

Ensayo del 2026-11-29 con el frontend en `localhost:3000`, el backend en `localhost:4000`, una base PostgreSQL local aislada y llaves Sandbox (`pub_test_`/`prv_test_`):

- Desde Reportes → Membresías, como super_admin, «Pagar con Wompi» abrió `https://checkout.wompi.co/p/` en modo de pruebas con `amount-in-cents=60000000` COP ($600.000) y creó un intento `PENDIENTE` de Power Laureles.
- Cerrar el checkout sin pagar dejó el intento pendiente sin transacción. La página de resultado concilió con Wompi, mostró «Pago sin completar» y ninguna vigencia cambió.
- El mismo intento se pagó en Sandbox con la tarjeta de prueba aprobada (por la API de transacciones de Wompi). Hasta la verificación la vigencia no cambió. La conciliación de la página de resultado lo aprobó y concedió un único período a Power Laureles; El Poblado no cambió. Dos eventos `transaction.updated` firmados enviados al webhook local respondieron `duplicado`. El admin de la sede vio la vigencia nueva en su panel.

Pendiente, porque falta una URL pública HTTPS estable:

1. Que Wompi entregue por sí mismo el evento `transaction.updated` al webhook público (en local se envió un evento firmado equivalente).
2. Que el retorno automático a `/dashboard/pagos/resultado?referencia=…&id=…` funcione: Wompi rechaza `redirect-url` locales, así que en local se vuelve a mano y la página usa la referencia guardada en la pestaña.
3. Pagar desde el formulario del checkout con la tarjeta aprobada y con la rechazada (en local la aprobación se hizo por la API de Sandbox).

Hace falta configurar en el panel de Wompi Sandbox la URL de eventos `https://<dominio>/api/pagos/wompi/webhook` y definir `WOMPI_REDIRECT_URL` con el dominio público del frontend. Los dos dominios deben ser HTTPS y estables: los túneles rápidos se cayeron en pruebas anteriores. Los cobros reales (llaves `prod`) siguen deshabilitados.
