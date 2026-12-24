import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

// Como las capturas de pantalla de macOS: tildes y un espacio angosto que no
// se corta (U+202F) antes de "p. m.".
const NOMBRE = 'informe médico 9.42\u202fp. m..pdf';

describe('Mis archivos: nombres con tildes y caracteres especiales (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  const subir = () =>
    request(app.getHttpServer())
      .post('/mis-archivos')
      .set('Authorization', `Bearer ${token}`)
      .field('categoria', 'INFORME')
      .attach('archivo', Buffer.from('%PDF-1.4 prueba 05g'), {
        filename: NOMBRE,
        contentType: 'application/pdf',
      });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();

    const registro = await request(app.getHttpServer())
      .post('/autenticacion/registrar')
      .send({
        nombreCompleto: 'Paciente Nombres 05g',
        correo: 'nombres-05g@medialert.cl',
        contrasena: 'correcta-05g',
      });
    expect(registro.status).toBe(201);
    token = (registro.body as { accessToken: string }).accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it("al subir 'informe médico 9.42 p. m..pdf' (con U+202F), GET /mis-archivos/mis muestra el nombre tal cual", async () => {
    const subida = await subir();
    expect(subida.status).toBe(201);
    const { id } = subida.body as { id: number };

    const lista = await request(app.getHttpServer())
      .get('/mis-archivos/mis')
      .set('Authorization', `Bearer ${token}`);
    expect(lista.status).toBe(200);

    const archivo = (
      lista.body as { id: number; nombreOriginal: string }[]
    ).find((item) => item.id === id);
    expect(archivo?.nombreOriginal).toBe(NOMBRE);
  });

  it('al descargar ese archivo, Content-Disposition trae el nombre correcto (codificado)', async () => {
    const subida = await subir();
    expect(subida.status).toBe(201);
    const { id } = subida.body as { id: number };

    const descarga = await request(app.getHttpServer())
      .get(`/mis-archivos/${id}/descargar`)
      .set('Authorization', `Bearer ${token}`);
    expect(descarga.status).toBe(200);

    expect(descarga.headers['content-disposition']).toBe(
      'attachment; filename="informe%20m%C3%A9dico%209.42%E2%80%AFp.%20m..pdf"',
    );
  });
});
