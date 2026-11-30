---
status: done
---

# Modo oscuro y mensajes de error en el panel

Every panel action that can fail tells the admin what happened, and the panel gets a dark mode toggle.

## Specs

- **S1** User: "observe que al intentar elminar un servicio que se este ocupando no lo elimina pero no muestra ningun mensaje de error, simplemente no completa la operación, eso es algo que va a confundir al usuario, agrega un mensaje de error y verifica que mas acciones muestren sus respectivos mensajes".
- **S2** User: "Añade un boton para cambiar a modo oscuro el panel de administrador".

## Tasks

- [x] T1 (S1) Every action that writes (delete/activate service, save service, enroll client, delete client, save schedule, block/unblock day, cancel appointment, move/deliver/cancel order, register order) shows the API's error message inline when it fails, and nothing pretends it succeeded. Route: worker. Commit: c4a0aa8
- [x] T2 (S2) Dark mode toggle in the shell (sidebar and phone header), remembered across visits, first visit follows the system setting; every screen readable in dark (tokens in src/index.css). Route: worker after T1. Commit: 442b0f3

## Log

- **L1** User: "Añade un boton para cambiar a modo oscuro el panel de administrador, ademas observe que al intentar elminar un servicio que se este ocupando no lo elimina pero no muestra ningun mensaje de error, simplemente no completa la operación, eso es algo que va a confundir al usuario, agrega un mensaje de error y verifica que mas acciones muestren sus respectivos mensajes"
- **L2** Found: actions call the repository and `.then(reload)` with no rejection handling, so an API error (e.g. 409 service_in_use) is swallowed: CatalogListContainer.tsx:20-21 (activate, delete service), ServiceFormContainer.tsx:30, BlockedDaysContainer.tsx:15, DayAgendaContainer.tsx:23 (cancel, block, unblock), MyScheduleContainer.tsx:20, CalendarScreen.tsx:50 (order moves), NewOrderContainer.tsx:39. Already handled: EnrollmentFormContainer, ClientCard deletion.
- **L3** T1 in c4a0aa8: shared failureMessage + useActionFailure + ActionError; 15 action-error tests (RED 14 failing with no alert); 238 tests, tsc, oxlint, build.
- **L4** T2 in 442b0f3: data-theme tokens in src/index.css, toggle in shell and sign-in, saved in localStorage calm-theme, inline script avoids the white flash; 246 tests; parent checked a headless dark screenshot of sign-in. Open details: label and aria-pressed both change; two light-ink shadows remain (segment, switch knob); panel screens in dark not visually checked (need a session).
