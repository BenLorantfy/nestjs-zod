import { Body, Controller, Get, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import get from 'lodash/get';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import request from 'supertest';
import { z } from 'zod';
import { setupApp } from './helpers';

// sync-tests:expected-versions latest, 4.0.0
test('serializes the return value and sets the openapi doc', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string().optional().default('new-book'),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Post()
    @ZodResponse({
      type: BookDto,
    })
    createBook(@Body() _book: BookDto) {
      return _book;
    }

    // No typescript error should be present here, because `id` is optional
    @Post('/2')
    @ZodResponse({
      type: BookDto,
    })
    async createBook2(@Body() _book: BookDto) {
      return {};
    }

    @Post('/3')
    // @ts-expect-error - This should throw a typescript error, since `id` can not be a boolean
    @ZodResponse({
      type: BookDto,
    })
    createBook3(@Body() _book: BookDto) {
      return {
        id: true,
      };
    }
  }

  const { app, openApiDoc } = await setupApp(BookController);

  const schemaName = 'BookDto_Output';
  expect(
    get(
      openApiDoc,
      'paths./books.post.responses.default.content.application/json.schema',
    ),
  ).toEqual({
    $ref: `#/components/schemas/${schemaName}`,
  });

  expect(get(openApiDoc, `components.schemas.${schemaName}`)).toEqual({
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'string', default: 'new-book' },
    },
    // The "output" jsonschema for the zod schema should mark `id` as
    // required
    required: ['id'],
  });

  await request(app.getHttpServer())
    .post('/books')
    .send({})
    .expect(201)
    .expect((res) => {
      // The serializer should set the `id` field to `new-book`
      expect(res.body.id).toBe('new-book');
    });
});

// sync-tests:expected-versions latest, 4.0.0, 4.0.0/mini, mini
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

// sync-tests:expected-versions latest
test('issue#358 - forwards named response examples for single and array DTOs', async () => {
  class BookDto extends createZodDto(z.object({ id: z.string() })) {}
  const book = { id: '1' };
  const single = { first: { summary: 'First book', value: book } };
  const list = { empty: { summary: 'No books', value: [] } };

  @Controller('books')
  class BookController {
    @Get('first')
    @ZodResponse({ type: BookDto, status: 200, examples: single })
    first() {
      return book;
    }

    @Get()
    @ZodResponse({ type: [BookDto], status: 200, examples: list })
    all() {
      return [book];
    }
  }

  const { openApiDoc } = await setupApp(BookController);
  const schema = { $ref: '#/components/schemas/BookDto_Output' };
  expect(
    get(
      openApiDoc,
      'paths./books/first.get.responses.200.content.application/json',
    ),
  ).toEqual({
    schema,
    examples: single,
  });
  expect(
    get(openApiDoc, 'paths./books.get.responses.200.content.application/json'),
  ).toEqual({
    schema: { type: 'array', items: schema },
    examples: list,
  });
});

// sync-tests:expected-versions latest, 4.0.0
test('serializes the return value and sets the openapi doc when using arrays', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string().optional().default('new-book'),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Get()
    @ZodResponse({
      status: 200,
      description: 'Get books',
      type: [BookDto],
    })
    getBooks() {
      return [{ id: '1' }, { id: '2' }, {}];
    }
  }

  const { app, openApiDoc } = await setupApp(BookController);

  const schemaName = 'BookDto_Output';
  expect(
    get(
      openApiDoc,
      'paths./books.get.responses.200.content.application/json.schema',
    ),
  ).toEqual({
    items: {
      $ref: `#/components/schemas/${schemaName}`,
    },
    type: 'array',
  });

  expect(get(openApiDoc, `components.schemas.${schemaName}`)).toEqual({
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'string', default: 'new-book' },
    },
    // The "output" jsonschema for the zod schema should mark `id` as
    // required
    required: ['id'],
  });

  await request(app.getHttpServer())
    .get('/books')
    .send()
    .expect(200)
    .expect((res) => {
      expect(res.body).toEqual([{ id: '1' }, { id: '2' }, { id: 'new-book' }]);
    });
});

// sync-tests:expected-versions latest, 4.0.0
test('responds with 500 error if the response is invalid when using arrays', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.string(),
    }),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Get()
    // @ts-expect-error FIXME
    @ZodResponse({
      status: 200,
      description: 'Get books',
      type: [BookDto],
    })
    getBooks() {
      return {};
    }
  }

  const { app } = await setupApp(BookController, {
    includeIssuesInSerializationErrorResponses: true,
  });

  await request(app.getHttpServer())
    .get('/books')
    .send()
    .expect(500)
    .expect((res) => {
      expect(res.body).toEqual({
        statusCode: 500,
        message: 'Internal Server Error',
        issues: [
          {
            code: 'invalid_type',
            expected: 'array',
            message: 'Invalid input: expected array, received object',
            path: [],
          },
        ],
      });
    });
});

// sync-tests:expected-versions latest
test('supports codecs', async () => {
  const stringToDate = z.codec(z.iso.datetime(), z.date(), {
    decode: (isoString) => new Date(isoString),
    encode: (date) => date.toISOString(),
  });

  class BookDto extends createZodDto(
    z.object({
      title: z.string(),
      dateWritten: stringToDate,
    }),
    {
      codec: true,
    },
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Post()
    @ZodResponse({
      type: BookDto,
    })
    createBook(@Body() book: BookDto) {
      return book;
    }
  }

  const { app, openApiDoc } = await setupApp(BookController);

  expect(
    get(
      openApiDoc,
      'paths./books.post.responses.default.content.application/json.schema',
    ),
  ).toEqual({
    $ref: `#/components/schemas/BookDto`,
  });

  expect(get(openApiDoc, `components.schemas`)).toEqual({
    BookDto: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        dateWritten: {
          type: 'string',
          format: 'date-time',
          pattern: expect.any(String),
        },
      },
      required: ['title', 'dateWritten'],
    },
  });

  await request(app.getHttpServer())
    .post('/books')
    .send({
      title: 'The Great Gatsby',
      dateWritten: '2025-10-10T01:40:32.591Z',
    })
    .expect(201)
    .expect((res) => {
      expect(res.body).toEqual({
        title: 'The Great Gatsby',
        dateWritten: '2025-10-10T01:40:32.591Z',
      });
    });
});

// sync-tests:expected-versions latest, 4.0.0, 4.0.0/mini, mini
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

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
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
