import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from './app.module';
import request from 'supertest';
import type { Server } from 'node:http';

type ListResponse = {
  data: unknown[];
};

let app: INestApplication;

beforeEach(async () => {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = moduleFixture.createNestApplication();
  await app.init();
});

afterEach(async () => {
  await app.close();
});

function getServer(): Server {
  return app.getHttpServer() as Server;
}

describe('GET /api/people', () => {
  test('returns a list of people', () => {
    return request(getServer())
      .get('/api/people')
      .expect(200)
      .expect((res) => {
        const body = res.body as ListResponse;
        expect(body).toHaveProperty('data');
        expect(Array.isArray(body.data)).toBe(true);
        expect(body.data.length).toBeGreaterThan(0);
      });
  });

  test('issue#327 - example showing headers', () => {
    return request(getServer())
      .get('/api/starships/headers-example')
      .expect(200)
      .expect((res) => {
        const body = res.body as ListResponse;
        expect(body).toHaveProperty('data');
        expect(Array.isArray(body.data)).toBe(true);
        expect(body.data.length).toBeGreaterThan(0);
        expect(res.headers['x-example']).toBe('example');
      });
  });
});
