# Evidencias del TP 14

Registro del 23/12/2026 contra MongoDB Atlas, base `reservas_salas_u14`. Las cuentas y las reservas son ficticias. No incluye claves, cookies ni hashes.

## 1. Recorrido HTTP en Atlas

Salida de `node scripts/probar-tp14.js`. «API» y «web» son dos clientes con cookies separadas. En el paso de reinicio se detuvo el proceso de Node y se inició otro con el mismo secreto y la misma base.

```text
## Registro y login por API
- [API] POST /api/auth/registro -> 201
- [API] POST /api/auth/registro -> 409
- [API] POST /api/auth/registro -> 400
- [API] GET /api/auth/sesion -> 401
- [API] POST /api/auth/login -> 401
- [API] POST /api/auth/login -> 200
  Cookie reservas.sid con HttpOnly y SameSite=Lax.
- [API] GET /api/auth/sesion -> 200
  Devuelve solo id y email: estudiante@example.com

## Registro y login web, con otra sesión
- [web] GET /auth/registro -> 200
- [web] POST /auth/registro -> 201
- [web] GET /reservas/nueva -> 303 (Location: /auth/login)
- [web] POST /auth/login -> 303 (Location: /reservas)
- [web] GET /reservas -> 200
  El encabezado muestra el email y el botón Salir.

## Escrituras con sesión
- [sin sesión] GET /api/reservas/consulta?q=Ana+Conservada -> 200
- [web] POST /reservas -> 302 (Location: /reservas)
- [sin sesión] GET /api/reservas/consulta?q=Ana+Conservada -> 200
- [API] PATCH /api/reservas/6b2b6221700165d73ce158f8 -> 200
- [web] GET /reservas/6b2b6221700165d73ce158f8 -> 200
- [web] POST /reservas/6b2b6221700165d73ce158f8/estado -> 303 (Location: /reservas/6b2b6221700165d73ce158f8)
- [API] GET /api/reservas/6b2b6221700165d73ce158f8 -> 200
  El cambio de la API se ve en la web y al revés.
- [web] POST /reservas -> 302 (Location: /reservas)
- [sin sesión] GET /api/reservas/consulta?q=Bruno+Desechable -> 200
- [web] POST /reservas/6b2b6222700165d73ce15900/editar -> 303 (Location: /reservas/6b2b6222700165d73ce15900)
- [web] POST /reservas/6b2b6222700165d73ce15900/estado -> 303 (Location: /reservas/6b2b6222700165d73ce15900)
- [API] GET /api/reservas/6b2b6222700165d73ce15900 -> 200
- [web] POST /reservas/6b2b6222700165d73ce15900/eliminar -> 400
- [web] POST /reservas/6b2b6222700165d73ce15900/eliminar -> 303 (Location: /reservas)
- [API] GET /api/reservas/6b2b6222700165d73ce15900 -> 404
- [sin sesión] GET /api/reservas/consulta?q= -> 200

## Escrituras sin sesión
- [sin sesión] POST /api/reservas -> 401
- [sin sesión] PUT /api/reservas/6b2b6221700165d73ce158f8 -> 401
- [sin sesión] PATCH /api/reservas/6b2b6221700165d73ce158f8 -> 401
- [sin sesión] DELETE /api/reservas/6b2b6221700165d73ce158f8 -> 401
- [sin sesión] GET /reservas/nueva -> 303 (Location: /auth/login)
- [sin sesión] GET /reservas/6b2b6221700165d73ce158f8/editar -> 303 (Location: /auth/login)
- [sin sesión] GET /reservas/6b2b6221700165d73ce158f8/estado -> 303 (Location: /auth/login)
- [sin sesión] GET /reservas/6b2b6221700165d73ce158f8/eliminar -> 303 (Location: /auth/login)
- [sin sesión] POST /reservas -> 303 (Location: /auth/login)
- [sin sesión] POST /reservas/6b2b6221700165d73ce158f8/editar -> 303 (Location: /auth/login)
- [sin sesión] POST /reservas/6b2b6221700165d73ce158f8/estado -> 303 (Location: /auth/login)
- [sin sesión] POST /reservas/6b2b6221700165d73ce158f8/eliminar -> 303 (Location: /auth/login)
- [sin sesión] GET /api/reservas/6b2b6221700165d73ce158f8 -> 200
- [sin sesión] GET /api/reservas/consulta?q= -> 200
  La reserva y el total siguen iguales.

## Consultas públicas
- [sin sesión] GET /reservas?q=ana&sala=Sala+Norte&orden=personas-asc&limite=1&pagina=1 -> 200
- [sin sesión] GET /reservas/6b2b6221700165d73ce158f8 -> 200
- [sin sesión] GET /api/reservas/consulta?q=ana&sala=Sala+Norte&orden=personas-asc&limite=1&pagina=1 -> 200

## Validaciones con sesión
- [API] PATCH /api/reservas/6b2b6221700165d73ce158f8 -> 400
- [API] PATCH /api/reservas/ffffffffffffffffffffffff -> 404

## Reinicio y salida
Reiniciá el servidor y presioná Enter.
- [API] GET /api/auth/sesion -> 200
- [web] GET /reservas/nueva -> 200
  Las dos sesiones siguen vigentes después de reiniciar.
- [API] POST /api/auth/salir -> 204
- [API] GET /api/auth/sesion -> 401
- [web] GET /reservas/nueva -> 200
  Salir de la API no cierra la sesión web.
- [web] POST /auth/salir -> 303 (Location: /reservas)
- [web] GET /reservas/nueva -> 303 (Location: /auth/login)
- [API] POST /api/auth/login -> 200
- [API] POST /api/auth/salir -> 204
  La cuenta se conserva y permite volver a ingresar.

Todo correcto.
```

## 2. Navegador

Comprobado con el servicio en memoria de `tests/`.

| Acción | Resultado |
|---|---|
| Abrir el listado sin sesión | Se ven las reservas, sin acciones de escritura. |
| Abrir `/reservas/nueva` sin sesión | Lleva a `/auth/login`. |
| Registrar una cuenta | Confirmación con el email; la sesión no se inicia. |
| Ingresar con una clave incorrecta | 401, mensaje genérico y campo de clave vacío. |
| Ingresar con la clave correcta | Listado con el email, **Nueva reserva** y **Salir**. |
| Leer `document.cookie` | Vacío: la cookie es HttpOnly. |
| Pulsar **Salir** | Vuelve al listado y el estado de sesión responde 401. |
