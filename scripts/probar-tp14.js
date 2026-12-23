// Repite por HTTP las pruebas de la consigna contra el servidor ya iniciado.
// Uso: node scripts/probar-tp14.js
// Cerca del final pide reiniciar el servidor para comprobar la persistencia.
// Las cuentas y claves son ficticias. No muestra claves ni cookies.
const assert = require("node:assert/strict");
const readline = require("node:readline/promises");

const base = `http://localhost:${process.env.PORT ?? 3000}`;
const cuentaApi = {
  email: "estudiante@example.com",
  clave: "Aula-14-clave-demo",
};
const cuentaWeb = {
  email: "navegador@example.com",
  clave: "Otra-clave-demo-14",
};
const conservada = {
  estudiante: "Ana Conservada",
  email: "ana@example.com",
  sala: "Sala Norte",
  fecha: "2026-11-25",
  turno: "Mañana",
  personas: "2",
};
const desechable = {
  ...conservada,
  estudiante: "Bruno Desechable",
  email: "bruno@example.com",
  sala: "Sala Sur",
};

// Cada cliente guarda su propia cookie, como Postman y el navegador.
function crearCliente(nombre) {
  let cookie = null;
  return async function pedir(
    metodo,
    ruta,
    esperado,
    { json, form, sinCookie } = {},
  ) {
    const headers = {};
    let body;
    if (cookie && !sinCookie) headers.Cookie = cookie;
    if (form) body = new URLSearchParams(form);
    if (json) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(json);
    }
    const respuesta = await fetch(base + ruta, {
      method: metodo,
      redirect: "manual",
      headers,
      body,
    });
    for (const recibida of respuesta.headers.getSetCookie()) {
      const [par] = recibida.split(";");
      cookie = par.endsWith("=") ? null : par;
    }
    const texto = await respuesta.text();
    const destino = respuesta.headers.get("location");
    console.log(
      `- [${sinCookie ? "sin sesión" : nombre}] ${metodo} ${ruta} -> ${respuesta.status}` +
        (destino ? ` (Location: ${destino})` : ""),
    );
    assert.ok([esperado].flat().includes(respuesta.status), texto);
    assert.ok(!/claveHash|\$2[aby]\$/.test(texto), "No debe exponer hashes");
    const esJson = respuesta.headers.get("content-type")?.includes("json");
    return {
      datos: esJson ? JSON.parse(texto) : texto,
      destino,
      cookies: respuesta.headers.getSetCookie(),
    };
  };
}

const api = crearCliente("API");
const web = crearCliente("web");

async function buscar(estudiante) {
  const query = new URLSearchParams({ q: estudiante });
  const { datos } = await api("GET", `/api/reservas/consulta?${query}`, 200, {
    sinCookie: true,
  });
  return datos;
}

async function probarCuentas() {
  console.log("\n## Registro y login por API");
  await api("POST", "/api/auth/registro", [201, 409], { json: cuentaApi });
  await api("POST", "/api/auth/registro", 409, { json: cuentaApi });
  await api("POST", "/api/auth/registro", 400, {
    json: { email: "otra@example.com", clave: "corta" },
  });
  await api("GET", "/api/auth/sesion", 401);
  await api("POST", "/api/auth/login", 401, {
    json: { ...cuentaApi, clave: "clave-incorrecta" },
  });
  const { cookies } = await api("POST", "/api/auth/login", 200, {
    json: cuentaApi,
  });
  assert.match(cookies[0], /^reservas\.sid=.*HttpOnly.*SameSite=Lax/);
  console.log("  Cookie reservas.sid con HttpOnly y SameSite=Lax.");
  const { datos } = await api("GET", "/api/auth/sesion", 200);
  assert.deepEqual(Object.keys(datos), ["id", "email"]);
  console.log(`  Devuelve solo id y email: ${datos.email}`);

  console.log("\n## Registro y login web, con otra sesión");
  await web("GET", "/auth/registro", 200);
  await web("POST", "/auth/registro", [201, 409], { form: cuentaWeb });
  await web("GET", "/reservas/nueva", 303);
  await web("POST", "/auth/login", 303, { form: cuentaWeb });
  const listado = await web("GET", "/reservas", 200);
  assert.ok(listado.datos.includes(cuentaWeb.email));
  assert.ok(listado.datos.includes('action="/auth/salir"'));
  console.log("  El encabezado muestra el email y el botón Salir.");
}

async function probarReservas() {
  console.log("\n## Escrituras con sesión");
  if ((await buscar(conservada.estudiante)).total === 0) {
    await web("POST", "/reservas", 302, { form: conservada });
  }
  const reserva = (await buscar(conservada.estudiante)).datos[0];
  const ruta = `/api/reservas/${reserva.id}`;
  const pagina = `/reservas/${reserva.id}`;
  await api("PATCH", ruta, 200, { json: { estado: "confirmada" } });
  assert.match((await web("GET", pagina, 200)).datos, /confirmada/);
  await web("POST", `${pagina}/estado`, 303, { form: { estado: "pendiente" } });
  const actual = (await api("GET", ruta, 200)).datos;
  assert.equal(actual.estado, "pendiente");
  console.log("  El cambio de la API se ve en la web y al revés.");

  await web("POST", "/reservas", 302, { form: desechable });
  const temporal = (await buscar(desechable.estudiante)).datos[0];
  const rutaTemporal = `/reservas/${temporal.id}`;
  await web("POST", `${rutaTemporal}/editar`, 303, {
    form: { ...desechable, personas: "4", estado: "pendiente" },
  });
  await web("POST", `${rutaTemporal}/estado`, 303, {
    form: { estado: "confirmada" },
  });
  const editada = (await api("GET", `/api${rutaTemporal}`, 200)).datos;
  assert.equal(editada.personas, 4);
  assert.equal(editada.estado, "confirmada");
  await web("POST", `${rutaTemporal}/eliminar`, 400, { form: {} });
  await web("POST", `${rutaTemporal}/eliminar`, 303, {
    form: { confirmar: "si" },
  });
  await api("GET", `/api${rutaTemporal}`, 404);
  return actual;
}

async function probarRechazos(original) {
  const sinCookie = true;
  const { id, ...campos } = original;
  const cambios = { ...campos, personas: 6, estado: "confirmada" };
  const antes = (await buscar("")).total;

  console.log("\n## Escrituras sin sesión");
  const ruta = `/api/reservas/${id}`;
  await api("POST", "/api/reservas", 401, { json: conservada, sinCookie });
  await api("PUT", ruta, 401, { json: cambios, sinCookie });
  await api("PATCH", ruta, 401, { json: { personas: 6 }, sinCookie });
  await api("DELETE", ruta, 401, { sinCookie });
  for (const accion of ["nueva", `${id}/editar`, `${id}/estado`]) {
    await web("GET", `/reservas/${accion}`, 303, { sinCookie });
  }
  await web("GET", `/reservas/${id}/eliminar`, 303, { sinCookie });
  for (const [destino, form] of [
    ["/reservas", desechable],
    [`/reservas/${id}/editar`, cambios],
    [`/reservas/${id}/estado`, { estado: "confirmada" }],
    [`/reservas/${id}/eliminar`, { confirmar: "si" }],
  ]) {
    const { destino: location } = await web("POST", destino, 303, {
      form,
      sinCookie,
    });
    assert.equal(location, "/auth/login");
  }
  assert.deepEqual(
    (await api("GET", ruta, 200, { sinCookie })).datos,
    original,
  );
  assert.equal((await buscar("")).total, antes);
  console.log("  La reserva y el total siguen iguales.");

  console.log("\n## Consultas públicas");
  const query = "q=ana&sala=Sala+Norte&orden=personas-asc&limite=1&pagina=1";
  await web("GET", `/reservas?${query}`, 200, { sinCookie });
  await web("GET", `/reservas/${id}`, 200, { sinCookie });
  await api("GET", `/api/reservas/consulta?${query}`, 200, { sinCookie });

  console.log("\n## Validaciones con sesión");
  await api("PATCH", ruta, 400, { json: { estado: "inventado" } });
  await api("PATCH", `/api/reservas/${"f".repeat(24)}`, 404, {
    json: { estado: "confirmada" },
  });
}

async function probarReinicioYSalida() {
  console.log("\n## Reinicio y salida");
  const consola = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  await consola.question("Reiniciá el servidor y presioná Enter.\n");
  consola.close();
  await api("GET", "/api/auth/sesion", 200);
  await web("GET", "/reservas/nueva", 200);
  console.log("  Las dos sesiones siguen vigentes después de reiniciar.");
  await api("POST", "/api/auth/salir", 204);
  await api("GET", "/api/auth/sesion", 401);
  await web("GET", "/reservas/nueva", 200);
  console.log("  Salir de la API no cierra la sesión web.");
  await web("POST", "/auth/salir", 303);
  await web("GET", "/reservas/nueva", 303);
  await api("POST", "/api/auth/login", 200, { json: cuentaApi });
  await api("POST", "/api/auth/salir", 204);
  console.log("  La cuenta se conserva y permite volver a ingresar.");
}

async function main() {
  await probarCuentas();
  const reserva = await probarReservas();
  await probarRechazos(reserva);
  await probarReinicioYSalida();
  console.log("\nTodo correcto.");
}

main().catch((error) => {
  console.error("\nFALLÓ:", error.message);
  process.exitCode = 1;
});
