import { Body, Controller, Post } from '@nestjs/common';
import { get } from 'lodash';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { getOpenApiErrors, getSwaggerDoc, PREFIX } from './helpers';

// These tests are copied from `e2e-zod-latest-nest-10`. Edit them there, then run `pnpm -w sync-tests`
// sync-tests:start from=../../e2e-zod-latest-nest-10/src/swagger-7.test.ts version=4.0.0
// This is the only test that runs on NestJS 10, with version 7 of
// `@nestjs/swagger`. The other tests run on NestJS 11 and 12.
describe('issue#371 - optional object properties in @nestjs/swagger version 7', () => {
  test('does not include optional object as a required field', async () => {
    class BodyDto extends createZodDto(
      z.object({
        name: z.string(),
        filter: z
          .object({
            age: z.number(),
          })
          .optional(),
      }),
    ) {}

    @Controller()
    class TestController {
      constructor() {}

      @Post()
      create(@Body() _body: BodyDto) {
        return {};
      }
    }

    const doc = await getSwaggerDoc(TestController);

    expect(get(doc, 'components.schemas.BodyDto.required')).toEqual(['name']);
    expect(
      get(doc, 'components.schemas.BodyDto.properties.filter'),
    ).not.toHaveProperty('selfRequired');
    expect(JSON.stringify(doc)).not.toContain(PREFIX);

    expect(await getOpenApiErrors(doc, '3.0')).toHaveLength(0);
    expect(await getOpenApiErrors(doc, '3.1')).toHaveLength(0);
  });
});
// sync-tests:end
