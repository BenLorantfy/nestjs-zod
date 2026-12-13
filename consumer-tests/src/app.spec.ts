// Runs the app inside Jest + ts-jest (CommonJS), the default test setup of
// NestJS projects. With the ESM-only NestJS 12 this requires Node >= 24.9 and
// --experimental-vm-modules (see README).
import request from 'supertest';
import { createApp } from './app.js';

test('validates and serializes requests inside jest', async () => {
  const { app } = await createApp();
  await app.init();
  await request(app.getHttpServer())
    .post('/books')
    .send({ title: '' })
    .expect(400);
  await request(app.getHttpServer())
    .get('/books')
    .expect(200, [{ id: '1', title: 'Dune' }]);
  await app.close();
});
