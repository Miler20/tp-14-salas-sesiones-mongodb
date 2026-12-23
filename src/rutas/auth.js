const express = require("express");

function crearRouterAuth(controlador) {
  const router = express.Router();
  router.get("/registro", controlador.mostrarRegistro);
  router.post("/registro", controlador.registrarWeb);
  router.get("/login", controlador.mostrarLogin);
  router.post("/login", controlador.ingresarWeb);
  router.post("/salir", controlador.salirWeb);
  return router;
}

function crearRouterAuthApi(controlador) {
  const router = express.Router();
  router.post("/registro", controlador.registrarApi);
  router.post("/login", controlador.ingresarApi);
  router.get("/sesion", controlador.mostrarSesionApi);
  router.post("/salir", controlador.salirApi);
  return router;
}

module.exports = { crearRouterAuth, crearRouterAuthApi };
