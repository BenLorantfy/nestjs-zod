import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './app.module';
import type { Server } from 'node:http';

type ValidationErrorResponse = {
  statusCode: number;
  message: string;
  errors: Array<{
    code: string;
    expected?: string;
    path: string[];
    message: string;
  }>;
};

describe.each([['/zod-v3'], ['/zod-v4']])('%s', (path) => {
  describe('/posts', () => {
    let app: INestApplication;

    beforeEach(async () => {
      app = await createApp();
    });

    test('POST /posts - validates input with zod', async () => {
      const validPost = {
        title: 'Test Post',
        content: 'This is a test post content.',
        authorId: 1,
        visibility: 'public',
        nullableField: null,
      };

      const invalidPost = {
        title: 'Test Post',
        content: 'This is a test post content.',
        authorId: 'not a number', // Should be a number
        visibility: 'public',
        nullableField: null,
      };

      // Test with valid data
      await request(getServer(app))
        .post(`${path}/posts`)
        .send(validPost)
        .expect((res) => {
          expect(res.body).toEqual(validPost);
        })
        .expect(201);

      // Test with invalid data
      await request(getServer(app))
        .post(`${path}/posts`)
        .send(invalidPost)
        .expect(400) // Bad request due to validation failure
        .expect((res) => {
          const body = res.body as ValidationErrorResponse;
          expect(body.statusCode).toBe(400);
          expect(body.message).toBe('Validation failed');
          expect(body.errors).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                code: 'invalid_type',
                expected: 'number',
                path: ['authorId'],
              }),
            ]),
          );
          expect(body.errors[0]?.message).toMatch(
            /xpected number, received string/,
          );
        });
    });

    test('GET /posts - validates query parameters with zod', async () => {
      const app = await createApp();

      // Test with valid query params
      await request(getServer(app))
        .get(`${path}/posts`)
        .query({ title: 'Test Post' })
        .expect(200)
        .expect((res) => {
          expect(res.body).toEqual([]);
        });

      // Test with missing required query param
      await request(getServer(app))
        .get(`${path}/posts`)
        .expect(400)
        .expect((res) => {
          const body = res.body as ValidationErrorResponse;
          expect(body.statusCode).toBe(400);
          expect(body.message).toBe('Validation failed');
          expect(body.errors).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                code: 'invalid_type',
                path: ['title'],
              }),
            ]),
          );
          expect(typeof body.errors[0]?.message).toBe('string');
        });
    });
  });
});

function getServer(app: INestApplication): Server {
  return app.getHttpServer() as Server;
}

async function createApp() {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication();
  await app.init();
  return app;
}
