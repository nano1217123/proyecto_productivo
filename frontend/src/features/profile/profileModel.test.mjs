import assert from "node:assert/strict";
import test from "node:test";
import { validatePassword } from "../../../../backend/src/lib/passwordPolicy.ts";
import {
  iniciales, mensajeError, nombresCambiados,
  validarContrasenaNueva, validarCorreoNuevo, validarNombres,
} from "./profileModel.js";

const cuenta = { nombres: "Ana María", apellidos: "Ruiz", correo: "ana@example.com" };

test("solo hay cambios que guardar si los nombres difieren tras limpiar espacios", () => {
  assert.equal(nombresCambiados(cuenta, { nombres: "  Ana   María ", apellidos: "Ruiz " }), false);
  assert.equal(nombresCambiados(cuenta, { nombres: "Ana", apellidos: "Ruiz" }), true);
  assert.equal(nombresCambiados(null, { nombres: "Ana", apellidos: "Ruiz" }), false);
});

test("los nombres usan los mismos límites que el servidor", () => {
  assert.equal(validarNombres({ nombres: "Ana", apellidos: "Ruiz" }), "");
  assert.match(validarNombres({ nombres: "A", apellidos: "Ruiz" }), /nombre/);
  assert.match(validarNombres({ nombres: "Ana", apellidos: "x".repeat(61) }), /apellidos/);
});

test("el correo nuevo debe ser válido y distinto del actual", () => {
  assert.equal(validarCorreoNuevo("Nuevo@Example.com", cuenta.correo), "");
  assert.match(validarCorreoNuevo("sin-arroba", cuenta.correo), /válido/);
  assert.match(validarCorreoNuevo(" ANA@example.com ", cuenta.correo), /Ese ya es/);
});

test("la contraseña nueva sigue la política del backend, difiere de la actual y coincide con la confirmación", () => {
  const base = { actual: "Actual1234", confirmacion: "" };
  for (const nueva of ["corta1A", "sinmayuscula1", "SinNumeros", "x".repeat(31) + "A1", "Nueva1234"]) {
    const front = validarContrasenaNueva({ ...base, nueva, confirmacion: nueva });
    assert.equal(front === "", validatePassword(nueva).valid, nueva);
  }
  assert.match(validarContrasenaNueva({ actual: "Actual1234", nueva: "Actual1234", confirmacion: "Actual1234" }), /distinta/);
  assert.match(validarContrasenaNueva({ actual: "Actual1234", nueva: "Nueva1234", confirmacion: "Nueva12345" }), /no coinciden/);
});

test("los errores muestran el mensaje del servidor o uno de respaldo", () => {
  assert.equal(mensajeError({ status: 403, message: "La contraseña actual no es correcta." }, "x"), "La contraseña actual no es correcta.");
  assert.equal(mensajeError({ status: 500, message: "Error 500 en PUT /api/perfil/contrasena" }, "Respaldo"), "Respaldo");
  assert.match(mensajeError({ status: 0, message: "" }, "x"), /conexión/);
  assert.equal(iniciales("ana maría", "ruiz"), "AR");
  assert.equal(iniciales("", ""), "?");
});
