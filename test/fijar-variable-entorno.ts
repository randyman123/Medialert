/**
 * Fija una variable de entorno para un e2e: con un texto la asigna y con
 * undefined la borra. Sirve para preparar un caso sin depender de lo que traiga
 * la shell, y para dejarla como estaba en el afterAll/afterEach.
 */
export function fijarVariableEntorno(
  nombre: string,
  valor: string | undefined,
) {
  if (valor === undefined) {
    delete process.env[nombre];
  } else {
    process.env[nombre] = valor;
  }
}
