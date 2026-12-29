/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  Body,
  Controller,
  Get,
  Options,
  Param,
  Post,
  Query,
  QueryMethod,
} from '@nestjs/common';
import {
  ApiBody,
  ApiExtraModels,
  ApiOkResponse,
  ApiProperty,
  ApiQuery,
  ApiResponse,
  DocumentBuilder,
  getSchemaPath,
  SwaggerModule,
} from '@nestjs/swagger';
import { IsString } from 'class-validator';
import get from 'lodash/get';
import {
  cleanupOpenApiDoc,
  createZodDto,
  ZodResponse,
  ZodSerializerDto,
} from 'nestjs-zod';
import request from 'supertest';
import { z } from 'zod';
import {
  createApp,
  getOpenApiErrors,
  getSwaggerDoc,
  PREFIX,
  setupApp,
  testPayload,
} from './helpers';

beforeEach(() => {
  z.globalRegistry.clear();
});

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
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

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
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

// sync-tests:expected-versions latest, 4.0.0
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
        anyOf: [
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

// sync-tests:expected-versions latest, 4.0.0
test('issue#505 - converts falsy literals to enum in OpenAPI 3.0', async () => {
  // `z.literal('')`, `0` and `false` are 2020-12 `const`s too.  Nothing else
  // in this DTO is 3.1 syntax, so they alone must trigger the conversion
  class BookDto extends createZodDto(
    z.object({
      subtitle: z.literal(''),
      edition: z.literal(0),
      archived: z.literal(false),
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
  expect(get(doc, 'components.schemas.BookDto.properties.subtitle')).toEqual({
    type: 'string',
    enum: [''],
  });
  expect(get(doc, 'components.schemas.BookDto.properties.edition')).toEqual({
    type: 'number',
    enum: [0],
  });
  expect(get(doc, 'components.schemas.BookDto.properties.archived')).toEqual({
    type: 'boolean',
    enum: [false],
  });
  expect(JSON.stringify(doc)).not.toContain('"const"');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

describe('issue#504 - tuples in OpenAPI 3.0', () => {
  // zod v4 documents tuples with 2020-12 `prefixItems`.  OpenAPI 3.0 has no
  // tuples, so they are documented as an array of their member types, like
  // the zod v3 converter did.  `toMatchObject` because only newer zod versions
  // emit `minItems`/`maxItems` for tuples

  // sync-tests:expected-versions latest, 4.0.0
  test('documents a tuple as an array of its member types', async () => {
    class TupleDto extends createZodDto(
      z.object({
        id: z.string().nullable(),
        pair: z.tuple([z.number(), z.enum(['A', 'B'])]),
      }),
    ) {}

    @Controller()
    class TupleController {
      constructor() {}

      @Post()
      create(@Body() body: TupleDto) {
        return body;
      }
    }

    const doc = await getSwaggerDoc(TupleController);
    expect(
      get(doc, 'components.schemas.TupleDto.properties.pair'),
    ).toMatchObject({
      type: 'array',
      items: {
        anyOf: [{ type: 'number' }, { type: 'string', enum: ['A', 'B'] }],
      },
    });
    expect(JSON.stringify(doc)).not.toContain('prefixItems');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest, 4.0.0
  test('converts a DTO whose only 3.1 syntax is a tuple', async () => {
    class TupleDto extends createZodDto(
      z.object({ pair: z.tuple([z.string(), z.string()]) }),
    ) {}

    @Controller()
    class TupleController {
      constructor() {}

      @Post()
      create(@Body() body: TupleDto) {
        return body;
      }
    }

    const doc = await getSwaggerDoc(TupleController);
    expect(
      get(doc, 'components.schemas.TupleDto.properties.pair'),
    ).toMatchObject({
      type: 'array',
      items: { anyOf: [{ type: 'string' }, { type: 'string' }] },
    });
    expect(JSON.stringify(doc)).not.toContain('prefixItems');
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest, 4.0.0
  test('documents a single-member tuple and a rest element', async () => {
    class TupleDto extends createZodDto(
      z.object({
        single: z.tuple([z.string()]),
        rest: z.tuple([z.string()]).rest(z.number()),
      }),
    ) {}

    @Controller()
    class TupleController {
      constructor() {}

      @Post()
      create(@Body() body: TupleDto) {
        return body;
      }
    }

    const doc = await getSwaggerDoc(TupleController);
    expect(
      get(doc, 'components.schemas.TupleDto.properties.single'),
    ).toMatchObject({
      type: 'array',
      items: { type: 'string' },
    });
    expect(
      get(doc, 'components.schemas.TupleDto.properties.rest'),
    ).toMatchObject({
      type: 'array',
      items: { anyOf: [{ type: 'string' }, { type: 'number' }] },
    });
    expect(JSON.stringify(doc)).not.toContain('prefixItems');
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest, 4.0.0
  test('documents a nullable tuple', async () => {
    class TupleDto extends createZodDto(
      z.object({ pair: z.tuple([z.number(), z.string()]).nullable() }),
    ) {}

    @Controller()
    class TupleController {
      constructor() {}

      @Post()
      create(@Body() body: TupleDto) {
        return body;
      }
    }

    const doc = await getSwaggerDoc(TupleController);
    expect(
      get(doc, 'components.schemas.TupleDto.properties.pair'),
    ).toMatchObject({
      type: 'array',
      items: { anyOf: [{ type: 'number' }, { type: 'string' }] },
      nullable: true,
    });
    expect(JSON.stringify(doc)).not.toContain('prefixItems');
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest, 4.0.0
  test('converts 3.1 syntax inside tuple members', async () => {
    class TupleDto extends createZodDto(
      z.object({
        pair: z.tuple([z.literal('tour'), z.number().positive()]),
      }),
    ) {}

    @Controller()
    class TupleController {
      constructor() {}

      @Post()
      create(@Body() body: TupleDto) {
        return body;
      }
    }

    const doc = await getSwaggerDoc(TupleController);
    expect(
      get(doc, 'components.schemas.TupleDto.properties.pair'),
    ).toMatchObject({
      type: 'array',
      items: {
        anyOf: [
          { type: 'string', enum: ['tour'] },
          { type: 'number', minimum: 0, exclusiveMinimum: true },
        ],
      },
    });
    expect(JSON.stringify(doc)).not.toContain('"const"');
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest, 4.0.0
  test('references a named schema inside a tuple', async () => {
    const Author = z.object({ name: z.string() }).meta({ id: 'Author' });

    class TupleDto extends createZodDto(
      z.object({ pair: z.tuple([z.string(), Author]) }),
    ) {}

    @Controller()
    class TupleController {
      constructor() {}

      @Post()
      create(@Body() body: TupleDto) {
        return body;
      }
    }

    const doc = await getSwaggerDoc(TupleController);
    expect(
      get(doc, 'components.schemas.TupleDto.properties.pair'),
    ).toMatchObject({
      type: 'array',
      items: {
        anyOf: [{ type: 'string' }, { $ref: '#/components/schemas/Author' }],
      },
    });
    expect(get(doc, 'components.schemas.Author')).toMatchObject({
      type: 'object',
      properties: { name: { type: 'string' } },
    });
    expect(JSON.stringify(doc)).not.toContain('prefixItems');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });
});

describe('issue#473', () => {
  // zod >= 4.5 compacts unions of bare types into `type: ['string', 'number']`.
  // This is valid JSON Schema (and OpenAPI 3.1), so it is preserved as-is
  // sync-tests:expected-versions latest, mini
  test('unions in OpenAPI 3.1', async () => {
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

    const doc = await getSwaggerDoc(BookController, { version: '3.1' });
    expect(get(doc, 'components.schemas.BookDto')).toEqual({
      properties: {
        id: {
          type: ['string', 'number'],
        },
      },
      required: ['id'],
      type: 'object',
    });

    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
  });

  // sync-tests:expected-versions latest, mini
  test('nullable fields in OpenAPI 3.1', async () => {
    class BookDto extends createZodDto(
      z.object({
        title: z.nullable(z.string()),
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

    const doc = await getSwaggerDoc(BookController, { version: '3.1' });
    expect(get(doc, 'components.schemas.BookDto.properties.title')).toEqual({
      type: ['string', 'null'],
    });

    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
  });

  // sync-tests:expected-versions latest
  test('nullable fields in referenced schema in OpenAPI 3.1', async () => {
    const Author = z
      .object({
        name: z.string().nullable(),
      })
      .meta({ id: 'Author' });

    class BookDto extends createZodDto(
      z.object({
        author: Author,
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

    const doc = await getSwaggerDoc(BookController, { version: '3.1' });
    expect(get(doc, 'components.schemas.Author.properties.name')).toEqual({
      type: ['string', 'null'],
    });

    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
  });

  // sync-tests:expected-versions latest
  test('nullable query parameters in OpenAPI 3.0', async () => {
    class QueryDto extends createZodDto(
      z.object({
        name: z.string().nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Get()
      getBooks(@Query() query: QueryDto) {
        return query;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'name',
        required: true,
        schema: {
          type: 'string',
          nullable: true,
        },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest
  test('nullable fields nested in arrays and objects in OpenAPI 3.0', async () => {
    class BookDto extends createZodDto(
      z.object({
        title: z.string().nullable(),
        tags: z.array(z.string().nullable()),
        author: z.object({
          name: z.string().nullable(),
        }),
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
      title: {
        type: 'string',
        nullable: true,
      },
      tags: {
        type: 'array',
        items: {
          type: 'string',
          nullable: true,
        },
      },
      author: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            nullable: true,
          },
        },
        required: ['name'],
      },
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest
  test('nullable fields with metadata in OpenAPI 3.0', async () => {
    class BookDto extends createZodDto(
      z.object({
        title: z.string().nullable().meta({ example: 'Dune' }),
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
      example: 'Dune',
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  // sync-tests:expected-versions latest
  test('multi-type unions with null in OpenAPI 3.0', async () => {
    class BookDto extends createZodDto(
      z.object({
        id: z.union([z.string(), z.number(), z.null()]),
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
    expect(get(doc, 'components.schemas.BookDto.properties.id')).toEqual({
      anyOf: [
        {
          type: 'string',
        },
        {
          type: 'number',
        },
      ],
      nullable: true,
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });
});

// sync-tests:expected-versions latest, mini
test('intersections different types', async () => {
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
    properties: {
      numPages: {
        allOf: [
          {
            type: 'string',
          },
          {
            type: 'number',
          },
        ],
      },
    },
    required: ['numPages'],
    type: 'object',
  });
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 3, 4.0.0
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

// sync-tests:expected-versions latest, 4.0.0
test('issue#397 - cleans up description marker', async () => {
  class QueryParamsDto extends createZodDto(
    z
      .object({
        filter: z.string(),
      })
      .describe('My query params'),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Get()
    getBooks(@Query() _query: QueryParamsDto) {
      return [];
    }
  }

  const doc = await getSwaggerDoc(BookController, { cleanUp: true });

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
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#349', () => {
  test('keeps nullable referenced schema valid in OpenAPI 3.0 using allOf', async () => {
    const Author = z
      .object({
        name: z.string(),
      })
      .meta({ id: 'Author' });

    class BookDto extends createZodDto(
      z.object({
        author: Author.nullable(),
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
    expect(get(doc, 'components.schemas.BookDto.properties.author')).toEqual({
      allOf: [{ $ref: '#/components/schemas/Author' }],
      nullable: true,
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('keeps nullable referenced schema valid in OpenAPI 3.0 for query parameters', async () => {
    const Author = z
      .object({
        name: z.string().nullable(),
      })
      .meta({ id: 'Author' });

    class QueryDto extends createZodDto(
      z.object({
        author: Author.nullable(),
      }),
    ) {}

    @Controller()
    class BookController {
      constructor() {}

      @Get()
      getBooks(@Query() query: QueryDto) {
        return query;
      }
    }

    const doc = await getSwaggerDoc(BookController);
    expect(get(doc, 'components.schemas.Author.properties.name')).toEqual({
      type: 'string',
      nullable: true,
    });
    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'author',
        required: true,
        schema: {
          allOf: [{ $ref: '#/components/schemas/Author' }],
          nullable: true,
        },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('marks parent anyOf schema nullable for multi-variant unions', async () => {
    class BookDto extends createZodDto(
      z.object({
        author: z.object({
          name: z.union([z.string(), z.number(), z.null()]),
        }),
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
    expect(
      get(doc, 'components.schemas.BookDto.properties.author.properties.name'),
    ).toEqual({
      anyOf: [
        {
          type: 'string',
        },
        {
          type: 'number',
        },
      ],
      nullable: true,
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#374 - adds null literal to enum array when nullable', async () => {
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

// sync-tests:expected-versions latest, 4.0.0
test('nullable fields in referenced schema', async () => {
  const Author = z
    .object({
      name: z.string().nullable(),
    })
    .meta({ id: 'Author' });

  class BookDto extends createZodDto(
    z.object({
      author: Author,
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
  expect(get(doc, 'components.schemas.Author.properties.name')).toEqual({
    type: 'string',
    nullable: true,
  });
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#313 - nullable fields with metadata', async () => {
  const Author = z
    .object({
      name: z.string().nullable().meta({ example: 'John' }),
    })
    .meta({ id: 'Author' });

  class BookDto extends createZodDto(
    z.object({
      author: Author,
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
  expect(get(doc, 'components.schemas.Author.properties.name')).toEqual({
    type: 'string',
    nullable: true,
    example: 'John',
  });
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 3, 4.0.0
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

// sync-tests:expected-versions latest, 3, 4.0.0, 4.0.0/mini, mini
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

// sync-tests:expected-versions latest, 3, 4.0.0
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

// sync-tests:expected-versions latest, 3, 4.0.0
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

// sync-tests:expected-versions latest, 4.0.0
test('named schemas', async () => {
  class BookDto extends createZodDto(
    z
      .object({
        title: z.string(),
      })
      .meta({ id: 'Book' }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    @ApiOkResponse({ type: BookDto })
    createBook(@Body() book: BookDto) {
      return book;
    }
  }

  const doc = await getSwaggerDoc(BookController);

  // Renames the schema component itself
  expect(Object.keys(doc.components?.schemas || {})).toEqual(['Book']);

  // Renames the reference to the schema
  expect(
    get(doc, 'paths./.post.requestBody.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/Book');
  expect(
    get(doc, 'paths./.post.responses.200.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/Book');
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#508 - rewrites refs in query and options operations', async () => {
  class IdsDto extends createZodDto(
    z.object({ ids: z.array(z.string()) }).meta({ id: 'Ids' }),
  ) {}

  @Controller()
  class ThingsController {
    @QueryMethod('query')
    @ApiOkResponse({ type: IdsDto })
    queryThings(@Body() _body: IdsDto) {
      return {};
    }

    @Options('options')
    @ApiOkResponse({ type: IdsDto })
    optionsThings(@Body() _body: IdsDto) {
      return {};
    }
  }

  const app = await createApp(ThingsController);
  // HTTP QUERY is an OpenAPI 3.2 path item field. NestJS 12 omits
  // `@QueryMethod()` routes from earlier OpenAPI versions.
  const doc = cleanupOpenApiDoc(
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setOpenAPIVersion('3.2.0').build(),
    ),
  );

  for (const [path, method] of [
    ['/query', 'query'],
    ['/options', 'options'],
  ] as const) {
    expect(
      get(
        doc,
        `paths.${path}.${method}.requestBody.content.application/json.schema.$ref`,
      ),
    ).toEqual('#/components/schemas/Ids');
    expect(
      get(
        doc,
        `paths.${path}.${method}.responses.200.content.application/json.schema.$ref`,
      ),
    ).toEqual('#/components/schemas/Ids');
  }
});

// sync-tests:expected-versions latest, 4.0.0
test('with nested named schema', async () => {
  const Author = z.object({ name: z.string() }).meta({ id: 'Author' });

  class BookDto extends createZodDto(
    z.object({
      title: z.string(),
      author: Author,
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

  expect(doc).toEqual(
    expect.objectContaining({
      components: {
        schemas: {
          Author: {
            properties: {
              name: {
                type: 'string',
              },
            },
            required: ['name'],
            type: 'object',
          },
          BookDto: {
            properties: {
              title: {
                type: 'string',
              },
              author: {
                $ref: '#/components/schemas/Author',
              },
            },
            required: ['title', 'author'],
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
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('named output schemas', async () => {
  class BookDto extends createZodDto(
    z
      .object({
        title: z.string(),
        author: z.string().default('unknown'),
      })
      .meta({ id: 'Book2' }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    @ApiOkResponse({ type: BookDto.Output })
    getBook(@Body() book: BookDto) {
      return book;
    }
  }

  const doc = await getSwaggerDoc(BookController, {
    version: '3.1',
  });

  // Renames the schema component itself
  expect(Object.keys(doc.components?.schemas || {})).toEqual([
    'Book2',
    'Book2_Output',
  ]);

  // Renames the reference to the schema
  expect(
    get(doc, 'paths./.post.requestBody.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/Book2');
  expect(
    get(doc, 'paths./.post.responses.200.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/Book2_Output');

  // Ensure Book2 is the input version of the schema and Book2_Output is the output version of the schema
  expect(get(doc, 'components.schemas.Book2.required')).toEqual(['title']);
  expect(get(doc, 'components.schemas.Book2_Output.required')).toEqual([
    'title',
    'author',
  ]);

  // IDs should be correct
  expect(get(doc, 'components.schemas.Book2')).toBeTruthy();
  expect(get(doc, 'components.schemas.Book2_Output')).toBeTruthy();
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('output schemas with named sub-schemas', async () => {
  const Author = z.object({ name: z.string() }).meta({ id: 'Author' });

  class BookDto extends createZodDto(
    z.object({
      title: z.string(),
      author: Author,
    }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    @ApiOkResponse({ type: BookDto.Output })
    getBook() {
      return {};
    }
  }

  const doc = await getSwaggerDoc(BookController, {
    version: '3.1',
  });

  // Both the DTO and the nested zod schema should be renamed and suffixed with _Output
  expect(Object.keys(doc.components?.schemas || {})).toEqual([
    'Author_Output',
    'BookDto_Output',
  ]);

  // Renames the reference to the schema
  expect(
    get(doc, 'paths./.post.responses.200.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/BookDto_Output');
  expect(
    get(doc, 'components.schemas.BookDto_Output.properties.author.$ref'),
  ).toEqual('#/components/schemas/Author_Output');

  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('properly adds sub-schemas for array schemas', async () => {
  const Author = z
    .object({ name: z.string() })
    .meta({ id: 'Author3459835601' });

  class BookDto extends createZodDto(z.array(Author)) {}

  @Controller()
  class BookController {
    constructor() {}

    @Post()
    @ApiOkResponse({ type: BookDto.Output })
    getBook() {
      return {};
    }
  }

  const doc = await getSwaggerDoc(BookController);
  expect(Object.keys(doc.components?.schemas || {})).toEqual([
    'Author3459835601_Output',
    'BookDto_Output',
  ]);
  expect(get(doc, 'components.schemas.BookDto_Output.items.$ref')).toEqual(
    '#/components/schemas/Author3459835601_Output',
  );
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#304 - array schema with .meta({ id }) uses id for OpenAPI schema name', async () => {
  const BookSchema = z
    .object({ title: z.string() })
    .meta({ id: 'Book', title: 'Book' });
  const BookListSchema = z
    .array(BookSchema)
    .meta({ id: 'BookList', title: 'BookList' });

  class BookListDto extends createZodDto(BookListSchema) {}

  @Controller()
  class BookController {
    @Post()
    @ApiOkResponse({ type: BookListDto.Output })
    getBooks() {
      return [];
    }
  }

  const doc = await getSwaggerDoc(BookController, {
    version: '3.1',
  });

  expect(Object.keys(doc.components?.schemas || {})).toContain(
    'BookList_Output',
  );
  expect(Object.keys(doc.components?.schemas || {})).not.toContain(
    'BookListDto_Output',
  );
  expect(
    get(doc, 'paths./.post.responses.200.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/BookList_Output');
  expect(get(doc, 'components.schemas.BookList_Output.title')).toEqual(
    'BookList',
  );
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#359 - components.schemas entries do not include a top-level id field', async () => {
  const Author = z.object({ name: z.string() }).meta({ id: 'Author' });

  class BookDto extends createZodDto(
    z
      .object({
        title: z.string(),
        author: Author,
      })
      .meta({ id: 'Book' }),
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

  expect(doc.components?.schemas).toBeDefined();
  for (const schemaName of Object.keys(doc.components!.schemas!)) {
    expect(doc.components!.schemas![schemaName]).not.toHaveProperty('id');
  }
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('query param union', async () => {
  class QueryParamsDto extends createZodDto(
    z.object({
      filter: z.union([z.string(), z.number()]),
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

  const doc = await getSwaggerDoc(BookController);

  expect(get(doc, 'paths./.get.parameters')).toEqual([
    {
      in: 'query',
      name: 'filter',
      required: true,
      schema: {
        anyOf: [
          {
            type: 'string',
          },
          {
            type: 'number',
          },
        ],
      },
    },
  ]);
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// zod < 4.4.2 marks `z.preprocess(fn, schema.default(x))` as required in
// input JSON schemas, so this test only runs against the latest version
// https://github.com/colinhacks/zod/pull/5929
// sync-tests:expected-versions latest
test('issue#425 - preprocessed fields with defaults are optional', async () => {
  const stringToNumber = (value: unknown) =>
    typeof value === 'string' ? Number(value) : value;

  class PaginationQueryDto extends createZodDto(
    z
      .object({
        pageIndex: z
          .preprocess(stringToNumber, z.int().min(0).default(0))
          .describe('Page index'),
        pageSize: z
          .preprocess(stringToNumber, z.int().min(1).max(100).default(10))
          .describe('Page size'),
        search: z.string(),
      })
      .meta({ id: 'PaginationQuery' }),
    { codec: true },
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Get()
    getBooks(@Query() _query: PaginationQueryDto) {
      return [];
    }

    @Post()
    createBook(@Body() _body: PaginationQueryDto) {
      return {};
    }
  }

  const doc = await getSwaggerDoc(BookController);

  expect(get(doc, 'paths./.get.parameters')).toMatchObject([
    { name: 'pageIndex', required: false },
    { name: 'pageSize', required: false },
    { name: 'search', required: true },
  ]);
  expect(get(doc, 'components.schemas.PaginationQuery.required')).toEqual([
    'search',
  ]);
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('query param with nested named schema', async () => {
  const BooleanString = z.enum(['true', 'false']).meta({ id: 'BooleanString' });

  class QueryParamsDto extends createZodDto(
    z.object({
      published: BooleanString,
      banned: BooleanString,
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

  const doc = await getSwaggerDoc(BookController);

  expect(doc.components?.schemas).toEqual({
    BooleanString: {
      enum: ['true', 'false'],
      type: 'string',
    },
  });

  expect(get(doc, 'paths./.get.parameters')).toEqual([
    {
      in: 'query',
      name: 'published',
      required: true,
      schema: {
        $ref: '#/components/schemas/BooleanString',
      },
    },
    {
      in: 'query',
      name: 'banned',
      required: true,
      schema: {
        $ref: '#/components/schemas/BooleanString',
      },
    },
  ]);
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('removes -parent-id from query param', async () => {
  class QueryParamsDto extends createZodDto(
    z
      .object({
        published: z.enum(['true', 'false']),
      })
      .meta({ id: 'QueryParams' }),
  ) {}

  @Controller()
  class BookController {
    constructor() {}

    @Get()
    getBooks(@Query() _query: QueryParamsDto) {
      return [];
    }
  }

  const doc = await getSwaggerDoc(BookController);
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('allows mixing class-validator and zod schemas', async () => {
  class BookDto extends createZodDto(
    z.object({
      title: z.string(),
    }),
  ) {}

  class FruitDto {
    @IsString()
    @ApiProperty()
    name!: string;
  }

  @Controller()
  class MyController {
    constructor() {}

    @Post('/book')
    createBook(@Body() book: BookDto) {
      return book;
    }

    @Post('/fruit')
    createFruit(@Body() fruit: FruitDto) {
      return fruit;
    }
  }

  const doc = await getSwaggerDoc(MyController);
  expect(doc.components?.schemas).toEqual({
    BookDto: {
      properties: {
        title: {
          type: 'string',
        },
      },
      required: ['title'],
      type: 'object',
    },
    FruitDto: {
      properties: {
        name: {
          type: 'string',
        },
      },
      required: ['name'],
      type: 'object',
    },
  });
  expect(
    get(
      doc,
      'paths./book.post.requestBody.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/BookDto');
  expect(
    get(
      doc,
      'paths./fruit.post.requestBody.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/FruitDto');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('throws an error if a zod schema name conflicts with a class-validator schema name', async () => {
  class Fruit {
    @IsString()
    @ApiProperty()
    name!: string;
  }

  class Fruit2 extends createZodDto(
    z
      .object({
        color: z.string(),
      })
      .meta({ id: 'Fruit' }),
  ) {}

  @Controller()
  class MyController {
    constructor() {}

    @Post('/class-validator-fruit')
    createFruit1(@Body() fruit: Fruit) {
      return fruit;
    }

    @Post('/zod-fruit')
    createFruit2(@Body() fruit: Fruit2) {
      return fruit;
    }
  }

  await expect(getSwaggerDoc(MyController)).rejects.toEqual(
    new Error(
      '[cleanupOpenApiDoc] Found multiple schemas with name `Fruit`.  Please review your schemas to ensure that you are not using the same schema name for different schemas',
    ),
  );
});

// sync-tests:expected-versions latest, 4.0.0
test('throws an error if a nested zod schema name conflicts with a class-validator schema name', async () => {
  class Car {
    @IsString()
    @ApiProperty()
    name!: string;
  }

  class Car2 extends createZodDto(
    z.object({
      car: z
        .object({
          color: z.string(),
        })
        .meta({ id: 'Car' }),
    }),
  ) {}

  @Controller()
  class MyController {
    constructor() {}

    @Post('/class-validator-car')
    createCar1(@Body() car: Car) {
      return car;
    }

    @Post('/zod-car')
    createCar2(@Body() car: Car2) {
      return car;
    }
  }

  await expect(getSwaggerDoc(MyController)).rejects.toEqual(
    new Error(
      '[cleanupOpenApiDoc] Found multiple schemas with name `Car`.  Please review your schemas to ensure that you are not using the same schema name for different schemas',
    ),
  );
});

// sync-tests:expected-versions latest, 4.0.0
test('throws an error if a named schema nested in a query param conflicts with a class-validator schema name', async () => {
  class Chair {
    @IsString()
    @ApiProperty()
    name!: string;
  }

  class Chair2 extends createZodDto(
    z.object({
      chair: z.enum(['oak', 'pine']).meta({ id: 'Chair' }),
    }),
  ) {}

  @Controller()
  class MyController {
    constructor() {}

    @Post()
    createChair(@Body() chair: Chair) {
      return chair;
    }

    @Get()
    getChair(@Query() query: Chair2) {
      return query;
    }
  }

  await expect(getSwaggerDoc(MyController)).rejects.toEqual(
    new Error(
      '[cleanupOpenApiDoc] Found multiple schemas with name `Chair`.  Please review your schemas to ensure that you are not using the same schema name for different schemas',
    ),
  );
});

// sync-tests:expected-versions latest, 4.0.0
test('allows using the same schema as a root DTO and a nested DTO', async () => {
  const Product = z
    .object({
      name: z.string(),
    })
    .meta({ id: 'Product' });

  class ProductDto extends createZodDto(Product) {}

  class RequestBodyDto extends createZodDto(
    z.object({
      product: Product,
    }),
  ) {}

  @Controller()
  class MyController {
    constructor() {}

    @Post('/products1')
    createProduct(@Body() product: ProductDto) {
      return product;
    }

    @Post('/products2')
    createProduct2(@Body() product: RequestBodyDto) {
      return product;
    }
  }

  const doc = await getSwaggerDoc(MyController);
  expect(doc).toEqual(
    expect.objectContaining({
      components: {
        schemas: {
          RequestBodyDto: {
            type: 'object',
            properties: {
              product: {
                $ref: '#/components/schemas/Product',
              },
            },
            required: ['product'],
          },
          Product: {
            properties: {
              name: {
                type: 'string',
              },
            },
            required: ['name'],
            type: 'object',
          },
        },
      },
      paths: {
        '/products1': {
          post: expect.objectContaining({
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Product',
                  },
                },
              },
              required: true,
            },
          }),
        },
        '/products2': {
          post: expect.objectContaining({
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/RequestBodyDto',
                  },
                },
              },
              required: true,
            },
          }),
        },
      },
    }),
  );
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('recursive schemas', async () => {
  const Node = z.object({
    name: z.string(),
    get children() {
      return z.array(Node);
    },
  });

  class NodeDto extends createZodDto(Node) {}

  @Controller()
  class WorkflowController {
    constructor() {}

    @Post()
    createWorkflow(@Body() workflow: NodeDto) {
      return workflow;
    }
  }

  const doc = await getSwaggerDoc(WorkflowController);
  expect(doc.components?.schemas).toEqual({
    NodeDto: {
      properties: {
        children: {
          items: {
            $ref: '#/components/schemas/NodeDto',
          },
          type: 'array',
        },
        name: {
          type: 'string',
        },
      },
      required: ['name', 'children'],
      type: 'object',
    },
  });
  expect(
    get(doc, 'paths./.post.requestBody.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/NodeDto');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('recursive named schemas', async () => {
  const Node = z
    .object({
      name: z.string(),
      get children() {
        return z.array(Node);
      },
    })
    .meta({ id: 'Node' });

  class NodeDto extends createZodDto(Node) {}

  @Controller()
  class WorkflowController {
    constructor() {}

    @Post()
    createWorkflow(@Body() workflow: NodeDto) {
      return workflow;
    }
  }

  const doc = await getSwaggerDoc(WorkflowController, {
    version: '3.1',
  });
  expect(doc.components?.schemas).toEqual({
    Node: {
      properties: {
        children: {
          items: {
            $ref: '#/components/schemas/Node',
          },
          type: 'array',
        },
        name: {
          type: 'string',
        },
      },
      required: ['name', 'children'],
      type: 'object',
    },
  });
  expect(
    get(doc, 'paths./.post.requestBody.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/Node');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('mutually recursive schemas', async () => {
  const User = z.object({
    name: z.string(),
    get posts() {
      return z.array(BlogPost);
    },
  });

  const BlogPost = z.object({
    title: z.string(),
    get author() {
      return User;
    },
  });

  class UserDto extends createZodDto(User) {}

  @Controller()
  class MyController {
    constructor() {}

    @Post()
    createUser(@Body() user: UserDto) {
      return user;
    }
  }

  const doc = await getSwaggerDoc(MyController);
  expect(doc.components?.schemas).toEqual({
    UserDto: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
        },
        posts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              author: {
                $ref: '#/components/schemas/UserDto',
              },
              title: {
                type: 'string',
              },
            },
            required: ['title', 'author'],
          },
        },
      },
      required: ['name', 'posts'],
    },
  });
  expect(
    get(doc, 'paths./.post.requestBody.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/UserDto');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('mutually recursive named schemas', async () => {
  const User = z
    .object({
      name: z.string(),
      get posts() {
        return z.array(BlogPost);
      },
    })
    .meta({ id: 'User' });

  const BlogPost = z
    .object({
      title: z.string(),
      get author() {
        return User;
      },
    })
    .meta({ id: 'BlogPost' });

  class UserDto extends createZodDto(User) {}

  @Controller()
  class MyController {
    constructor() {}

    @Post()
    createUser(@Body() user: UserDto) {
      return user;
    }
  }

  const doc = await getSwaggerDoc(MyController, {
    version: '3.1',
  });
  expect(doc.components?.schemas).toEqual({
    BlogPost: {
      properties: {
        author: {
          $ref: '#/components/schemas/User',
        },
        title: {
          type: 'string',
        },
      },
      required: ['title', 'author'],
      type: 'object',
    },
    User: {
      properties: {
        name: {
          type: 'string',
        },
        posts: {
          type: 'array',
          items: {
            $ref: '#/components/schemas/BlogPost',
          },
        },
      },
      required: ['name', 'posts'],
      type: 'object',
    },
  });
  expect(
    get(doc, 'paths./.post.requestBody.content.application/json.schema.$ref'),
  ).toEqual('#/components/schemas/User');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('recursive unnamed sub-schemas', async () => {
  const Dog = z.object({
    name: z.string(),
    // In this case where zod needs to reference a schema that has no
    // explicit ID, it generates a def anyway and names it
    // `__schema{number}`.  This causes us problems, because __schema0 is
    // not a unique def key name, so it will clash if consumers use
    // recursive schemas multiple times.  To fix this, `cleanupOpenApiDoc`
    // should prefix `__schema0` with the root schema name
    // (e.g. `DogPersonDto__schema0` or `CatPersonDto__schema0` instead of just `__schema0`)
    get mother() {
      return Dog;
    },
  });

  const DogPerson = z.object({
    name: z.string(),
    dog: Dog,
  });

  class DogPersonDto extends createZodDto(DogPerson) {}

  const Cat = z.object({
    name: z.string(),
    litterBoxFull: z.boolean(),
    get mother() {
      return Cat;
    },
  });

  const CatPerson = z.object({
    name: z.string(),
    cat: Cat,
  });

  class CatPersonDto extends createZodDto(CatPerson) {}

  @Controller()
  class MyController {
    constructor() {}

    @Get('/dog-person')
    @ApiResponse({
      type: DogPersonDto,
    })
    getDogPerson() {
      return {};
    }

    @Get('/cat-person')
    @ApiResponse({
      type: CatPersonDto,
    })
    getCatPerson() {
      return {};
    }
  }

  const doc = await getSwaggerDoc(MyController);
  expect(doc.components?.schemas).toEqual({
    CatPersonDto: expect.objectContaining({
      type: 'object',
      properties: expect.objectContaining({
        cat: {
          $ref: '#/components/schemas/CatPersonDto__schema0',
        },
      }),
    }),
    CatPersonDto__schema0: expect.objectContaining({
      type: 'object',
      properties: expect.objectContaining({
        mother: {
          $ref: '#/components/schemas/CatPersonDto__schema0',
        },
      }),
    }),
    DogPersonDto: expect.objectContaining({
      type: 'object',
      properties: expect.objectContaining({
        dog: {
          $ref: '#/components/schemas/DogPersonDto__schema0',
        },
      }),
    }),
    DogPersonDto__schema0: expect.objectContaining({
      type: 'object',
      properties: expect.objectContaining({
        mother: {
          $ref: '#/components/schemas/DogPersonDto__schema0',
        },
      }),
    }),
  });
  expect(
    get(
      doc,
      'paths./cat-person.get.responses.default.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/CatPersonDto');
  expect(
    get(
      doc,
      'paths./dog-person.get.responses.default.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/DogPersonDto');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('recursive unnamed sub-schema with record', async () => {
  const Dog = z.object({
    name: z.string(),
    get children() {
      return z.record(z.string(), Dog);
    },
  });

  const DogPerson = z.object({
    name: z.string(),
    dog: Dog,
  });

  class DogPersonDto extends createZodDto(DogPerson) {}

  @Controller()
  class MyController {
    constructor() {}

    @Get('/dog-person')
    @ApiResponse({
      type: DogPersonDto,
    })
    getDogPerson() {
      return {};
    }
  }

  const doc = await getSwaggerDoc(MyController);
  expect(doc.components?.schemas).toEqual({
    DogPersonDto: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
        },
        dog: {
          $ref: '#/components/schemas/DogPersonDto__schema0',
        },
      },
      required: ['name', 'dog'],
    },
    DogPersonDto__schema0: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
        },
        children: {
          type: 'object',
          additionalProperties: {
            $ref: '#/components/schemas/DogPersonDto__schema0',
          },
        },
      },
      required: ['name', 'children'],
    },
  });
  expect(
    get(
      doc,
      'paths./dog-person.get.responses.default.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/DogPersonDto');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('throws an error if trying to use recursive schemas in parameters', async () => {
  const QueryParams = z.object({
    name: z.string(),
    get nestedQueryParams() {
      return z.array(QueryParams);
    },
  });

  class QueryParamsDto extends createZodDto(QueryParams) {}

  @Controller()
  class MyController {
    constructor() {}

    @Get()
    getThing(@Query() query: QueryParamsDto) {
      return query;
    }
  }

  await expect(getSwaggerDoc(MyController)).rejects.toEqual(
    new Error(
      '[cleanupOpenApiDoc] Recursive schemas are not supported for parameters',
    ),
  );
});

// sync-tests:expected-versions latest, 4.0.0
test('throws an error if trying to use a named schema that is recursive with the root schema in parameters', async () => {
  const NestedQueryParams = z
    .object({
      get nestedQueryParams() {
        return QueryParams;
      },
    })
    .meta({ id: 'NestedQueryParams' });

  const QueryParams = z.object({
    name: z.string(),
    nestedQueryParams: NestedQueryParams,
  });

  class QueryParamsDto extends createZodDto(QueryParams) {}

  @Controller()
  class MyController {
    constructor() {}

    @Get()
    getThing(@Query() query: QueryParamsDto) {
      return query;
    }
  }

  await expect(getSwaggerDoc(MyController)).rejects.toEqual(
    new Error(
      '[cleanupOpenApiDoc] Recursive schemas are not supported for parameters',
    ),
  );
});

// sync-tests:expected-versions latest
test('does not touch refs for schemas that are not from a zod dto', async () => {
  class MySchema {
    @ApiProperty({
      type: 'array',
      items: {
        $ref: '#/$defs/MyThing',
      },
    })
    things!: unknown[];
  }

  class MyQueryParams {
    @ApiProperty({
      type: 'array',
      items: {
        $ref: '#/$defs/MyFilter',
      },
    })
    filters!: unknown[];
  }

  @Controller()
  class MyController {
    constructor() {}

    @Post()
    createThing(@Query() query: MyQueryParams, @Body() thing: MySchema) {
      return thing;
    }
  }

  const doc = await getSwaggerDoc(MyController);
  expect(
    get(doc, 'components.schemas.MySchema.properties.things.items.$ref'),
  ).toEqual('#/$defs/MyThing');
  expect(get(doc, 'paths./.post.parameters[0].schema.items.$ref')).toEqual(
    '#/$defs/MyFilter',
  );
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
});

// sync-tests:expected-versions latest, 4.0.0
test('add title metadata', async () => {
  const Node = z
    .object({
      name: z.string(),
    })
    .meta({
      id: 'Node',
      title: 'Node',
    });

  class NodeDto extends createZodDto(Node) {}

  @Controller()
  class WorkflowController {
    constructor() {}

    @Post()
    createWorkflow(@Body() workflow: NodeDto) {
      return workflow;
    }
  }

  const doc = await getSwaggerDoc(WorkflowController, {
    version: '3.1',
  });
  expect(doc.components?.schemas).toEqual({
    Node: {
      title: 'Node',
      properties: {
        name: {
          type: 'string',
        },
      },
      required: ['name'],
      type: 'object',
    },
  });
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#187', () => {
  test('correctly reuses schema when used directly as a DTO and when used as a sub-schema', async () => {
    class Thing extends createZodDto(
      z.object({ name: z.string() }).meta({
        id: 'Thing',
      }),
    ) {}

    class Box extends createZodDto(z.object({ thing: Thing.schema })) {}

    @Controller()
    class ThingController {
      @Get('boxed')
      @ApiResponse({ type: Box })
      async boxed(@Body() _request: Box) {
        throw new Error();
      }

      @Get('thing')
      @ApiResponse({ type: Thing })
      async direct1Response() {
        throw new Error();
      }
    }

    const doc = await getSwaggerDoc(ThingController, { cleanUp: true });
    expect(doc.components?.schemas).toEqual({
      Box: {
        properties: {
          thing: {
            $ref: '#/components/schemas/Thing',
          },
        },
        required: ['thing'],
        type: 'object',
      },
      Thing: {
        properties: {
          name: {
            type: 'string',
          },
        },
        required: ['name'],
        type: 'object',
      },
    });
    expect(
      get(
        doc,
        'paths./boxed.get.responses.default.content.application/json.schema.$ref',
      ),
    ).toEqual('#/components/schemas/Box');
    expect(
      get(
        doc,
        'paths./thing.get.responses.default.content.application/json.schema.$ref',
      ),
    ).toEqual('#/components/schemas/Thing');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('correctly reuses schema when used directly as an Output DTO and when used as a sub-schema', async () => {
    class Thing2 extends createZodDto(
      z.object({ nameObj: z.object({ name: z.string() }) }).meta({
        id: 'Thing2',
      }),
    ) {}

    class Box extends createZodDto(z.object({ thing: Thing2.schema })) {}

    @Controller()
    class ThingController {
      @Get('boxed')
      @ApiResponse({ type: Box.Output })
      async boxed(@Body() _request: Box) {
        throw new Error();
      }

      @Get('thing2')
      @ApiResponse({ type: Thing2.Output })
      async direct1Response() {
        throw new Error();
      }
    }

    const doc = await getSwaggerDoc(ThingController, { cleanUp: true });
    expect(doc.components?.schemas).toEqual({
      Box: {
        properties: {
          thing: {
            $ref: '#/components/schemas/Thing2',
          },
        },
        required: ['thing'],
        type: 'object',
      },
      Box_Output: {
        additionalProperties: false,
        properties: {
          thing: {
            $ref: '#/components/schemas/Thing2_Output',
          },
        },
        required: ['thing'],
        type: 'object',
      },
      Thing2: {
        properties: {
          nameObj: {
            properties: {
              name: {
                type: 'string',
              },
            },
            required: ['name'],
            type: 'object',
          },
        },
        required: ['nameObj'],
        type: 'object',
      },
      Thing2_Output: {
        additionalProperties: false,
        properties: {
          nameObj: {
            additionalProperties: false,
            properties: {
              name: {
                type: 'string',
              },
            },
            required: ['name'],
            type: 'object',
          },
        },
        required: ['nameObj'],
        type: 'object',
      },
    });

    expect(
      get(
        doc,
        'paths./boxed.get.responses.default.content.application/json.schema.$ref',
      ),
    ).toEqual('#/components/schemas/Box_Output');
    expect(
      get(
        doc,
        'paths./thing2.get.responses.default.content.application/json.schema.$ref',
      ),
    ).toEqual('#/components/schemas/Thing2_Output');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('correctly reuses empty schema when used directly as a DTO and when used as a sub-schema', async () => {
    class EmptyObject extends createZodDto(
      z.object({}).meta({
        id: 'EmptyObject',
      }),
    ) {}

    class BoxedEmptyObject extends createZodDto(
      z.object({ emptyObject: EmptyObject.schema }),
    ) {}

    @Controller()
    class EmptyObjectController {
      @Get('boxed')
      @ApiResponse({ type: BoxedEmptyObject })
      async boxed() {
        throw new Error();
      }

      @Get('emptyObject')
      @ApiResponse({ type: EmptyObject })
      async emptyObject() {
        throw new Error();
      }
    }

    const doc = await getSwaggerDoc(EmptyObjectController, { cleanUp: true });
    expect(doc.components?.schemas).toEqual({
      BoxedEmptyObject: {
        properties: {
          emptyObject: {
            $ref: '#/components/schemas/EmptyObject',
          },
        },
        required: ['emptyObject'],
        type: 'object',
      },
      EmptyObject: {
        type: 'object',
        properties: {},
      },
    });
    expect(
      get(
        doc,
        'paths./boxed.get.responses.default.content.application/json.schema.$ref',
      ),
    ).toEqual('#/components/schemas/BoxedEmptyObject');
    expect(
      get(
        doc,
        'paths./emptyObject.get.responses.default.content.application/json.schema.$ref',
      ),
    ).toEqual('#/components/schemas/EmptyObject');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#188 - nullable and union', async () => {
  const NullableFieldAndUnionFieldSchema = z.object({
    username: z.string().nullable(),
    union: z.union([
      z.object({
        userId: z.string(),
      }),
      z.object({
        roundId: z.string(),
      }),
    ]),
  });

  class NullableFieldAndUnionFieldDto extends createZodDto(
    NullableFieldAndUnionFieldSchema,
  ) {}

  @Controller()
  class ThingController {
    @Get('thing')
    async thing(@Body() _body: NullableFieldAndUnionFieldDto) {
      throw new Error();
    }
  }

  const doc = await getSwaggerDoc(ThingController);
  expect(doc.components?.schemas).toEqual({
    NullableFieldAndUnionFieldDto: {
      properties: {
        username: {
          type: 'string',
          nullable: true,
        },
        union: {
          anyOf: [
            {
              properties: {
                userId: {
                  type: 'string',
                },
              },
              required: ['userId'],
              type: 'object',
            },
            {
              properties: {
                roundId: {
                  type: 'string',
                },
              },
              required: ['roundId'],
              type: 'object',
            },
          ],
        },
      },
      required: ['username', 'union'],
      type: 'object',
    },
  });
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#197 - should validate when returning primitive', async () => {
  class ThingDto extends createZodDto(
    z.object({
      name: z.string(),
    }),
  ) {}

  @Controller('things')
  class ThingController {
    @Get()
    @ZodSerializerDto(ThingDto)
    async thing() {
      return 'hello';
    }
  }

  const { app } = await setupApp(ThingController);
  const response = await request(app.getHttpServer()).get('/things');
  expect(response.status).toBe(500);
  expect(response.body).toEqual({
    message: 'Internal Server Error',
    statusCode: 500,
  });
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#196 - const support', () => {
  test('should use const syntax for OpenAPI 3.1', async () => {
    class ThingDto extends createZodDto(
      z.object({
        literal: z.literal('hello'),
      }),
    ) {}

    class QueryParamsDto extends createZodDto(
      z.object({
        literal: z.literal('hello'),
      }),
    ) {}

    @Controller()
    class ThingController {
      constructor() {}

      @Get()
      @ApiResponse({ type: ThingDto })
      getThing(@Query() _query: QueryParamsDto) {
        return {};
      }
    }

    const app = await createApp(ThingController);

    // If the OpenAPI version is set directly on the openapi document, then by
    // default cleanupOpenApiDoc should use 3.1
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.1.1').build(),
      ),
    );

    expect(get(doc, 'components.schemas.ThingDto')).toEqual({
      properties: {
        literal: {
          const: 'hello',
          type: 'string',
        },
      },
      required: ['literal'],
      type: 'object',
    });
    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'literal',
        required: true,
        schema: { type: 'string', const: 'hello' },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
    expect((await getOpenApiErrors(doc, '3.0')).length).toBeGreaterThan(0);
  });

  // OpenAPI 3.0 does not support const syntax, so we should use enum syntax
  // instead with a single value
  // See: https://www.apimatic.io/blog/2021/09/migrating-to-and-from-openapi-3-1
  test('should use enum syntax for OpenAPI 3.0', async () => {
    class ThingDto extends createZodDto(
      z.object({
        literal: z.literal('hello'),
      }),
    ) {}

    class QueryParamsDto extends createZodDto(
      z.object({
        literal: z.literal('hello'),
      }),
    ) {}

    @Controller()
    class ThingController {
      constructor() {}

      @Get()
      @ApiResponse({ type: ThingDto })
      getThing(@Query() _query: QueryParamsDto) {
        return {};
      }
    }

    const app = await createApp(ThingController);

    // If the OpenAPI version is set directly on the openapi document, then by
    // default cleanupOpenApiDoc should use 3.1
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.0.0').build(),
      ),
    );

    expect(get(doc, 'components.schemas.ThingDto')).toEqual({
      properties: {
        literal: {
          enum: ['hello'],
          type: 'string',
        },
      },
      required: ['literal'],
      type: 'object',
    });
    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'literal',
        required: true,
        schema: { type: 'string', enum: ['hello'] },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#220 - has correct references when there are multiple layers of reused schemas', async () => {
  const AuthorSchema = z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .meta({ id: 'Author' });

  const BookSchema = z
    .object({
      title: z.string(),
      contributor: AuthorSchema,
    })
    .meta({ id: 'Book' });

  const LibrarySchema = z
    .object({
      name: z.string(),
      inventory: z.array(BookSchema),
    })
    .meta({ id: 'Library' });

  class Book extends createZodDto(BookSchema) {}
  class Library extends createZodDto(LibrarySchema) {}

  @Controller('catalog')
  class CatalogController {
    @Get('library')
    @ZodResponse({ type: Library })
    async getLibrary() {
      return {} as any;
    }

    @Get('books/:id')
    @ZodResponse({ type: Book })
    async getBook(@Param('id') _id: string) {
      return {} as any;
    }
  }

  const doc = await getSwaggerDoc(CatalogController, {
    version: '3.1',
  });

  expect(
    get(
      doc,
      'paths./catalog/library.get.responses.default.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/Library_Output');
  expect(
    get(
      doc,
      'paths./catalog/books/{id}.get.responses.default.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/Book_Output');

  expect(
    get(
      doc,
      'components.schemas.Library_Output.properties.inventory.items.$ref',
    ),
  ).toEqual('#/components/schemas/Book_Output');
  expect(
    get(doc, 'components.schemas.Book_Output.properties.contributor.$ref'),
  ).toEqual('#/components/schemas/Author_Output');

  expect(get(doc, 'components.schemas.Book_Output')).toBeTruthy();
  expect(get(doc, 'components.schemas.Library_Output')).toBeTruthy();
  expect(get(doc, 'components.schemas.Author_Output')).toBeTruthy();

  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#342 - should convert const to enum for falsy values like 0', async () => {
  const LiteralZeroFieldSchema = z.object({
    price: z.string().nullable(),
    paymentFrequency: z.union([
      z.literal(0),
      z.literal(3),
      z.literal(12),
      z.literal(36),
    ]),
    emptyString: z.literal(''),
    falseBoolean: z.literal(false),
  });

  class NullableFieldAndUnionFieldDto extends createZodDto(
    LiteralZeroFieldSchema,
  ) {}

  @Controller()
  class ThingController {
    @Post('thing')
    async thing(@Body() body: NullableFieldAndUnionFieldDto) {
      return body;
    }
  }

  const doc = await getSwaggerDoc(ThingController);

  // Check that the DTO schema is referenced in the request body
  expect(
    get(
      doc,
      'paths./thing.post.requestBody.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/NullableFieldAndUnionFieldDto');

  // Check the schema is generated correctly with enum values for literals including falsy values
  expect(
    get(
      doc,
      'components.schemas.NullableFieldAndUnionFieldDto.properties.price.type',
    ),
  ).toEqual('string');
  expect(
    get(
      doc,
      'components.schemas.NullableFieldAndUnionFieldDto.properties.price.nullable',
    ),
  ).toEqual(true);

  expect(
    get(
      doc,
      'components.schemas.NullableFieldAndUnionFieldDto.properties.paymentFrequency.anyOf.0.type',
    ),
  ).toEqual('number');
  expect(
    get(
      doc,
      'components.schemas.NullableFieldAndUnionFieldDto.properties.paymentFrequency.anyOf.0.enum',
    ),
  ).toEqual([0]);
  expect(
    get(
      doc,
      'components.schemas.NullableFieldAndUnionFieldDto.properties.emptyString.enum',
    ),
  ).toEqual(['']);
  expect(
    get(
      doc,
      'components.schemas.NullableFieldAndUnionFieldDto.properties.falseBoolean.enum',
    ),
  ).toEqual([false]);

  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#208 - should use deepObject style for query parameters that are objects by default', async () => {
  class QueryParamsDto extends createZodDto(
    z.object({
      filter: z.object({
        name: z.string().optional(),
        age: z.number().optional(),
      }),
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

  const doc = await getSwaggerDoc(BookController);

  expect(get(doc, 'paths./.get.parameters')).toEqual([
    {
      in: 'query',
      name: 'filter',
      required: true,
      style: 'deepObject',
      schema: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
          },
          age: {
            type: 'number',
          },
        },
      },
    },
  ]);
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#154 - sets required field correctly for query parameters', () => {
  test('required and optional primitive query params', async () => {
    class QueryParamsDto extends createZodDto(
      z.object({
        requiredFilter: z.string(),
        optionalFilter: z.string().optional(),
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

    const doc = await getSwaggerDoc(BookController);

    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'requiredFilter',
        required: true,
        schema: {
          type: 'string',
        },
      },
      {
        in: 'query',
        name: 'optionalFilter',
        required: false,
        schema: {
          type: 'string',
        },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('required and optional object query params', async () => {
    class QueryParamsDto extends createZodDto(
      z.object({
        requiredFilter: z.object({
          name: z.string(),
        }),
        optionalFilter: z
          .object({
            age: z.number(),
          })
          .optional(),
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

    const doc = await getSwaggerDoc(BookController);

    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'requiredFilter',
        required: true,
        style: 'deepObject',
        schema: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
            },
          },
          required: ['name'],
        },
      },
      {
        in: 'query',
        name: 'optionalFilter',
        required: false,
        style: 'deepObject',
        schema: {
          type: 'object',
          properties: {
            age: {
              type: 'number',
            },
          },
          required: ['age'],
        },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('required and optional object query params with optional properties', async () => {
    class QueryParamsDto extends createZodDto(
      z.object({
        requiredFilter: z.object({
          name: z.string().optional(),
        }),
        optionalFilter: z
          .object({
            age: z.number().optional(),
          })
          .optional(),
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

    const doc = await getSwaggerDoc(BookController);

    expect(get(doc, 'paths./.get.parameters')).toEqual([
      {
        in: 'query',
        name: 'requiredFilter',
        required: true,
        style: 'deepObject',
        schema: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
            },
          },
        },
      },
      {
        in: 'query',
        name: 'optionalFilter',
        required: false,
        style: 'deepObject',
        schema: {
          type: 'object',
          properties: {
            age: {
              type: 'number',
            },
          },
        },
      },
    ]);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#347 - metadata on root schema are preserved', async () => {
  const Schema = z
    .object({
      name: z.string(),
    })
    .meta({
      description: 'Schema description',
      example: { name: 'cool name' },
    });

  class Dto extends createZodDto(Schema) {}

  @Controller()
  class ApiController {
    constructor() {}

    @Post()
    createBook(@Body() _: Dto) {
      throw new Error();
    }
  }

  const doc = await getSwaggerDoc(ApiController);
  expect(get(doc, 'components.schemas.Dto.example')).toEqual({
    name: 'cool name',
  });
  expect(get(doc, 'components.schemas.Dto.description')).toEqual(
    'Schema description',
  );
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#350 - fixes $ref inside propertyNames for z.record(keySchema, valueSchema)', async () => {
  const QueueName = z.string().meta({ id: 'QueueName' });

  class QueueMapDto extends createZodDto(
    z.object({
      queues: z.record(
        QueueName,
        z.object({
          enabled: z.boolean(),
        }),
      ),
    }),
  ) {}

  @Controller()
  class QueueController {
    @Post('queues')
    createQueues(@Body() body: QueueMapDto) {
      return body;
    }
  }

  const doc = await getSwaggerDoc(QueueController, { version: '3.1' });

  expect(
    get(
      doc,
      'paths./queues.post.requestBody.content.application/json.schema.$ref',
    ),
  ).toEqual('#/components/schemas/QueueMapDto');
  expect(
    get(
      doc,
      'components.schemas.QueueMapDto.properties.queues.propertyNames.$ref',
    ),
  ).toEqual('#/components/schemas/QueueName');
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#366 - propertyNames and exclusiveMinimum/Maximum in openapi 3.0', () => {
  test('removes propertyNames from z.record() schemas for OpenAPI 3.0', async () => {
    class RecordDto extends createZodDto(
      z.object({
        data: z.record(z.string(), z.number()),
      }),
    ) {}

    @Controller()
    class RecordController {
      @Post()
      create(@Body() body: RecordDto) {
        return body;
      }
    }

    const app = await createApp(RecordController);
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.0.0').build(),
      ),
    );

    const dataSchema = get(doc, 'components.schemas.RecordDto.properties.data');
    expect(dataSchema).not.toHaveProperty('propertyNames');
    expect(dataSchema).toEqual({
      type: 'object',
      additionalProperties: { type: 'number' },
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('converts exclusiveMinimum/Maximum from number to boolean for OpenAPI 3.0', async () => {
    class BoundsDto extends createZodDto(
      z.object({
        exclusiveMin: z.number().gt(5),
        exclusiveMax: z.number().lt(10),
        inclusiveMin: z.number().gte(3),
        inclusiveMax: z.number().lte(20),
      }),
    ) {}

    @Controller()
    class BoundsController {
      @Post()
      create(@Body() body: BoundsDto) {
        return body;
      }
    }

    const app = await createApp(BoundsController);
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.0.0').build(),
      ),
    );

    const props = get(doc, 'components.schemas.BoundsDto.properties');

    expect(props?.exclusiveMin).toEqual({
      type: 'number',
      minimum: 5,
      exclusiveMinimum: true,
    });

    expect(props?.exclusiveMax).toEqual({
      type: 'number',
      maximum: 10,
      exclusiveMaximum: true,
    });

    expect(props?.inclusiveMin).toEqual({
      type: 'number',
      minimum: 3,
    });

    expect(props?.inclusiveMax).toEqual({
      type: 'number',
      maximum: 20,
    });

    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('preserves propertyNames in OpenAPI 3.1', async () => {
    class RecordDto extends createZodDto(
      z.object({
        data: z.record(z.string(), z.number()),
      }),
    ) {}

    @Controller()
    class RecordController {
      @Post()
      create(@Body() body: RecordDto) {
        return body;
      }
    }

    const app = await createApp(RecordController);
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.1.1').build(),
      ),
    );

    const dataSchema = get(doc, 'components.schemas.RecordDto.properties.data');
    expect(dataSchema).toHaveProperty('propertyNames');
    expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(1);
  });

  test('preserves exclusiveMinimum as number in OpenAPI 3.1', async () => {
    class BoundsDto extends createZodDto(
      z.object({
        value: z.number().gt(5),
      }),
    ) {}

    @Controller()
    class BoundsController {
      @Post()
      create(@Body() body: BoundsDto) {
        return body;
      }
    }

    const app = await createApp(BoundsController);
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.1.1').build(),
      ),
    );

    const valueSchema = get(
      doc,
      'components.schemas.BoundsDto.properties.value',
    );
    expect(valueSchema).toEqual({
      type: 'number',
      exclusiveMinimum: 5,
    });
    expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(1);
  });
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#448', () => {
  test('removes propertyNames from nullable record schemas for OpenAPI 3.0', async () => {
    class NullableRecordDto extends createZodDto(
      z.object({
        transferInfo: z.record(z.string(), z.any()).nullish(),
      }),
    ) {}

    @Controller()
    class NullableRecordController {
      @Post()
      create(@Body() body: NullableRecordDto) {
        return body;
      }
    }

    const app = await createApp(NullableRecordController);
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.0.0').build(),
      ),
    );

    const transferInfo = get(
      doc,
      'components.schemas.NullableRecordDto.properties.transferInfo',
    );

    expect(transferInfo).not.toHaveProperty('propertyNames');
    expect(transferInfo).toHaveProperty('nullable', true);
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('converts const and exclusiveMinimum in nullable schemas for OpenAPI 3.0', async () => {
    class NullableConversionsDto extends createZodDto(
      z.object({
        count: z.number().positive().nullable(),
        kind: z.literal('tour').nullable(),
      }),
    ) {}

    @Controller()
    class NullableConversionsController {
      @Post()
      create(@Body() body: NullableConversionsDto) {
        return body;
      }
    }

    const app = await createApp(NullableConversionsController);
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.0.0').build(),
      ),
    );

    const properties = get(
      doc,
      'components.schemas.NullableConversionsDto.properties',
    );

    expect(properties?.count).toEqual({
      type: 'number',
      minimum: 0,
      exclusiveMinimum: true,
      nullable: true,
    });
    expect(properties?.kind).toEqual({
      type: 'string',
      enum: ['tour', null],
      nullable: true,
    });
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });
});

// sync-tests:expected-versions latest, 4.0.0
test('issue#368 - prefix removed from strict objects', async () => {
  const Schema = z
    .object({
      name: z.string(),
    })
    .strict();

  class Dto extends createZodDto(Schema) {}

  @Controller()
  class ApiController {
    constructor() {}

    @Get()
    createBook(@Query() _: Dto) {
      throw new Error();
    }
  }

  const doc = await getSwaggerDoc(ApiController);
  expect(JSON.stringify(doc)).not.toContain(PREFIX);
  expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#476 - content* keywords in OpenAPI 3.0', () => {
  test('strips contentEncoding from base64 strings for OpenAPI 3.0', async () => {
    class CredentialDto extends createZodDto(
      z.object({
        secret: z.base64(),
      }),
    ) {}

    @Controller()
    class CredentialController {
      constructor() {}

      @Post()
      createCredential(@Body() credential: CredentialDto) {
        return credential;
      }
    }

    const doc = await getSwaggerDoc(CredentialController, {
      version: '3.0',
    });

    expect(
      get(doc, 'components.schemas.CredentialDto.properties.secret'),
    ).toEqual({
      type: 'string',
      format: 'base64',
      pattern: expect.any(String),
    });
    expect(JSON.stringify(doc)).not.toContain('contentEncoding');
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('strips contentEncoding from file schemas for OpenAPI 3.0', async () => {
    class UploadDto extends createZodDto(
      z.object({
        document: z.file(),
      }),
    ) {}

    @Controller()
    class UploadController {
      constructor() {}

      @Post()
      upload(@Body() body: UploadDto) {
        return body;
      }
    }

    const doc = await getSwaggerDoc(UploadController, {
      version: '3.0',
    });

    expect(
      get(doc, 'components.schemas.UploadDto.properties.document'),
    ).toEqual({
      type: 'string',
      format: 'binary',
    });
    expect(JSON.stringify(doc)).not.toContain('contentEncoding');
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('strips contentEncoding from base64 query params for OpenAPI 3.0', async () => {
    class QueryParamsDto extends createZodDto(
      z.object({
        secret: z.base64(),
      }),
    ) {}

    @Controller()
    class CredentialController {
      constructor() {}

      @Get()
      getCredential(@Query() _query: QueryParamsDto) {
        return {};
      }
    }

    const doc = await getSwaggerDoc(CredentialController, {
      version: '3.0',
    });

    expect(get(doc, 'paths./.get.parameters.0.schema')).toEqual({
      type: 'string',
      format: 'base64',
      pattern: expect.any(String),
    });
    expect(JSON.stringify(doc)).not.toContain('contentEncoding');
    expect(await getOpenApiErrors(doc, '3.0')).toEqual([]);
  });

  test('does not strip content* keywords from parameters that are not nestjs-zod DTOs', async () => {
    class QueryParamsDto extends createZodDto(
      z.object({
        secret: z.base64(),
      }),
    ) {}

    @Controller()
    class CredentialController {
      constructor() {}

      @Get()
      @ApiQuery({
        name: 'manual',
        required: false,
        schema: {
          type: 'string',
          contentEncoding: 'base64',
        } as any,
      })
      getCredential(
        @Query() _query: QueryParamsDto,
        @Query('manual') _manual?: string,
      ) {
        return {};
      }
    }

    const doc = await getSwaggerDoc(CredentialController, {
      version: '3.0',
    });
    const parameters = get(doc, 'paths./.get.parameters') as any[];

    const secret = parameters.find((parameter) => parameter.name === 'secret');
    expect(secret).not.toHaveProperty('contentEncoding');
    expect(secret?.schema).not.toHaveProperty('contentEncoding');
    expect(
      parameters.find((parameter) => parameter.name === 'manual'),
    ).toMatchObject({
      name: 'manual',
      schema: {
        type: 'string',
        contentEncoding: 'base64',
      },
    });
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
  });

  test('preserves contentEncoding for OpenAPI 3.1', async () => {
    class CredentialDto extends createZodDto(
      z.object({
        secret: z.base64(),
      }),
    ) {}

    @Controller()
    class CredentialController {
      constructor() {}

      @Post()
      createCredential(@Body() credential: CredentialDto) {
        return credential;
      }
    }

    const app = await createApp(CredentialController);
    const doc = cleanupOpenApiDoc(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setOpenAPIVersion('3.1.1').build(),
      ),
    );

    expect(
      get(doc, 'components.schemas.CredentialDto.properties.secret'),
    ).toMatchObject({
      type: 'string',
      format: 'base64',
      contentEncoding: 'base64',
    });
    expect(await getOpenApiErrors(doc, '3.1')).toEqual([]);
  });
});

// sync-tests:expected-versions latest, 4.0.0
describe('issue#375', () => {
  test('rewrites $ref in array-response schema.items to the renamed schema id', async () => {
    const ItemSchema = z
      .object({ id: z.string() })
      .meta({ id: 'Item', title: 'Item' });
    class ItemDto extends createZodDto(ItemSchema) {}

    @Controller('items')
    class ItemsController {
      @Get()
      @ZodResponse({ type: [ItemDto] })
      list(): ItemDto[] {
        return [];
      }

      @Get(':id')
      @ZodResponse({ type: ItemDto })
      getItem(@Param('id') _id: string): ItemDto {
        return { id: '1' };
      }
    }

    const doc = await getSwaggerDoc(ItemsController);

    const schemas = doc.components?.schemas ?? {};
    expect(schemas).toHaveProperty('Item_Output');
    expect(schemas).not.toHaveProperty('ItemDto');
    expect(schemas).not.toHaveProperty('ItemDto_Output');

    const getRef = get(
      doc,
      'paths./items/{id}.get.responses.default.content.application/json.schema.$ref',
    );
    const listItemsRef = get(
      doc,
      'paths./items.get.responses.default.content.application/json.schema.items.$ref',
    );

    expect(getRef).toBe('#/components/schemas/Item_Output');
    expect(listItemsRef).toBe('#/components/schemas/Item_Output');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
  });

  test('rewrites $ref in array-request schema.items to the renamed schema id', async () => {
    const ItemSchema = z
      .object({ id: z.string() })
      .meta({ id: 'Item', title: 'Item' });
    class ItemDto extends createZodDto(ItemSchema) {}

    @Controller()
    class ItemsController {
      @Post()
      @ApiBody({ type: [ItemDto] })
      createItems(@Body() _items: ItemDto[]) {
        return [];
      }
    }

    const doc = await getSwaggerDoc(ItemsController);

    expect(
      get(
        doc,
        'paths./.post.requestBody.content.application/json.schema.items.$ref',
      ),
    ).toBe('#/components/schemas/Item');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
  });

  test('rewrites nested $refs in response schema properties', async () => {
    const ItemSchema = z
      .object({ id: z.string() })
      .meta({ id: 'Item', title: 'Item' });
    class ItemDto extends createZodDto(ItemSchema) {}

    @ApiExtraModels(ItemDto)
    @Controller()
    class ItemsController {
      @Get()
      @ApiOkResponse({
        schema: {
          type: 'object',
          properties: {
            item: { $ref: getSchemaPath(ItemDto) },
          },
        },
      })
      getItem(): { item: ItemDto } {
        return { item: { id: '1' } };
      }
    }

    const doc = await getSwaggerDoc(ItemsController);

    expect(
      get(
        doc,
        'paths./.get.responses.200.content.application/json.schema.properties.item.$ref',
      ),
    ).toBe('#/components/schemas/Item');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
  });

  test('rewrites nested $refs in response schema allOf', async () => {
    const ItemSchema = z
      .object({ id: z.string() })
      .meta({ id: 'Item', title: 'Item' });
    class ItemDto extends createZodDto(ItemSchema) {}

    @ApiExtraModels(ItemDto)
    @Controller()
    class ItemsController {
      @Get()
      @ApiOkResponse({
        schema: {
          allOf: [{ $ref: getSchemaPath(ItemDto) }],
        },
      })
      getItem(): ItemDto {
        return { id: '1' };
      }
    }

    const doc = await getSwaggerDoc(ItemsController);

    expect(
      get(
        doc,
        'paths./.get.responses.200.content.application/json.schema.allOf.0.$ref',
      ),
    ).toBe('#/components/schemas/Item');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
  });

  test('rewrites nested $refs in response schema anyOf', async () => {
    const ItemSchema = z
      .object({ id: z.string() })
      .meta({ id: 'Item', title: 'Item' });
    class ItemDto extends createZodDto(ItemSchema) {}

    @ApiExtraModels(ItemDto)
    @Controller()
    class ItemsController {
      @Get()
      @ApiOkResponse({
        schema: {
          anyOf: [{ $ref: getSchemaPath(ItemDto) }],
        },
      })
      getItem(): ItemDto {
        return { id: '1' };
      }
    }

    const doc = await getSwaggerDoc(ItemsController);

    expect(
      get(
        doc,
        'paths./.get.responses.200.content.application/json.schema.anyOf.0.$ref',
      ),
    ).toBe('#/components/schemas/Item');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
  });

  test('rewrites nested $refs in response schema additionalProperties', async () => {
    const ItemSchema = z
      .object({ id: z.string() })
      .meta({ id: 'Item', title: 'Item' });
    class ItemDto extends createZodDto(ItemSchema) {}

    @ApiExtraModels(ItemDto)
    @Controller()
    class ItemsController {
      @Get()
      @ApiOkResponse({
        schema: {
          type: 'object',
          additionalProperties: { $ref: getSchemaPath(ItemDto) },
        },
      })
      getItems(): Record<string, ItemDto> {
        return {};
      }
    }

    const doc = await getSwaggerDoc(ItemsController);

    expect(
      get(
        doc,
        'paths./.get.responses.200.content.application/json.schema.additionalProperties.$ref',
      ),
    ).toBe('#/components/schemas/Item');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
  });

  test('rewrites nested $refs in response schema prefixItems', async () => {
    const ItemSchema = z
      .object({ id: z.string() })
      .meta({ id: 'Item', title: 'Item' });
    class ItemDto extends createZodDto(ItemSchema) {}

    @ApiExtraModels(ItemDto)
    @Controller()
    class ItemsController {
      @Get()
      @ApiOkResponse({
        schema: {
          type: 'array',
          prefixItems: [{ $ref: getSchemaPath(ItemDto) }],
          items: {},
        } as any,
      })
      getItem(): [ItemDto] {
        return [{ id: '1' }];
      }
    }

    const doc = await getSwaggerDoc(ItemsController, { version: '3.1' });

    expect(
      get(
        doc,
        'paths./.get.responses.200.content.application/json.schema.prefixItems.0.$ref',
      ),
    ).toBe('#/components/schemas/Item');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);
    expect(await getOpenApiErrors(doc, '3.1')).toHaveLength(0);
  });
});
