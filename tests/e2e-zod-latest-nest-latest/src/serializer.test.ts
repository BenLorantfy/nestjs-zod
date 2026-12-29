/* eslint-disable @typescript-eslint/no-explicit-any */
import { CallHandler, Controller, ExecutionContext, Get } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  createZodDto,
  createZodSerializerInterceptor,
  ZodSerializationException,
  ZodSerializerDto,
  ZodSerializerInterceptor,
} from 'nestjs-zod';
import { lastValueFrom, of } from 'rxjs';
import request from 'supertest';
import { z } from 'zod';
import { setupApp } from './helpers';

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
test('interceptor should strip out password', async () => {
  const UserSchema = z.object({
    username: z.string(),
  });

  class UserDto extends createZodDto(UserSchema) {}

  const testUser = {
    username: 'test',
    password: 'test',
  };

  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;

  const handler: CallHandler = {
    handle: () => of(testUser),
  };

  const reflector = {
    getAllAndOverride: () => UserDto,
  } as unknown as Reflector;

  const interceptor = new ZodSerializerInterceptor(reflector);

  const userObservable = interceptor.intercept(context, handler);
  const user = (await lastValueFrom(userObservable)) as typeof testUser;

  expect(user.password).toBe(undefined);
  expect(user.username).toBe('test');
});

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
test('wrong response shape should throw ZodSerializationException', async () => {
  const UserSchema = z.object({
    username: z.string(),
  });

  class UserDto extends createZodDto(UserSchema) {}

  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;

  const handler: CallHandler = {
    handle: () => of({ user: 'test' }),
  };

  const reflector = {
    getAllAndOverride: () => UserDto,
  } as unknown as Reflector;

  const interceptor = new ZodSerializerInterceptor(reflector);

  const userObservable = interceptor.intercept(context, handler);
  await expect(lastValueFrom(userObservable)).rejects.toBeInstanceOf(
    ZodSerializationException,
  );
});

// sync-tests:expected-versions latest
test('interceptor should not strip out password if no UserDto is defined', async () => {
  const testUser = {
    username: 'test',
    password: 'test',
  };

  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;

  const handler: CallHandler = {
    handle: () => of(testUser),
  };

  const reflector = {
    getAllAndOverride: () => undefined,
  } as unknown as Reflector;

  const interceptor = new ZodSerializerInterceptor(reflector);

  const userObservable = interceptor.intercept(context, handler);
  const user = (await lastValueFrom(userObservable)) as typeof testUser;

  expect(user.password).toBe('test');
  expect(user.username).toBe('test');
});

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
test('should throw an error if the response is invalid', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string(),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Get()
    @ZodSerializerDto(BookDto)
    getBook() {
      return {};
    }
  }

  const { app } = await setupApp(BookController);

  await request(app.getHttpServer())
    .get('/books')
    .expect(500)
    .expect((res) => {
      expect(res.body).toEqual({
        message: 'Internal Server Error',
        statusCode: 500,
      });
    });
});

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
test('should throw an error if the response is invalid when using arrays', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string(),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Get()
    @ZodSerializerDto(BookDto)
    getBook() {
      return [];
    }
  }

  const { app } = await setupApp(BookController);

  await request(app.getHttpServer())
    .get('/books')
    .expect(500)
    .expect((res) => {
      expect(res.body).toEqual({
        message: 'Internal Server Error',
        statusCode: 500,
      });
    });
});

// sync-tests:expected-versions latest, 3, 4.0.0
test('should properly serialize when using array syntax', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string().default('new-book'),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Get()
    @ZodSerializerDto([BookDto])
    getBook() {
      return [{}, {}];
    }
  }

  const { app } = await setupApp(BookController);

  await request(app.getHttpServer())
    .get('/books')
    .expect(200)
    .expect((res) => {
      expect(res.body).toEqual([
        {
          id: 'new-book',
        },
        {
          id: 'new-book',
        },
      ]);
    });
});

// sync-tests:expected-versions latest, 4.0.0
test('should include input data in issues when reportInput is true', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string(),
      title: z.string(),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Get()
    @ZodSerializerDto(BookDto)
    getBook() {
      return { id: 123, title: 'Test Book' }; // id is number, should be string
    }
  }

  const CustomInterceptor = createZodSerializerInterceptor({
    reportInput: true,
  });
  const { app } = await setupApp(BookController, {
    interceptor: CustomInterceptor,
    includeIssuesInSerializationErrorResponses: true,
  });

  await request(app.getHttpServer())
    .get('/books')
    .expect(500)
    .expect((res) => {
      expect(res.body).toHaveProperty('issues');
      expect(Array.isArray(res.body.issues)).toBe(true);
      expect(res.body.issues.length).toBeGreaterThan(0);

      // Check that at least one issue has input property when reportInput is true
      // The input value is the value at the path where validation failed, not the entire object
      const issueWithInput = res.body.issues.find(
        (issue: any) => 'input' in issue,
      );
      expect(issueWithInput).toBeDefined();
      expect(issueWithInput.input).toBe(123); // The input value for the id field
    });
});
