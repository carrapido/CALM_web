# Pruebas de la API: casos, entradas y resultados

Cada fila es un caso representativo de un endpoint: qué se envía, qué debe responder y qué respondió al correr las pruebas automáticas. La columna **Prueba** dice dónde está, como `archivo › describe › it`, dentro de `backend/test/`. El contrato completo está en [`api.md`](api.md).

## Cómo se corrieron

```bash
npm --prefix backend test
```

Resultado observado (sin `TEST_DATABASE_URL`, así que las pruebas de SQL se saltan):

```text
 Test Files  10 passed | 1 skipped (11)
      Tests  305 passed | 50 skipped (355)
```

| Archivo | Pruebas | Qué cubre |
|---------|---------|-----------|
| `app.test.ts` | 34 | Salud, CORS (con la lista de orígenes), guardia de administradora, rutas inexistentes, middleware de errores (con el mensaje de cada restricción conocida), 413 y 415. |
| `request-log.test.ts` | 4 | Una línea por petición con método, ruta, código y tiempo, sin token ni cuerpo. |
| `services.test.ts` | 31 | Catálogo de servicios. |
| `clients.test.ts` | 50 | Clientes, hash del NIP y borrado de clientas. |
| `agenda.test.ts` | 45 | Horario, días bloqueados y citas. |
| `orders.test.ts` | 44 | Pedidos. |
| `client-app.test.ts` | 86 | API de la app de clientas (`/api/client/*`): guardia de la clienta, inicio de sesión, límite de intentos, lecturas, agendar, cancelar, «Voy en camino» y perfil. |
| `supabase-auth.test.ts` | 7 | Cómo se interpreta la respuesta de Supabase Auth al verificar un token. |
| `supabase-sessions.test.ts` | 3 | Cómo la API crea el usuario de Auth de una clienta y le abre una sesión (refresh token). |
| `database.test.ts` | 1 | Una conexión inactiva que se cae no tumba el servidor. |
| `repositories.sql.test.ts` | 48 | Los repositorios de SQL contra un Postgres desechable (ver [Repositorios contra Postgres](#repositorios-contra-postgres)). |

Las pruebas levantan la app de Express real (`createApp`) con `supertest`; solo cambian Supabase Auth y Postgres por repositorios en memoria (`backend/test/in-memory-*.ts`). Así comprueban rutas, validación, códigos y cuerpos JSON sin tocar la base real. Las pruebas de rechazo también comprueban que **no cambió nada** en los datos.

En la columna **Observado**, ✅ significa que la respuesta fue exactamente la esperada (código y cuerpo) en la corrida de arriba.

`TOKEN` = token de administradora; `TOKEN_CLIENTA` = token válido de alguien que no es administradora (en la app, el de una clienta ligada a `clients.user_id`).

## Generales y seguridad

| Caso | Entrada | Esperado | Observado | Prueba |
|------|---------|----------|-----------|--------|
| API viva | `GET /api/health` sin token | 200 `{"status":"ok"}` | ✅ 200 | app › GET /api/health › answers 200 without a token |
| CORS | `GET /api/health` con `Origin: https://evil.example` | Sin `Access-Control-Allow-Origin` para ese origen | ✅ | app › GET /api/health › lets only the panel origin read the answer |
| CORS con varios orígenes | `CORS_ORIGIN=http://localhost:5173, http://127.0.0.1:5173/`; `Origin: http://127.0.0.1:5173` y `Origin: http://localhost:4173` | El segundo origen recibe su `Access-Control-Allow-Origin`; el desconocido, ninguno | ✅ | app › GET /api/health › lets every origin listed in CORS_ORIGIN read the answer, and no other |
| Registro de peticiones | `GET /api/services` con `TOKEN`; `POST /api/services` con cuerpo | Una línea `GET /api/services 200 <n>ms`; sin el token ni el cuerpo | ✅ | request-log › The request log › logs one line with the method, path, status and time of each request; never logs the token or the body |
| Sin sesión | `GET /api/services` sin token | 401 `unauthenticated` | ✅ 401 | app › The admin guard on /api › answers 401 without a token |
| Token vencido | `Authorization: Bearer token-vencido` | 401 `unauthenticated` | ✅ 401 | app › The admin guard on /api › answers 401 for a token Supabase Auth rejects |
| No es administradora | `Bearer TOKEN_CLIENTA` | 403 `not_admin` | ✅ 403 | app › The admin guard on /api › answers 403 for a signed-in user who is not an admin |
| Ruta inexistente | `GET /api/no-existe` | 404 `No existe la ruta GET /api/no-existe.` | ✅ 404 | app › Unknown routes › answers 404 under /api for an admin |
| JSON roto | `POST /api/services` con `{"name": ` | 400 `invalid_input` | ✅ 400 | app › The error middleware › answers 400 for a body that is not JSON |
| Cuerpo enorme | 200 000 caracteres | 413 `body_too_large` | ✅ 413 | app › Bodies the API cannot take › answers 413 to a body over the limit |
| *Charset* no soportado | `Content-Type: application/json; charset=latin9` | 415 `unsupported_body` | ✅ 415 | app › Bodies the API cannot take › answers 415 to a charset it does not read |
| Falla la base | El repositorio lanza un error | 500 `unavailable`, sin detalles; el error va al log | ✅ 500 | app › The error middleware › answers 500 without the details and logs them |
| Supabase Auth caído | `identity` lanza error | 500 `unavailable` y no lee datos | ✅ 500 | app › The admin guard failures › answers 500 and touches nothing when Supabase Auth fails |
| Duplicado en Postgres | Error 23505 sin restricción conocida | 409 `conflict` | ✅ 409 | app › The error middleware › answers 409 when Postgres reports a duplicate (23505) |
| Registro en uso | Error 23503 sin restricción conocida | 409 `conflict` | ✅ 409 | app › The error middleware › answers 409 when Postgres reports a row still in use (23503) |
| Restricción desconocida | Error 23505 de `some_other_key` | 409 `conflict` | ✅ 409 | app › The error middleware › keeps the general 409 for a constraint it does not know |
| Nombre de servicio repetido | Error 23505 de `services_name_key` | 409 `service_name_taken` `Ya existe un servicio con ese nombre.` | ✅ 409 | app › The error middleware › answers 409 with its own message when Postgres 23505 names services_name_key |
| Celular repetido | Error 23505 de `clients_phone_key` | 409 `phone_taken` | ✅ 409 | app › The error middleware › answers 409 with its own message when Postgres 23505 names clients_phone_key |
| Folio activo repetido | Error 23505 de `orders_active_ticket_key` | 409 `ticket_taken` | ✅ 409 | app › The error middleware › answers 409 with its own message when Postgres 23505 names orders_active_ticket_key |
| Cita con dos pedidos | Error 23505 de `orders_appointment_id_key` | 409 `appointment_has_order` | ✅ 409 | app › The error middleware › answers 409 with its own message when Postgres 23505 names orders_appointment_id_key |
| Borrar cita con pedido | Error 23503 de `orders_appointment_id_fkey` | 409 `appointment_has_order` `Esta cita ya tiene un pedido; cancela o entrega el pedido primero.` | ✅ 409 | app › The error middleware › answers 409 with its own message when Postgres 23503 names orders_appointment_id_fkey |

## Servicios

| Caso | Entrada | Esperado | Observado | Prueba |
|------|---------|----------|-----------|--------|
| Listar | `GET /api/services` | 200 con los 2 servicios | ✅ 200 | services › GET /api/services › lists every service with its price, days and state |
| Agregar | `POST` `{"name":"Dobladillo","price":{"kind":"base","amountMxn":80},"estimatedDays":2}` | 201 con `id` e `isActive: true`; queda en la lista | ✅ 201 | services › POST /api/services › adds an active service and answers 201 with it |
| Días fuera de rango | `POST` con `estimatedDays: 31` | 400 `Los días estimados son un entero de 0 a 30.`; no agrega | ✅ 400 | services › POST /api/services › answers 400 for 31 estimated days and adds nothing |
| Nombre repetido | `POST` con `name: "Parche"` | 409 `service_name_taken`; no agrega | ✅ 409 | services › POST /api/services › answers 409 when the name is taken |
| Renombrar a uno existente | `PUT /api/services/3` con el nombre de otro | 409 `service_name_taken`; no cambia | ✅ 409 | services › PUT /api/services/:id › answers 409 when the new name belongs to another service and changes nothing |
| Editar | `PUT /api/services/3` con los 4 campos | 200 con el servicio nuevo | ✅ 200 | services › PUT /api/services/:id › replaces the service and answers 200 with it |
| Id inválido | `PUT /api/services/abc` | 400 `El identificador del servicio no es válido.` | ✅ 400 | services › PUT /api/services/:id › answers 400 for the id abc |
| No existe | `PUT /api/services/99` | 404 `El servicio no existe.` | ✅ 404 | services › PUT /api/services/:id › answers 404 for a service that does not exist |
| Eliminar | `DELETE /api/services/3` | 204 sin cuerpo | ✅ 204 | services › DELETE /api/services/:id › deletes the service and answers 204 |
| En uso | `DELETE /api/services/6` (lo usa una cita) | 409 `service_in_use`; no borra | ✅ 409 | services › DELETE /api/services/:id › answers 409 and keeps a service an appointment uses |
| No administradora | `POST`, `PUT`, `DELETE` con `TOKEN_CLIENTA` | 403 | ✅ 403 | app › The admin guard failures › answers 403 to a non-admin on every method |

## Clientes

| Caso | Entrada | Esperado | Observado | Prueba |
|------|---------|----------|-----------|--------|
| Listar sin hash | `GET /api/clients` | 200, sin `nipHash` | ✅ 200 | clients › GET /api/clients › lists every client and her access, never her NIP hash |
| Sin sesión / no admin | `GET` sin token y con `TOKEN_CLIENTA` | 401 y 403 `not_admin` | ✅ 401 / 403 | clients › GET /api/clients › answers 401 without a session and 403 to a non-admin |
| Alta | `POST` `{"name":"Marta Gil","phone":"9985551234","nip":"4321"}` | 201 `{"client":{…,"hasAppAccess":true}}` | ✅ 201 | clients › POST /api/clients › adds the client with app access and answers 201 with her |
| NIP con hash | La misma alta | Se guarda un hash argon2id, nunca `4321` | ✅ | clients › POST /api/clients › stores a hash of the NIP, never the NIP itself |
| Celular corto | `phone: "998555123"` | 400 `phone`; no agrega | ✅ 400 | clients › POST /api/clients › answers 400 for a 9-digit phone and adds nothing |
| NIP corto | `nip: "432"` | 400 `nip`; no agrega | ✅ 400 | clients › POST /api/clients › answers 400 for a 3-digit NIP and adds nothing |
| Celular ocupado | `phone` de otra clienta | 409 `phone_taken`; no agrega | ✅ 409 | clients › POST /api/clients › answers 409 when another client has the phone |
| Dar NIP | `PUT /api/clients/2/access` `{"phone":"9987654321","nip":"1111"}` | 200, `hasAppAccess: true` | ✅ 200 | clients › PUT /api/clients/:id/access › gives an existing client a NIP and answers 200 with her |
| Cambia celular de usuaria de la app | `PUT /api/clients/1/access` con celular nuevo | 200 y renombra su correo de Auth | ✅ 200 | clients › PUT /api/clients/:id/access › renames the auth email of an app user whose phone changes |
| No existe | `PUT /api/clients/99/access` | 404 `Ese cliente ya no existe.` | ✅ 404 | clients › PUT /api/clients/:id/access › answers 404 for a client that does not exist |
| Celular de otra | `PUT /api/clients/1/access` con el celular de la 2 | 409 `phone_taken`; no renombra | ✅ 409 | clients › PUT /api/clients/:id/access › answers 409 when another client has the phone, and renames nothing |
| Historial | `GET /api/clients/1/history` | 200 `{"appointments":2,"orders":1}` | ✅ 200 | clients › GET /api/clients/:id/history › answers how many appointments and orders she has |
| Historial: id inválido / no existe | `GET /api/clients/abc/history`, `GET /api/clients/99/history` | 400 `El identificador del cliente no es válido.`; 404 `Ese cliente ya no existe.` | ✅ 400 / 404 | clients › GET /api/clients/:id/history › answers 400 for the id %s; answers 404 for a client that does not exist |
| Historial sin sesión / no admin | Sin token y con `TOKEN_CLIENTA` | 401 y 403 `not_admin` | ✅ 401 / 403 | clients › GET /api/clients/:id/history › answers 401 without a session and 403 to a non-admin |
| Borrar | `DELETE /api/clients/1` (usa la app) | 204 sin cuerpo; ya no está en la lista ni tiene historial; la 2 sigue igual; se borra su usuario de Auth | ✅ 204 | clients › DELETE /api/clients/:id › deletes her with her history and her auth user, answers 204, and leaves the others |
| Borrar sin app | `DELETE /api/clients/2` | 204; no toca Supabase Auth | ✅ 204 | clients › DELETE /api/clients/:id › deletes a client who never signed in to the app without touching Supabase Auth |
| Auth no borra su usuario | `DELETE /api/clients/1` con Supabase Auth fallando | 500 `unavailable`; no se borra nada (ella y su historial siguen) | ✅ 500 | clients › DELETE /api/clients/:id › keeps her and answers 500 when Supabase Auth cannot delete her user, so a retry can finish |
| Borrar: no existe | `DELETE /api/clients/99` | 404 `Ese cliente ya no existe.`; no borra nada | ✅ 404 | clients › DELETE /api/clients/:id › answers 404 for a client that does not exist and deletes nothing |
| Borrar: id inválido | `DELETE /api/clients/abc` (y `0`, `-1`, `1.5`) | 400 `El identificador del cliente no es válido.`; no borra nada | ✅ 400 | clients › DELETE /api/clients/:id › answers 400 for the id %s and deletes nothing |
| Borrar sin sesión / no admin | Sin token y con `TOKEN_CLIENTA` | 401 y 403 `not_admin`; no borra nada | ✅ 401 / 403 | clients › DELETE /api/clients/:id › answers 401 without a session and 403 to a non-admin, and deletes nothing |

## Agenda: horario, días bloqueados y citas

| Caso | Entrada | Esperado | Observado | Prueba |
|------|---------|----------|-----------|--------|
| Sin sesión | `GET /api/schedule` sin token | 401 | ✅ 401 | agenda › the agenda routes › answer 401 without a session |
| Leer horario | `GET /api/schedule` | 200 con los 7 días | ✅ 200 | agenda › GET /api/schedule › answers the week the panel uses |
| Guardar horario | `PUT` `{"schedule":{…7 días…}}` | 200; guarda quién lo cambió | ✅ 200 | agenda › PUT /api/schedule › replaces the week, records the admin and answers 200 with it |
| Cierre antes de abrir | lunes `18:00`–`09:00` | 400 `La hora de cierre es posterior a la de apertura.`; no cambia | ✅ 400 | agenda › PUT /api/schedule › answers 400 for closing before opening and keeps the week |
| Falta un día | sin `sunday` | 400 `El horario trae los siete días…` | ✅ 400 | agenda › PUT /api/schedule › answers 400 for a missing weekday and keeps the week |
| Listar bloqueados | `GET /api/blocked-dates` | 200 en orden | ✅ 200 | agenda › GET /api/blocked-dates › lists the blocked days in order |
| Bloquear | `POST` `{"date":"2026-06-15"}` | 201 `{"date":"2026-06-15"}` | ✅ 201 | agenda › POST /api/blocked-dates › blocks the day for the admin and answers 201 |
| Fecha imposible | `{"date":"2026-02-30"}` | 400 `La fecha no es válida…`; no bloquea | ✅ 400 | agenda › POST /api/blocked-dates › answers 400 for a day that does not exist and blocks nothing |
| Desbloquear | `DELETE /api/blocked-dates/2026-06-10` | 204 | ✅ 204 | agenda › DELETE /api/blocked-dates/:date › unblocks the day and answers 204 |
| Citas de un rango | `GET /api/appointments?from=2026-06-01&to=2026-06-30` | 200 con 2 citas | ✅ 200 | agenda › GET /api/appointments › lists the appointments from one day to another, both included |
| Rango al revés | `?from=2026-06-30&to=2026-06-01` | 400 `Indica from y to…` | ✅ 400 | agenda › GET /api/appointments › answers 400 for from after to |
| Cancelar | `DELETE /api/appointments/0427?date=2026-06-03` | 204; solo esa cita | ✅ 204 | agenda › DELETE /api/appointments/:ticket › cancels only the appointment with that ticket on that date and answers 204 |
| Cita con pedido | `DELETE /api/appointments/0427?date=2026-06-03` (un pedido la usa) | 409 `appointment_has_order` `Esta cita ya tiene un pedido; cancela o entrega el pedido primero.`; no borra | ✅ 409 | agenda › DELETE /api/appointments/:ticket › answers 409 when an order already points to the appointment and keeps it |
| No existe | `DELETE /api/appointments/0427?date=2026-07-01` | 404 `No hay una cita con ese folio en esa fecha.` | ✅ 404 | agenda › DELETE /api/appointments/:ticket › answers 404 when that date has no appointment with that ticket |
| Folio inválido | `DELETE /api/appointments/427?date=…` | 400 `El folio es de 4 dígitos.` | ✅ 400 | agenda › DELETE /api/appointments/:ticket › answers 400 for the ticket 427 |

Cancelar una cita que ya tiene pedido responde 409 `appointment_has_order` porque Postgres rechaza el borrado (23503 de `orders_appointment_id_fkey`).

## Pedidos

| Caso | Entrada | Esperado | Observado | Prueba |
|------|---------|----------|-----------|--------|
| Sin sesión | `GET /api/orders` sin token | 401 `unauthenticated` | ✅ 401 | orders › GET /api/orders › answers 401 without a session token |
| Listar | `GET /api/orders` | 200 por fecha de entrega | ✅ 200 | orders › GET /api/orders › lists every order by delivery date with its client and appointment |
| Desde cita | `POST` con `appointment: {"date":"2026-05-15","time":"12:00"}` | 201, clienta de la cita | ✅ 201 | orders › POST /api/orders › adds an order from an appointment for its client and answers 201 with it |
| Mostrador | `POST` con `clientName: "  Carmen Díaz  "` | 201, nombre sin espacios | ✅ 201 | orders › POST /api/orders › adds a walk-in order for a new client, without spaces around her name |
| Folio inválido | `ticket: "123"` | 400 `ticket`; no agrega | ✅ 400 | orders › POST /api/orders › answers 400 for a 3-digit ticket and adds nothing |
| Fecha imposible | `deliveryDate: "2026-02-30"` | 400 `deliveryDate`; no agrega | ✅ 400 | orders › POST /api/orders › answers 400 for a delivery date that does not exist and adds nothing |
| Cita inexistente | `appointment` a las `13:00` | 404 `No hay una cita en esa fecha y hora.` | ✅ 404 | orders › POST /api/orders › answers 404 when no appointment is at that date and time, and adds nothing |
| Folio activo | `ticket: "1290"` (pedido listo) | 409 `ticket_taken`; no agrega | ✅ 409 | orders › POST /api/orders › answers 409 when an active order holds the ticket, and adds nothing |
| Cita con pedido | `appointment` de Ana | 409 `appointment_has_order`; no agrega | ✅ 409 | orders › POST /api/orders › answers 409 when the appointment already has an order, and adds nothing |
| Actualizar | `PUT /api/orders/1290` con `status: "ready"` | 200 con los cambios | ✅ 200 | orders › PUT /api/orders/:ticket › changes the active order with that ticket and answers 200 with it |
| Pedido terminado | `PUT /api/orders/7777` (cancelado) | 404 `No hay un pedido activo con ese folio.` | ✅ 404 | orders › PUT /api/orders/:ticket › answers 404 when only a finished order holds the ticket, and changes nothing |
| Estado inválido | `status: "Listo"` | 400 `status`; no cambia | ✅ 400 | orders › PUT /api/orders/:ticket › answers 400 for an unknown status and changes nothing |

## App de clientas (`/api/client`)

Las pruebas de `client-app.test.ts` usan tres clientas en memoria: Rosa (NIP `1234`, ya usa la app), Lucía (NIP `4321`, nunca ha entrado) y Carmen (sin NIP). El reloj de prueba marca el 2026-12-01 a las 10:00 en Cancún. Las filas de aislamiento con «SQL» corren contra Postgres en `repositories.sql.test.ts`.

| Caso | Entrada | Esperado | Observado | Prueba |
|------|---------|----------|-----------|--------|
| Sin token | `GET /api/client/profile`, `PUT /api/client/profile`, `GET /api/client/orders`, `DELETE /api/client/appointments/0815`, `POST /api/client/orders/1290/on-my-way` sin token | 401 `signed_out` | ✅ 401 | client-app › The client guard on /api/client › answers %s %s with 401 signed_out without a token |
| Token vencido | Las mismas cinco rutas con `Bearer token-vencido` | 401 `signed_out` | ✅ 401 | client-app › The client guard on /api/client › answers %s %s with 401 signed_out to a token Supabase rejects |
| La administradora no es clienta | Las mismas cinco rutas con `TOKEN` | 401 `signed_out` | ✅ 401 | client-app › The client guard on /api/client › answers %s %s with 401 signed_out to an admin, who is not a client |
| La clienta no entra al panel | `GET /api/services` con `TOKEN_CLIENTA` | 403 `not_admin` | ✅ 403 | client-app › The client guard on /api/client › keeps the admin routes closed to a client token |
| Ruta inexistente | `GET /api/client/nada` | 404 `not_found` | ✅ 404 | client-app › The client guard on /api/client › answers 404 for an unknown client route instead of the admin guard |
| Entrar | `POST /api/client/sign-in` `{"phone":"998 123-4567","nip":"1234"}` | 200 `{refreshToken, client}`; borra sus intentos | ✅ 200 | client-app › POST /api/client/sign-in › answers a refresh token and her data for the right NIP, and clears her checks |
| Primera vez | Lucía con `4321` | 200; crea `9987654321@clients.calm.app` y lo liga | ✅ 200 | client-app › POST /api/client/sign-in › creates and links her auth user on her first sign-in |
| NIP incorrecto / celular desconocido / sin NIP | `nip: "0000"` | 401 `rejected` idéntico en los tres; cuenta un intento | ✅ 401 | client-app › POST /api/client/sign-in › answers 401 rejected the same way for %s and counts the check |
| Celular corto | `phone: "998123456"` | 400 `phone`; no cuenta intento | ✅ 400 | client-app › POST /api/client/sign-in › answers 400 for %s without counting a check |
| Cinco intentos | 5 veces `0000` y luego `1234` | 429 `throttled` aun con el NIP correcto | ✅ 429 | client-app › POST /api/client/sign-in › answers 429 after five checks, even for the right NIP |
| Supabase no abre la sesión | NIP correcto, Supabase no genera el enlace | 500 `unavailable`; no borra sus intentos | ✅ 500 | client-app › POST /api/client/sign-in › answers 500 and keeps her checks when Supabase mints no session |
| Catálogo sin sesión | `GET /api/client/services` | 200 con los activos | ✅ 200 | client-app › The public client reads › lists the active services without a token |
| Calendario sin sesión | `GET /api/client/booking-calendar` | 200 `{today, now, weekly, blocked, booked}` | ✅ 200 | client-app › The public client reads › answers the booking calendar without a token |
| Perfil | `GET /api/client/profile` con `TOKEN_CLIENTA` | 200 `{name, phone}` | ✅ 200 | client-app › The signed-in client reads › answers her name and phone |
| Solo sus pedidos | `GET /api/client/orders` con otra clienta en la base | 200 solo con lo de Rosa | ✅ 200 | client-app › The signed-in client reads › answers her own orders and appointments only |
| Agendar con sesión | `POST /api/client/appointments` `{"serviceIds":[1,2],"urgent":false,"date":"2026-12-02","time":"10:00"}` | 201 con folio, total 200 del catálogo y sin `refreshToken` | ✅ 201 | client-app › POST /api/client/appointments › books for the signed-in client with the catalog total and no refresh token |
| Prenda urgente | `serviceIds: [1]`, `urgent: true` | 201, servicios 1 y 7, total 180 | ✅ 201 | client-app › POST /api/client/appointments › adds the urgent charge to an urgent garment |
| Agendar con contacto nuevo | `contact: {"name":"  Marta Gil ","phone":"998 555 1234","nip":"4321"}` sin token | 201 con `refreshToken`; crea a Marta con su NIP en argon2id | ✅ 201 | client-app › POST /api/client/appointments › with a contact › creates the client of a new phone with her NIP and answers a refresh token |
| Datos inválidos | `serviceIds: []`, `date: "2026-02-30"`, `time: "10:15"`, contacto sin nombre, etc. | 400 con el campo; no agenda | ✅ 400 | client-app › POST /api/client/appointments › answers 400 for %s and books nothing |
| Sin sesión ni contacto | Sin token y con `TOKEN` | 401 `signed_out`; no agenda | ✅ 401 | client-app › POST /api/client/appointments › answers 401 signed_out without a contact %s |
| NIP incorrecto del contacto | Celular de Rosa con `0000` | 401 `rejected`; cuenta un intento; no agenda | ✅ 401 | client-app › POST /api/client/appointments › with a contact › answers 401 rejected for a wrong NIP, counts the check and books nothing |
| Servicio no disponible | `serviceIds: [1, 6]` (el 6 está inactivo) | 409 `service_unavailable`; no agenda | ✅ 409 | client-app › POST /api/client/appointments › answers 409 service_unavailable for %s and books nothing |
| Fuera de la ventana | Ayer, hoy a la hora actual, a 63 días | 409 `slot_taken`; no agenda | ✅ 409 | client-app › POST /api/client/appointments › answers 409 slot_taken for %s |
| Horario ocupado | Espacio cerrado, o que alguien toma antes del `insert` | 409 `slot_taken`; no agenda | ✅ 409 | client-app › POST /api/client/appointments › answers 409 slot_taken for %s |
| Celular sin NIP | Contacto con el celular de Carmen | 409 `phone_without_nip`; no cuenta intento | ✅ 409 | client-app › POST /api/client/appointments › with a contact › answers 409 phone_without_nip for a phone with no NIP, without counting a check |
| Celular bloqueado | Contacto de Rosa con su celular bloqueado | 429 `throttled`; no agenda | ✅ 429 | client-app › POST /api/client/appointments › with a contact › answers 429 while her phone is locked out |
| Cancelar | `DELETE /api/client/appointments/0815` (suya, a más de 24 h) | 204 | ✅ 204 | client-app › DELETE /api/client/appointments/:ticket › cancels her appointment and answers 204 |
| Cancelar la de otra | El `0815` es de Lucía | 409 `appointment_not_cancellable`; no borra | ✅ 409 | client-app › DELETE /api/client/appointments/:ticket › answers 409 appointment_not_cancellable for %s |
| Voy en camino | `POST /api/client/orders/1290/on-my-way` (suyo, listo) | 204; pasa a `onTheWay` | ✅ 204 | client-app › POST /api/client/orders/:ticket/on-my-way › marks her ready order on the way and answers 204 |
| Pedido no listo o de otra | `1290` sin estar listo, o listo pero de Lucía | 409 `order_not_ready`; no cambia | ✅ 409 | client-app › POST /api/client/orders/:ticket/on-my-way › answers 409 order_not_ready for %s |
| Cambiar celular | `PUT /api/client/profile` `{"phone":"998 999-0000","currentNip":"1234"}` | 200; renombra su correo de Auth; borra sus intentos | ✅ 200 | client-app › PUT /api/client/profile › changes her phone after checking her current NIP, renames her auth email and clears her checks |
| Celular nuevo sin NIP | `{"phone":"9989990000"}` | 400 `current_nip` `Escribe tu NIP actual para cambiar tu celular.`; no cuenta intento; no cambia ni renombra | ✅ 400 | client-app › PUT /api/client/profile › answers 400 current_nip for a new phone without her current NIP, without a check, and changes nothing |
| Celular nuevo con NIP incorrecto | `{"phone":"9989990000","currentNip":"0000"}` | 401 `current_nip`; cuenta un intento; no cambia ni renombra | ✅ 401 | client-app › PUT /api/client/profile › answers 401 current_nip for a new phone with a wrong NIP, counts the check and changes nothing |
| Celular nuevo con su celular bloqueado | `{"phone":"9989990000","currentNip":"1234"}` con su celular bloqueado | 429 `throttled`; no cambia ni renombra | ✅ 429 | client-app › PUT /api/client/profile › answers 429 for a new phone while her current phone is locked out, and changes nothing |
| Celular y NIP juntos | `{"phone":"9989990000","currentNip":"1234","newNip":"5678"}` con cuatro intentos ya contados | 200; un solo intento cubre los dos cambios | ✅ 200 | client-app › PUT /api/client/profile › changes her phone and her NIP with a single check of the current one |
| Celular de otra | `{"phone":"9987654321","currentNip":"1234"}` | 409 `phone_taken`; no cambia ni renombra | ✅ 409 | client-app › PUT /api/client/profile › answers 409 phone_taken for another client's phone and changes nothing |
| Celular corto | `{"phone":"99812"}` | 400 `phone` | ✅ 400 | client-app › PUT /api/client/profile › answers 400 phone for a short phone |
| Cambiar NIP | `{"phone":"9981234567","currentNip":"1234","newNip":"5678"}` | 200; guarda el hash de `5678` | ✅ 200 | client-app › PUT /api/client/profile › stores a new NIP after checking the current one, and clears her checks |
| NIP actual incorrecto | `currentNip: "0000"` | 401 `current_nip`; cuenta un intento; no cambia | ✅ 401 | client-app › PUT /api/client/profile › answers 401 current_nip for a wrong current NIP, counts the check and keeps her NIP |
| NIP nuevo inválido | `newNip: "56"` o igual al actual | 400 `new_nip`; no cambia | ✅ 400 | client-app › PUT /api/client/profile › answers 400 new_nip for %s and keeps her NIP |
| Perfil con celular bloqueado | Cambiar NIP con su celular bloqueado | 429 `throttled` | ✅ 429 | client-app › PUT /api/client/profile › answers 429 while her current phone is locked out |
| Aislamiento SQL: cancelar | Dos clientas con el folio `4100` | Solo se borra la de quien cancela | ✅ | repositories.sql › client app isolation and parity › cancels only her appointment when another client has the same ticket |
| Aislamiento SQL: voy en camino | Rosa avisa por el pedido listo `4200` de Lucía | `false`; sigue `ready` | ✅ | repositories.sql › client app isolation and parity › refuses to mark another client's ready order on the way and leaves it ready |
| Aislamiento SQL: pedidos | Pedidos de Rosa y de un id que no existe | Solo `3388` y `1290`; vacío para el otro | ✅ | repositories.sql › client app isolation and parity › reads only the orders and appointments of the client asking |
| SQL: `claim_nip_attempt` | Seis llamadas con el celular de Ana | `true` cinco veces y luego `false`; bloqueo de 15 minutos solo en ese celular | ✅ | repositories.sql › client app isolation and parity › claims five NIP checks with claim_nip_attempt, locks the sixth for 15 minutes, and only that phone |
| SQL: agendar | Una cita con los servicios 1, 2 y 7; luego otra clienta en el mismo espacio | La cita con sus tres servicios; la segunda da `slotTaken` y los conteos no cambian | ✅ | repositories.sql › client app isolation and parity › books the appointment with every service, and a second booking of the slot is slotTaken and changes nothing |

## Repositorios contra Postgres

`backend/test/repositories.sql.test.ts` corre el SQL de cada repositorio contra un Postgres real. Antes de cada prueba borra los esquemas `public`, `private` y `auth`, carga `database/schema.sql`, crea una administradora de prueba y carga `database/seed.sql`; las fechas las pide a la base, porque el seed las calcula desde `current_date`. Solo corre con `TEST_DATABASE_URL` (nunca lee `DATABASE_URL`), así que la base debe ser desechable. Cómo correrlo: [README](../README.md#pruebas-contra-una-base-de-datos-desechable).

Resultado observado contra `postgres:17-alpine` en Docker:

```text
 Test Files  1 passed (1)
      Tests  50 passed (50)
```

| Repositorio | Caso | Esperado | Observado |
|-------------|------|----------|-----------|
| admins | La administradora de prueba y otro id | `true` y `false` | ✅ |
| services | Agregar «Bordado» | Activo, con id `8`, queda en la lista | ✅ |
| services | Editar el 3 y uno que no existe | El 3 cambia; `null` para el 99 | ✅ |
| services | Borrar el 5 (lo usa una cita), el 6 y el 99 | `inUse`, `deleted`, `notFound`; el 5 sigue | ✅ |
| services | Agregar «Parche» otra vez | 23505 de `services_name_key`; siguen 7 servicios | ✅ |
| clients | Alta con celular nuevo | `hasAppAccess: true`; se borra el bloqueo de ese celular, no el de otro | ✅ |
| clients | Alta con el celular de Ana | `phoneTaken`; siguen 6 clientes | ✅ |
| clients | Dar NIP a Rosa con celular nuevo | Cambia su celular; se borran los bloqueos del viejo y del nuevo | ✅ |
| clients | Usuaria de la app cambia de celular | Devuelve su usuario de Auth para renombrarlo | ✅ |
| clients | Dar NIP con un celular ocupado | `phoneTaken`; ni la clienta ni sus intentos cambian | ✅ |
| clients | Cliente 99 | `notFound` | ✅ |
| clients | Historial de Ana, de Carmen y del 99 | `{1 cita, 2 pedidos}`, `{0 citas, 1 pedido}`, `notFound` | ✅ |
| clients (borrar) | Borrar a Ana, ligada a un usuario de Auth y con su celular bloqueado | Devuelve su usuario de Auth; quedan 5 clientes, 4 citas, 5 servicios de cita, 4 pedidos y solo el bloqueo de Rosa; el historial de Rosa no cambia | ✅ |
| clients (borrar) | Borrar a Carmen (sin celular) | Sin usuario de Auth; se va su pedido | ✅ |
| clients (borrar) | Borrar al 99 | `notFound`; ningún conteo cambia | ✅ |
| clients (borrar) | Borrar a Lucía cuando un pedido de Marta apunta a su cita | 23503 de `orders_appointment_id_fkey` a mitad de la transacción; ningún conteo cambia y su bloqueo sigue | ✅ |
| agenda | Leer y guardar la semana | La del seed; luego la nueva | ✅ |
| agenda | Semana con un día que cierra antes de abrir | 23514; los siete días siguen como estaban | ✅ |
| agenda | Bloquear el mismo día dos veces y desbloquearlo | Aparece una vez; luego ya no | ✅ |
| agenda | Citas de hace 2 días a dentro de 2 | `0427`, `0815`, `1503` en orden, con servicios y total | ✅ |
| agenda | Cancelar `0815` de mañana con otra `0815` más adelante | Solo se borra la de mañana; cancelarla otra vez da `false` | ✅ |
| agenda | Cancelar `0427` (tiene pedido) | 23503 de `orders_appointment_id_fkey`; la cita sigue | ✅ |
| orders | Pedido desde la cita de mañana | Clienta de la cita y la cita en el pedido | ✅ |
| orders | Hora sin cita y cita que ya tiene pedido | `appointmentNotFound` y `appointmentHasOrder`; siguen 6 pedidos | ✅ |
| orders | Mostrador con celular nuevo | Crea la clienta | ✅ |
| orders | Mostrador con el celular de Rosa | Usa a Rosa; siguen 6 clientes | ✅ |
| orders | Folio `5310` activo con clienta nueva | `ticketTaken`; no queda clienta huérfana | ✅ |
| orders | Precio negativo con clienta nueva | 23514; no queda clienta ni pedido | ✅ |
| orders | Actualizar `1290` y el entregado `3388` | El primero cambia; el segundo da `null` y queda igual | ✅ |
| client app | Seis revisiones de NIP del celular de Ana y luego borrar sus intentos | Cinco `true` y un `false`; después de borrar, `true` | ✅ |
| client app | Credenciales del celular de Ana y de uno desconocido | Ana con el hash del NIP `1234` del seed; `null` | ✅ |
| client app | Ligar su usuario de Auth | Antes `null`; después la encuentra por ese usuario; la administradora no | ✅ |
| client app | Usuario de Auth huérfano | Solo el de ella y solo mientras no está ligado | ✅ |
| client app | Servicios activos | Por id, sin el 6 (inactivo), con el cargo urgente | ✅ |
| client app | `booking_calendar()` | Hoy de Cancún, siete días, el día bloqueado y la cita de mañana | ✅ |
| client app | Pedidos y citas de Ana | Por fecha de entrega; la cita con sus servicios y `hasOrder` | ✅ |
| client app | Espacio abierto | Solo dentro del horario, en día abierto, no bloqueado y libre | ✅ |
| client app | Agendar | Folio libre de 4 dígitos; la cita con sus servicios | ✅ |
| client app | Agendar un espacio ocupado | `slotTaken`; no queda nada | ✅ |
| client app | Un servicio que no existe | 23503; no queda la cita | ✅ |
| client app | Cancelar | Solo la suya, a más de 24 h y sin pedido | ✅ |
| client app | Voy en camino | Solo su pedido listo | ✅ |
| client app | Cambiar celular y NIP | Celular ocupado `phoneTaken`; conserva o reemplaza el NIP | ✅ |
| client app (aislamiento) | Las cinco filas «SQL» de [App de clientas](#app-de-clientas-apiclient) | Ver arriba | ✅ |

## Panel: una acción que falla

Cada acción del panel que guarda algo muestra, junto a ella y con `role="alert"`, el mensaje de la API o, si el servidor no responde, «No pudimos conectar con el servidor. Revisa que la API esté encendida.». Nada aparenta que se guardó: no cierra el formulario, no muestra el aviso de terminado y conserva lo que la administradora escribió o eligió. El mensaje se quita cuando lo intenta de nuevo o cambia algo. Las pruebas están en `src/test/action-errors.test.tsx`; usan los repositorios en memoria con la llamada de escritura rechazada una vez.

```bash
npx vitest run src/test/action-errors.test.tsx
```

| Caso | Entrada | Esperado | Observado | Prueba |
|------|---------|----------|-----------|--------|
| Eliminar un servicio en uso | «Sí, eliminar» en Bordado; la API responde 409 `service_in_use` | En la tarjeta: `No se puede eliminar porque hay citas que usan este servicio. Desactívalo para ocultarlo a los clientes.`; Bordado sigue; al reintentar se elimina y el mensaje se va | ✅ | action-errors › A catálogo action that fails › says why a service an appointment uses was not deleted, and deletes it on a retry that works |
| Desactivar un servicio sin conexión | «Sí, desactivar» en Ajuste de cintura; `fetch` falla | En la tarjeta: «No pudimos conectar…»; sigue en activos | ✅ | action-errors › A catálogo action that fails › keeps a service active and says so when deactivating it fails |
| Activar de nuevo un servicio borrado | «Activar de nuevo» en Bordado; 404 `El servicio no existe.` | En la tarjeta: `El servicio no existe.`; sigue en desactivados | ✅ | action-errors › A catálogo action that fails › keeps a service deactivated and says so when activating it again fails |
| Guardar un servicio sin conexión | Nuevo servicio «Botones», $30; `fetch` falla | «No pudimos conectar…» en el formulario; sigue abierto con «Botones»; al escribir, el mensaje se va | ✅ | action-errors › A catálogo action that fails › keeps the service form and what she typed when saving fails, until she changes it |
| Borrar una clienta sin conexión | «Borrar cliente» en Rosa; `fetch` falla | En la tarjeta: «No pudimos conectar…»; sin aviso de borrado; siguen 3 clientes | ✅ | action-errors › A client action that fails › says the server is unreachable and keeps her when deleting her fails |
| Cancelar una cita con pedido (día) | «Sí, cancelar la cita» de María; 409 `appointment_has_order` | En el detalle: `Esta cita ya tiene un pedido; cancela o entrega el pedido primero.`; María sigue a las 10:30 | ✅ | action-errors › An agenda action that fails › keeps the appointment and says why when cancelling it fails |
| Cancelar una cita desde el mes | «Sí, cancelar la cita» desde su chip; `fetch` falla | En el detalle: «No pudimos conectar…»; el chip sigue | ✅ | action-errors › An agenda action that fails › keeps the appointment and says why when cancelling it from its month chip fails |
| Bloquear un día sin conexión | «Sí, bloquear el día» el martes 27; `fetch` falla | Junto a la confirmación: «No pudimos conectar…»; el día no aparece bloqueado | ✅ | action-errors › An agenda action that fails › keeps the day open and says why when blocking it fails |
| Desbloquear un día desde la agenda | «Desbloquear día» el sábado 24 bloqueado; `fetch` falla | Bajo el botón: «No pudimos conectar…»; sigue «Día bloqueado» | ✅ | action-errors › An agenda action that fails › keeps the day blocked and says why when unblocking it from the day fails |
| Desbloquear un día desde Mi horario | «Desbloquear el martes 27 de octubre»; `fetch` falla | En «Días que no abres»: «No pudimos conectar…»; el día sigue en la lista | ✅ | action-errors › An agenda action that fails › keeps the day in the blocked list and says why when unblocking it from Mi horario fails |
| Guardar el horario sin conexión | Sábado cierra a las 14:00, «Guardar horario»; `fetch` falla | «No pudimos conectar…»; sigue en Mi horario con 14:00; al cambiar una hora, el mensaje se va | ✅ | action-errors › An agenda action that fails › keeps Mi horario and her new hours when saving fails, until she changes them |
| Avanzar un pedido terminado en otro lado | «Empezar a trabajar» en Lucía; 404 `No hay un pedido activo con ese folio.` | En el detalle: ese mensaje; sigue en «Recibido» | ✅ | action-errors › An order action that fails › keeps the order on its step and says why when moving it forward fails |
| Entregar un pedido sin conexión | «Sí, entregar el pedido» de Carlos; `fetch` falla | En el detalle: «No pudimos conectar…»; sin aviso de entregado; el chip sigue | ✅ | action-errors › An order action that fails › keeps the order open and says why when delivering it fails |
| Cancelar un pedido sin conexión | «Sí, cancelar el pedido» de Lucía; `fetch` falla | En el detalle: «No pudimos conectar…»; sin aviso de cancelado; el chip sigue | ✅ | action-errors › An order action that fails › keeps the order and says why when cancelling it fails |
| Registrar un pedido de una cita que ya tiene uno | Pedido de María, $280, entrega 27; 409 `appointment_has_order` | En la hoja: ese mensaje; no pasa a «Pedido registrado»; conserva $280; al escribir, el mensaje se va | ✅ | action-errors › An order action that fails › keeps the new order sheet and what she typed when registering fails, until she changes it |

Dar de alta o dar NIP a una clienta ya mostraba el rechazo de la API junto al campo o arriba de los botones (`src/test/clients.test.tsx`).

## Evidencia para la demostración en vivo

Las pruebas de la API usan datos en memoria y las de repositorios una base desechable. Para mostrar que los datos **persisten en Postgres** y que los errores llegan a la pantalla, sigue estos pasos con la API y el panel corriendo (ver [README](../README.md)) y la base con `database/seed.sql`. Toma una captura en cada paso marcado con 📸.

### Persistencia

1. Entra al panel como administradora. 📸 la Agenda con las citas del seed.
2. En **Catálogo**, agrega «Botones» a $30, 1 día. 📸 el servicio en la lista.
3. Recarga la página (F5). El servicio sigue ahí. 📸.
4. En Supabase (SQL Editor) corre `select id, name, base_price_mxn from services order by id;`. 📸 la fila nueva.
5. En **Agenda**, registra un pedido de mostrador. Cámbialo a «Listo para entrega». Recarga. 📸 el pedido con su estado.
6. Corre `select ticket, status from orders order by id desc limit 3;`. 📸.

### Errores

1. **409 servicio en uso:** «Arreglo de vestido de novia» (id 5) lo usa una cita del seed. `curl -i -X DELETE -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/services/5`. 📸 `409` y `service_in_use`.
2. **409 celular ocupado:** en **Clientes**, da de alta a alguien con el celular `9980000002` (es de Rosa Pérez en el seed). 📸 «Ese celular ya es de otro cliente.».
3. **401 sin sesión:** en una terminal, `curl -i http://localhost:3000/api/services`. 📸 `401` y `{"error":"Inicia sesión para continuar.","code":"unauthenticated"}`.
4. **404 ruta:** `curl -i -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/no-existe`. 📸.
5. **400 validación:** `curl -i -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"name":"","price":{"kind":"base","amountMxn":10},"estimatedDays":1}' http://localhost:3000/api/services`. 📸.
6. **Servicio caído:** detén la API (Ctrl+C) y recarga el panel. 📸 lo que muestra el panel al no poder leer los datos.

Guarda las capturas en `docs/evidencias/` con el número del paso en el nombre.
