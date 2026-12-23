// Errores del servicio de usuarios: sus mensajes no incluyen datos privados.
const estadosUsuario = {
  USUARIO_INVALIDO: 400,
  CREDENCIALES_INCORRECTAS: 401,
  EMAIL_DUPLICADO: 409,
};

function crearManejadorErrores() {
  return function manejarErrores(error, req, res, next) {
    if (res.headersSent) return next(error);
    const esApi =
      req.path.startsWith("/api/") || req.baseUrl.startsWith("/api/");
    const estadoUsuario = estadosUsuario[error.codigo];
    if (estadoUsuario && esApi) {
      return res.status(estadoUsuario).json({ error: error.message });
    }
    if (estadoUsuario && res.locals.formularioAuth) {
      const { vista, titulo, email } = res.locals.formularioAuth;
      return res
        .status(estadoUsuario)
        .render(vista, { titulo, email, error: error.message });
    }
    const esValidacion =
      error.name === "ValidationError" || error.name === "CastError";
    const esCriterio = error.codigo === "CRITERIO_INVALIDO";
    const esEntrada =
      esValidacion ||
      esCriterio ||
      error.codigo === "ID_INVALIDO" ||
      error.codigo === "FILTRO_INVALIDO" ||
      error.type === "entity.parse.failed";
    const estado = esEntrada ? 400 : 500;
    let mensaje = "No se pudo completar la operación.";
    if (esEntrada) mensaje = "Revisá los datos enviados.";
    // Los mensajes de criterios los escribe leerCriterios y son seguros.
    if (esCriterio) mensaje = error.message;
    console.error("Solicitud fallida:", error.name); // No imprimir URI ni contraseña.
    if (esApi) {
      return res.status(estado).json({
        error: mensaje,
        campos:
          error.name === "ValidationError" ? Object.keys(error.errors) : [],
      });
    }
    if (res.locals.edicionReserva) {
      const { id, valores } = res.locals.edicionReserva;
      return res.status(estado).render("reservas/editar", {
        titulo: "Editar reserva",
        error: esEntrada
          ? "Los datos no cumplen las reglas de la reserva. Revisá los campos."
          : "No se pudo guardar la reserva. Los datos ingresados se conservaron.",
        id,
        valores,
      });
    }
    // Un ID inválido no tiene formulario al cual volver: sigue a la página de error.
    if (res.locals.cambioEstado && error.codigo !== "ID_INVALIDO") {
      const { id, valores } = res.locals.cambioEstado;
      return res.status(estado).render("reservas/estado", {
        titulo: "Cambiar estado",
        error: esEntrada
          ? "El estado no cumple las reglas de la reserva. Elegí pendiente o confirmada."
          : "No se pudo guardar el estado. Volvé a intentarlo.",
        id,
        valores,
      });
    }
    if (esEntrada && req.method === "POST" && req.path === "/reservas") {
      return res.status(400).render("reservas/nueva", {
        titulo: "Nueva reserva",
        error: mensaje,
        valores: req.body ?? {},
      });
    }
    res.status(estado).render("no-encontrado", {
      titulo: esEntrada ? "Solicitud inválida" : "Error del servidor",
      mensaje,
      codigoEstado: estado,
    });
  };
}
module.exports = { crearManejadorErrores };
