import { Body, Controller, Post, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod/v4';
import { createZodDto } from './dto';
import { ZodResponse } from './response';
import { get } from 'lodash';
import request from 'supertest';
import { setupApp, testMany } from './testUtils';

testMany(
  'serializes the return value and sets the openapi doc',
  async ({ z }) => {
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
  },
  ['latest', '4.0.0'],
);

testMany(
  'allows setting status code and description',
  async ({ z }) => {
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
  },
  ['latest', 'latest/mini', '4.0.0'],
);

testMany(
  'serializes the return value and sets the openapi doc when using arrays',
  async ({ z }) => {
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
        expect(res.body).toEqual([
          { id: '1' },
          { id: '2' },
          { id: 'new-book' },
        ]);
      });
  },
  ['latest', '4.0.0'],
);

testMany(
  'responds with 500 error if the response is invalid when using arrays',
  async ({ z }) => {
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
  },
  ['latest', '4.0.0'],
);

testMany(
  'throws error if trying to use array syntax with version of zod that does not support it',
  async ({ z }) => {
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
  },
  ['latest/mini'],
);

testMany(
  'supports codecs',
  async ({ z }) => {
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
  },
  ['latest'],
);

testMany(
  'throws error if trying to use .Output version of the DTO with ZodResponse',
  async ({ z }) => {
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
  },
  ['4.0.0', 'latest', 'latest/mini'],
);

describe('issue#398 - enforce `passthrough: true` when using `@Res`', () => {
  testMany(
    'throws error if @Res() is used without passthrough: true',
    ({ z }) => {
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
    },
  );

  testMany('does not throw if @Res({ passthrough: true }) is used', () => {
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

describe('when @nestjs/swagger cannot be loaded', () => {
  function loadZodResponseWithSwaggerError(error: Error) {
    let isolatedZodResponse: typeof ZodResponse | undefined;
    try {
      jest.isolateModules(() => {
        jest.doMock('@nestjs/swagger', () => {
          throw error;
        });
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        isolatedZodResponse = require('./response').ZodResponse;
      });
    } finally {
      jest.dontMock('@nestjs/swagger');
    }
    return isolatedZodResponse!;
  }

  test('reports that @nestjs/swagger is not installed', () => {
    const notFoundError = Object.assign(
      new Error("Cannot find module '@nestjs/swagger'"),
      { code: 'MODULE_NOT_FOUND' },
    );
    const IsolatedZodResponse = loadZodResponseWithSwaggerError(notFoundError);

    expect(() =>
      IsolatedZodResponse({ type: createZodDto(z.object({})) }),
    ).toThrow(
      '[nestjs-zod] ZodResponse requires @nestjs/swagger to be installed',
    );
  });

  test('surfaces missing dependencies of @nestjs/swagger', () => {
    const transitiveNotFoundError = Object.assign(
      new Error(
        "Cannot find package '@nestjs/mapped-types' imported from /app/node_modules/@nestjs/swagger/dist/index.js",
      ),
      { code: 'ERR_MODULE_NOT_FOUND' },
    );
    const IsolatedZodResponse = loadZodResponseWithSwaggerError(
      transitiveNotFoundError,
    );

    expect(() =>
      IsolatedZodResponse({ type: createZodDto(z.object({})) }),
    ).toThrow(
      "[nestjs-zod] ZodResponse requires @nestjs/swagger, but it could not be loaded: Cannot find package '@nestjs/mapped-types'",
    );
  });

  test('surfaces other errors while loading @nestjs/swagger', () => {
    const loadError = Object.assign(
      new Error('require() of ES Module failed'),
      {
        code: 'ERR_REQUIRE_ASYNC_MODULE',
      },
    );
    const IsolatedZodResponse = loadZodResponseWithSwaggerError(loadError);

    expect(() =>
      IsolatedZodResponse({ type: createZodDto(z.object({})) }),
    ).toThrow(
      '[nestjs-zod] ZodResponse requires @nestjs/swagger, but it could not be loaded: require() of ES Module failed',
    );
  });
});
