import { Body, Controller, Get, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import get from 'lodash/get';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import request from 'supertest';
import { z } from 'zod/mini';
import { setupApp } from './helpers';

// These tests are copied from `e2e-zod-latest-nest-latest`. Edit them there, then run `pnpm -w sync-tests`
// sync-tests:start from=../../e2e-zod-latest-nest-latest/src/response.mini.test.ts version=4.0.0/mini
test('throws error if trying to use array syntax with version of zod that does not support it', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string(),
    }),
  ) {}

  expect(() => {
    @Controller('books')
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    class BookController {
      constructor() {}

      @Get()
      @ZodResponse({
        status: 200,
        description: 'Get books',
        // @ts-expect-error - Should be a typescript error here because zod mini schemas don't have an `array` method
        type: [BookDto],
      })
      getBooks() {
        return [];
      }
    }
  }).toThrow(
    '[nestjs-zod] ZodSerializerDto was used with array syntax (e.g. `ZodSerializerDto([MyDto])`) but the DTO schema does not have an array method',
  );
});
// sync-tests:end

// These tests are copied from `e2e-zod-latest-nest-latest`. Edit them there, then run `pnpm -w sync-tests`
// sync-tests:start from=../../e2e-zod-latest-nest-latest/src/response.test.ts version=4.0.0/mini
test('allows setting status code and description', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string(),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Post()
    @ZodResponse({
      description: 'Create a book',
      status: 202,
      type: BookDto,
    })
    createBook(@Body() book: BookDto) {
      return book;
    }
  }

  const { app, openApiDoc } = await setupApp(BookController);

  const schemaName = 'BookDto_Output';
  expect(
    get(
      openApiDoc,
      'paths./books.post.responses.202.content.application/json.schema',
    ),
  ).toEqual({
    $ref: `#/components/schemas/${schemaName}`,
  });

  expect(
    get(openApiDoc, 'paths./books.post.responses.202.description'),
  ).toEqual('Create a book');

  await request(app.getHttpServer())
    .post('/books')
    .send({ id: '1' })
    .expect(202);
});

test('throws error if trying to use .Output version of the DTO with ZodResponse', async () => {
  let err;
  try {
    class BookDto extends createZodDto(
      z.object({
        id: z.string(),
      }),
    ) {}

    @Controller('books')
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    class BookController {
      constructor() {}

      @Post()
      @ZodResponse({
        type: BookDto.Output,
      })
      createBook(@Body() book: BookDto) {
        return book;
      }
    }
  } catch (error) {
    err = error;
  }

  expect(err).toEqual(
    new Error(
      '[nestjs-zod] There is no need to use Dto.Output with ZodResponse',
    ),
  );
});

describe('issue#398 - enforce `passthrough: true` when using `@Res`', () => {
  test('throws error if @Res() is used without passthrough: true', () => {
    class BookDto extends createZodDto(
      z.object({
        id: z.string(),
      }),
    ) {}

    expect(() => {
      @Controller('books')
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class BookController {
        @Get()
        @ZodResponse({ type: BookDto })
        getBook(@Res() _res: Response) {
          return { id: '1' };
        }
      }
    }).toThrow(
      '[nestjs-zod] @ZodResponse requires the passthrough option to be set (e.g. @Res({ passthrough: true })) when using @Res(). Using @Res() without passthrough bypasses the serialization interceptor.',
    );
  });

  test('does not throw if @Res({ passthrough: true }) is used', () => {
    class BookDto extends createZodDto(
      z.object({
        id: z.string(),
      }),
    ) {}

    expect(() => {
      @Controller('books')
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      class BookController {
        @Get()
        @ZodResponse({ type: BookDto })
        getBook(@Res({ passthrough: true }) _res: Response) {
          return { id: '1' };
        }
      }
    }).not.toThrow();
  });
});
// sync-tests:end
