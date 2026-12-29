import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBody, ApiResponse } from '@nestjs/swagger';
import get from 'lodash/get';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  getOpenApiErrors,
  getSwaggerDoc,
  PREFIX,
  testPayload,
} from './helpers';

test('unions', async () => {
  class BookDto extends createZodDto(
    z.object({
      id: z.union([z.string(), z.number()]),
    }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    createBook(@Body() book: BookDto) {
      return book;
    }
  }

  const doc = await getSwaggerDoc(BookController);
  expect(get(doc, 'components.schemas.BookDto')).toEqual({
    properties: {
      id: {
        oneOf: [
          {
            type: 'string',
          },
          {
            type: 'number',
          },
        ],
      },
    },
    required: ['id'],
    type: 'object',
  });

  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

test('intersections', async () => {
  class BookDto extends createZodDto(
    z.intersection(
      z.object({
        numPages: z.string(),
      }),
      z.object({
        numPages: z.number(),
      }),
    ),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    createBook(@Body() book: BookDto) {
      return book;
    }
  }

  const doc = await getSwaggerDoc(BookController);
  expect(get(doc, 'components.schemas.BookDto')).toEqual({
    type: 'object',
    properties: {
      numPages: {
        type: 'number',
      },
    },
    required: ['numPages'],
  });
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

describe('issue#416', () => {
  test('adds null literal to enum array when nullable', async () => {
    class BookDto extends createZodDto(
      z.object({
        tag: z.enum(['a', 'b']).nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'components.schemas.BookDto.properties.tag')).toEqual({
      type: 'string',
      enum: ['a', 'b', null],
      nullable: true,
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);

    await expect(testPayload(doc, { tag: 'a' })).resolves.toHaveProperty(
      'status',
      200,
    );
    await expect(testPayload(doc, { tag: null })).resolves.toHaveProperty(
      'status',
      200,
    );
    await expect(testPayload(doc, { tag: 'c' })).resolves.toHaveProperty(
      'status',
      400,
    );
  });

  test('adds null to the enum array of a nullable native enum', async () => {
    enum Direction {
      Up = 'UP',
      Down = 'DOWN',
    }

    class BookDto extends createZodDto(
      z.object({
        direction: z.nativeEnum(Direction).nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'components.schemas.BookDto.properties.direction')).toEqual(
      {
        type: 'string',
        enum: ['UP', 'DOWN', null],
        'x-enumNames': ['Up', 'Down'],
        nullable: true,
      },
    );
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('adds null to the enum array of a nullable string literal', async () => {
    class BookDto extends createZodDto(
      z.object({
        tag: z.literal('a').nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'components.schemas.BookDto.properties.tag')).toEqual({
      type: 'string',
      enum: ['a', null],
      nullable: true,
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('adds null only once when nullable is applied twice', async () => {
    class BookDto extends createZodDto(
      z.object({
        tag: z.enum(['a', 'b']).nullable().nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'components.schemas.BookDto.properties.tag')).toEqual({
      type: 'string',
      enum: ['a', 'b', null],
      nullable: true,
    });
  });

  test('adds null when the nullable enum is wrapped', async () => {
    class BookDto extends createZodDto(
      z.object({
        optional: z.enum(['a', 'b']).nullable().optional(),
        withDefault: z.enum(['a', 'b']).nullable().default(null),
        optionalInside: z.enum(['a', 'b']).optional().nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'components.schemas.BookDto.properties')).toEqual({
      optional: { type: 'string', enum: ['a', 'b', null], nullable: true },
      withDefault: {
        type: 'string',
        enum: ['a', 'b', null],
        nullable: true,
        default: null,
      },
      optionalInside: {
        type: 'string',
        enum: ['a', 'b', null],
        nullable: true,
      },
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('does not change the enum array of a non-nullable enum', async () => {
    class BookDto extends createZodDto(
      z.object({
        tag: z.enum(['a', 'b']),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'components.schemas.BookDto.properties.tag')).toEqual({
      type: 'string',
      enum: ['a', 'b'],
    });
  });

  test('does not mutate the values of the zod enum', async () => {
    const tag = z.enum(['a', 'b']);

    class BookDto extends createZodDto(
      z.object({
        tag: tag.nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    await getSwaggerDoc(BookController);

    expect(tag.options).toEqual(['a', 'b']);
  });
});

// These tests are copied from `e2e-zod-latest-nest-latest`. Edit them there, then run `pnpm -w sync-tests`
// sync-tests:start from=../../e2e-zod-latest-nest-latest/src/openapi.test.ts version=3
test.each([true, false])(
  'basic request body (cleanUp: %s)',
  async (cleanUp) => {
    class BookDto extends createZodDto(
      z.object({
        title: z.string(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Post()
      createBook(@Body() book: BookDto) {
        return book;
      }
    }

    const doc = await getSwaggerDoc(BookController, { cleanUp });
    expect(doc).toEqual(
      expect.objectContaining({
        components: {
          schemas: {
            BookDto: {
              properties: {
                title: {
                  type: 'string',
                },
              },
              required: ['title'],
              type: 'object',
            },
          },
        },
        paths: {
          '/': {
            post: {
              operationId: 'BookController_createBook',
              parameters: [],
              requestBody: {
                content: {
                  'application/json': {
                    schema: {
                      $ref: '#/components/schemas/BookDto',
                    },
                  },
                },
                required: true,
              },
              responses: expect.anything(),
              tags: ['Book'],
            },
          },
        },
      }),
    );
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  },
);

test.each([true, false])(
  'basic query params (cleanUp: %s)',
  async (cleanUp) => {
    class QueryParamsDto extends createZodDto(
      z.object({
        filter: z.string(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Get()
      getBooks(@Query() _query: QueryParamsDto) {
        return [];
      }
    }

    const doc = await getSwaggerDoc(BookController, { cleanUp });

    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'filter',
        required: true,
        schema: {
          type: 'string',
        },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  },
);

test('basic nullable fields', async () => {
  class BookDto extends createZodDto(
    z.object({
      title: z.string().nullable(),
    }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    createBook(@Body() book: BookDto) {
      return book;
    }
  }

  const doc = await getSwaggerDoc(BookController);
  expect(get(doc, 'components.schemas.BookDto.properties.title')).toEqual({
    type: 'string',
    nullable: true,
  });
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

test.each([true, false])('optional fields (cleanUp: %s)', async (cleanUp) => {
  class BookDto extends createZodDto(
    z.object({
      title: z.string().optional(),
    }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    createBook(@Body() book: BookDto) {
      return book;
    }
  }

  const doc = await getSwaggerDoc(BookController, { cleanUp });
  expect(get(doc, 'components.schemas.BookDto')).toEqual({
    type: 'object',
    properties: {
      title: {
        type: 'string',
      },
    },
  });
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

test('arrays', async () => {
  class BookDto extends createZodDto(
    z.object({
      title: z.string(),
    }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    @ApiBody({ type: [BookDto] })
    createBook(@Body() book: BookDto[]) {
      return book;
    }
  }

  const doc = await getSwaggerDoc(BookController);

  expect(doc).toEqual(
    expect.objectContaining({
      components: {
        schemas: {
          BookDto: {
            properties: {
              title: {
                type: 'string',
              },
            },
            required: ['title'],
            type: 'object',
          },
        },
      },
      paths: {
        '/': {
          post: {
            operationId: 'BookController_createBook',
            parameters: [],
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/BookDto',
                    },
                  },
                },
              },
              required: true,
            },
            responses: expect.anything(),
            tags: ['Book'],
          },
        },
      },
    }),
  );
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

test('direct array schemas', async () => {
  class BookListDto extends createZodDto(
    z.array(z.object({ title: z.string() })),
  ) {}

  @Controller('books')
  class BookController {
    constructor() {}

    @Post()
    @ApiResponse({
      status: 200,
      description: 'Batch create books',
      type: BookListDto,
    })
    createBooks(@Body() books: BookListDto) {
      for (const book of books) {
        console.log(book.title);
      }

      return [];
    }
  }

  const doc = await getSwaggerDoc(BookController);
  expect(doc.components?.schemas).toEqual({
    BookListDto: expect.objectContaining({
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
          },
        },
        required: ['title'],
      },
    }),
  });
  expect(
    get(
      doc,
      'paths./books.post.requestBody.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/BookListDto');
  expect(
    get(
      doc,
      'paths./books.post.responses.200.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/BookListDto');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

test('throws error if using array DTO for parameters', async () => {
  class BookListDto extends createZodDto(
    z.array(z.object({ title: z.string() })),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    createBooks(@Query() _books: BookListDto) {
      return [];
    }
  }

  await expect(getSwaggerDoc(BookController)).rejects.toThrow(
    '[cleanupOpenApiDoc] Query or url parameters must be an object type',
  );
});
// sync-tests:end
