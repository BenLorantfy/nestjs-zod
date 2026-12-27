// This file is copied from `e2e-zod-latest-nest-latest`. Edit it there, then run `pnpm -w sync-tests`
// sync-tests:start from=../../e2e-zod-latest-nest-latest/src/openapi.mini.test.ts
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import get from 'lodash/get';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod/mini';
import { getOpenApiErrors, getSwaggerDoc, PREFIX } from './helpers';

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
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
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
    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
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
    expect(await getOpenApiErrors(doc, '3.1')).toHaveLength(0);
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
    expect(await getOpenApiErrors(doc, '3.1')).toHaveLength(0);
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
  expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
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
  expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
});
// sync-tests:end
