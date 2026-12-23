# TP 14 - Reservas con autenticación y sesiones

Continuación del TP 13. Se agregan registro de usuarios, inicio y cierre de sesión, y protección de todas las escrituras en la web y en la API. Las consultas siguen siendo públicas. En esta unidad cualquier usuario con sesión puede modificar cualquier reserva.

## Instalación

Requiere Node.js 22 o superior y una base en MongoDB Atlas Free (base `reservas_salas_u14`).

1. Copiar `.env.example` como `.env`.
2. Generar un secreto y pegarlo en `SESSION_SECRET`:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

3. Completar `MONGODB_URI` con los datos propios.
4. Ejecutar:

```bash
npm ci
npm run check
node --env-file=.env scripts/comprobar-conexion.js
node --env-file=.env src/index.js
```

5. Abrir `http://localhost:3000`.

`npm run check` revisa formato, lint y pruebas automáticas. Las pruebas usan memoria y no tocan la base.

### Variables

| Variable | Uso |
|---|---|
| `PORT` | Puerto local. Predeterminado: 3000. |
| `NODE_ENV` | `development` en local (HTTP). Con `production` la cookie exige HTTPS. |
| `MONGODB_URI` | Conexión privada a Atlas. |
| `SESSION_SECRET` | Firma las cookies. Mínimo 32 caracteres. Debe mantenerse igual entre reinicios: si cambia, las sesiones abiertas dejan de valer. |

`.env` está excluido de Git.

### Dependencias agregadas

`bcryptjs` 3.0.3, `express-session` 1.18.2 y `connect-mongo` 5.1.0. Se quitó la dependencia directa `mongodb` 7: el proyecto no la importaba y `connect-mongo` 5.1.0 requiere una versión anterior a la 7. Mongoose incluye la suya.

## Rutas

| Función | Web | API |
|---|---|---|
| Registro | GET y POST `/auth/registro` | POST `/api/auth/registro` |
| Login | GET y POST `/auth/login` | POST `/api/auth/login` |
| Estado de sesión | Email y acciones en el encabezado | GET `/api/auth/sesion` |
| Salir | POST `/auth/salir` | POST `/api/auth/salir` |
| Consultas públicas | GET `/reservas`, `/reservas/:id` | GET `/api/reservas`, `/api/reservas/consulta`, `/api/reservas/:id` |
| Escrituras protegidas | GET y POST de alta, edición, estado y eliminación | POST, PUT, PATCH y DELETE de `/api/reservas` |

Sin sesión, una escritura responde 401 JSON en la API y 303 a `/auth/login` en la web. La operación no se ejecuta y el formulario pendiente no se reenvía al ingresar: hay que volver a enviarlo.

## Cuentas

- El cuerpo admite solamente `email` y `clave`, como texto.
- El email se guarda sin espacios exteriores y en minúsculas. La clave no se modifica.
- La clave debe tener al menos 12 caracteres y hasta 72 bytes, que es lo que procesa bcrypt.
- Las respuestas incluyen solo `id` y `email`.

| Caso | Código |
|---|---|
| Registro correcto | 201 |
| Datos con formato inválido (registro o login) | 400 |
| Email o clave incorrectos | 401, con el mismo mensaje en los dos casos |
| Email ya registrado | 409 |
| Login correcto | 200 en la API, 303 a `/reservas` en la web |
| Salida | 204 en la API, 303 a `/reservas` en la web |

## Sesiones

- Se guardan en la colección `sesiones`, con el cliente que Mongoose ya conectó.
- Al ingresar se regenera la sesión, se guarda el usuario público y se espera el guardado antes de responder.
- La cookie `reservas.sid` es HttpOnly, SameSite Lax y dura una hora. Es Secure solo en producción.
- `exigirSesion` se aplica antes de las validaciones y de los controladores. Ocultar los enlaces es solo una ayuda visual.
- El navegador y Postman guardan sus cookies por separado: cada uno puede tener una sesión distinta, o ninguna.

CSRF, límite de intentos y propiedad de las reservas corresponden a la unidad 15. Este avance es para uso local.

## Explicar lo que se comprobó

### ¿Qué se guarda en usuarios y en sesiones?

En `usuarios` quedan el email y el hash de la clave; la clave original no se guarda. En `sesiones` queda cada sesión abierta, con su vencimiento y el `id` y el email de quien ingresó.

### ¿Por qué no comparamos dos hashes nuevos?

Porque bcrypt agrega un valor al azar (sal) en cada hash: dos hashes de la misma clave salen distintos y nunca coincidirían. `bcrypt.compare` toma la sal del hash guardado y repite el cálculo con ella.

### ¿Qué envía la cookie?

Solo el identificador de la sesión, firmado con `SESSION_SECRET`. No lleva el email ni la clave: con ese identificador el servidor busca los datos en `sesiones`.

### ¿Por qué registrar no inicia sesión?

Porque son dos pasos separados: registrar crea la cuenta y nada más. La sesión se crea recién en el login, después de comprobar la clave.

### ¿Qué se invalida al salir?

Solo esa sesión: se borra de la base y se elimina la cookie, así que una copia de la cookie anterior ya no sirve. La cuenta sigue existiendo, y una sesión abierta en otro navegador también.

## Matriz de comprobaciones

| Interfaz | Comprobación | Esperado | Observado |
|---|---|---|---|
| API | Registro nuevo, repetido e inválido | 201, 409 y 400 | 201, 409 y 400 |
| API | Login incorrecto y correcto | 401; 200 con cookie | 401; 200 con cookie HttpOnly y SameSite Lax |
| API | Estado de sesión | 200 con `id` y `email`; 401 sin sesión | 200 con `id` y `email`; 401 sin sesión |
| API | POST, PUT, PATCH y DELETE sin sesión | 401 y datos intactos | 401 en los cuatro; la reserva no cambió |
| API | Datos inválidos e ID ausente con sesión | 400 y 404 | 400 y 404 |
| API | Salir y volver a ingresar | 204, luego 401; la cuenta permite entrar | 204, luego 401; nuevo login 200 |
| Web | Registro e ingreso con otra cuenta | 201; 303 a `/reservas`; email en el encabezado | 201; 303 a `/reservas`; el encabezado muestra el email |
| Web | Formularios y POST de escritura sin sesión | 303 a `/auth/login` y datos intactos | 303 a `/auth/login` en los ocho casos; la reserva y el total no cambiaron |
| Web | Alta, edición, estado y eliminación con sesión | Cambios visibles también en la API | Los cambios se leyeron igual por la API; la reserva eliminada dio 404 |
| Web | Buscar, filtrar y paginar sin sesión | 200 | 200 |
| Ambas | Reiniciar Node con el mismo secreto | La sesión vigente sigue funcionando | Las dos sesiones siguieron vigentes; al salir dejaron de valer |

Resultados observados el 23/12/2026 contra Atlas. El registro completo está en [`evidencias/registro-pruebas.md`](evidencias/registro-pruebas.md).

## Repetir las pruebas

Con el servidor iniciado, en otra terminal:

```bash
node scripts/probar-tp14.js
```

Usa dos cuentas ficticias con sesiones separadas. Conserva la reserva «Ana Conservada» y crea y elimina «Bruno Desechable». Cerca del final pide reiniciar el servidor y presionar Enter. Si las cuentas ya existen, el primer registro responde 409 en lugar de 201.

En Postman: *No Auth*, Body raw JSON para la API y `x-www-form-urlencoded` para la web. Desactivar *Automatically follow redirects* para ver los 303.

Este recorrido reemplaza a los scripts de prueba de los TP 12 y 13, que escribían sin sesión. Sus casos siguen cubiertos por las pruebas de `tests/`.

## Archivos principales

- `src/servicios/usuarios.js`: validación, registro y autenticación.
- `src/servicios/usuarios-mongo.js` y `src/modelos/usuario.js`: persistencia de cuentas.
- `src/config/sesiones.js`: cookie y almacén de sesiones.
- `src/middleware/sesion.js`: `compartirUsuario` y `exigirSesion`.
- `src/controladores/auth.js` y `src/rutas/auth.js`: registro, login, estado y salida.
- `views/auth/`: formularios de cuentas.
- `tests/sesiones.test.js`: pruebas de cuentas, sesiones y protección.
