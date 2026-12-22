/**
 * Deja SWAGGER_ENABLED como estaba antes del test, para no afectar a otros
 * specs. Se usa en el afterAll de los e2e que encienden o apagan Swagger.
 */
export function restaurarSwaggerEnabled(valorOriginal: string | undefined) {
  if (valorOriginal === undefined) {
    delete process.env.SWAGGER_ENABLED;
  } else {
    process.env.SWAGGER_ENABLED = valorOriginal;
  }
}
