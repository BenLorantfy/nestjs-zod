import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import get from 'lodash/get';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod/mini';
import { getOpenApiErrors, getSwaggerDoc, PREFIX } from './helpers';

beforeEach(() => {
  z.globalRegistry.clear();
});

// sync-tests:expected-versions mini, 4.0.0/mini
describe('tuples in OpenAPI 3.0', () => {
  // zod v4 documents tuples with 2020-12 `prefixItems`.  OpenAPI 3.0 has no
  // tuples, so they are documented as an array of their member types, like
  // the zod v3 converter did.  `toMatchObject` because only newer zod versions
  // emit `minItems`/`maxItems` for tuples

  test('documents a tuple as an array of its member types', async () => {
    class TupleDto extends createZodDto(
      z.object({
        id: z.nullable(z.string()),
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

  test('documents a single-member tuple and a rest element', async () => {
    class TupleDto extends createZodDto(
      z.object({
        single: z.tuple([z.string()]),
        rest: z.tuple([z.string()], z.number()),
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

  test('documents a nullable tuple', async () => {
    class TupleDto extends createZodDto(
      z.object({ pair: z.nullable(z.tuple([z.number(), z.string()])) }),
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

  test('converts 3.1 syntax inside tuple members', async () => {
    class TupleDto extends createZodDto(
      z.object({
        pair: z.tuple([z.literal('tour'), z.number().check(z.positive())]),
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

  test('references a named schema inside a tuple', async () => {
    const Author = z.object({ name: z.string() });
    z.globalRegistry.add(Author, { id: 'Author' });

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

// These tests are copied from `openapi.test.ts`. Edit them there, then run `pnpm -w sync-tests`
// sync-tests:start from=./openapi.test.ts version=mini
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

describe('issue#473', () => {
  // zod >= 4.5 compacts unions of bare types into `type: ['string', 'number']`.
  // This is valid JSON Schema (and OpenAPI 3.1), so it is preserved as-is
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
});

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
// sync-tests:end
