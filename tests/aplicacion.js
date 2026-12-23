const session = require("express-session");
const { crearApp } = require("../src/app");
const { crearSesiones } = require("../src/config/sesiones");
const { crearServicioUsuarios } = require("../src/servicios/usuarios");
const { crearServicioEnMemoria } = require("./servicio-en-memoria");

const credenciales = {
  email: "pruebas@example.com",
  clave: "clave-ficticia-de-prueba",
};

// Doble del repositorio MongoDB, con el mismo rechazo de emails repetidos.
function crearRepositorioEnMemoria() {
  const usuarios = new Map();
  return {
    usuarios,
    async crear({ email, claveHash }) {
      if (usuarios.has(email)) {
        throw Object.assign(new Error("Duplicado"), { code: 11000 });
      }
      const usuario = { id: String(usuarios.size + 1), email, claveHash };
      usuarios.set(email, usuario);
      return usuario;
    },
    buscarConHash: async (email) => usuarios.get(email) ?? null,
  };
}

// Cliente HTTP que recuerda la cookie, como un navegador.
function crearCliente(base) {
  const cliente = {
    cookie: null,
    async pedir(ruta, { form, json, ...opciones } = {}) {
      const headers = {};
      let body;
      if (cliente.cookie) headers.Cookie = cliente.cookie;
      if (form !== undefined) body = new URLSearchParams(form);
      if (json !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(json);
      }
      const respuesta = await fetch(base + ruta, {
        method: body === undefined ? "GET" : "POST",
        redirect: "manual",
        ...opciones,
        headers,
        body,
      });
      for (const cookie of respuesta.headers.getSetCookie()) {
        const [par] = cookie.split(";");
        cliente.cookie = par.endsWith("=") ? null : par;
      }
      return respuesta;
    },
  };
  return cliente;
}

// Las pruebas usan memoria para no tocar la base; la aplicación usa MongoDB.
async function iniciarAplicacion(t, { almacen, repositorio } = {}) {
  const servicio = crearServicioEnMemoria();
  const usuarios = repositorio ?? crearRepositorioEnMemoria();
  const app = crearApp({
    servicioReservas: servicio,
    servicioUsuarios: crearServicioUsuarios(usuarios, { costo: 4 }),
    sesiones: crearSesiones({
      almacen: almacen ?? new session.MemoryStore(),
      secreto: "secreto-ficticio-solo-para-pruebas",
      segura: false,
    }),
    formatoRegistro: () => undefined,
  });
  const servidor = app.listen(0);
  await new Promise((resolve) => servidor.once("listening", resolve));
  t.after(() => {
    servidor.close();
    servidor.closeAllConnections();
  });
  const base = `http://localhost:${servidor.address().port}`;

  async function ingresar() {
    const cliente = crearCliente(base);
    await cliente.pedir("/api/auth/registro", { json: credenciales });
    await cliente.pedir("/api/auth/login", { json: credenciales });
    return cliente;
  }

  return {
    base,
    servicio,
    repositorio: usuarios,
    ingresar,
    crearCliente: () => crearCliente(base),
  };
}

module.exports = {
  credenciales,
  crearRepositorioEnMemoria,
  iniciarAplicacion,
};
